import {useEffect, useMemo, useRef, useState} from 'react';
import {Events} from '@wailsio/runtime';
import {
	ArrowDownIcon,
	EraserIcon,
	FileTextIcon,
	RotateCwIcon,
	SearchIcon,
} from 'lucide-react';
import {
	Service as ContainersService,
	type LogEntry,
} from '#bindings/nimdock/src/features/containers';
import {getErrorMessage} from '#/lib/format.ts';
import {cn} from '#/lib/utils.ts';
import {StatusDot} from '#/widgets/shared/status-dot.tsx';
import {Button} from '#/widgets/ui/button.tsx';
import {Input} from '#/widgets/ui/input.tsx';
import {Skeleton} from '#/widgets/ui/skeleton.tsx';
import {Tabs, TabsList, TabsTrigger} from '#/widgets/ui/tabs.tsx';

type LogLevel = 'error' | 'warn' | 'notice' | 'info' | 'default';
type StreamFilter = 'all' | 'stdout' | 'stderr';

interface ParsedLogLine {
	stream: string;
	timestamp: string;
	message: string;
	level: LogLevel;
}

const RFC3339_PREFIX_RE =
	/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?)\s+(.*)$/;
const INLINE_DATE_RE =
	/^(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[+-]\d{2}:\d{2})?)/;

function formatTimestamp(isoStr: string): string {
	const d = new Date(isoStr);
	if (Number.isNaN(d.getTime())) {
		return '';
	}
	const pad = (n: number) => n.toString().padStart(2, '0');
	return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function getLogLevel(message: string, stream: string): LogLevel {
	const lower = message.toLowerCase();
	if (
		stream === 'stderr' ||
		lower.includes('[error]') ||
		lower.includes(' error ') ||
		lower.includes(' err ') ||
		lower.includes('fatal') ||
		lower.includes('panic') ||
		lower.startsWith('error:')
	) {
		return 'error';
	}
	if (
		lower.includes('[warning]') ||
		lower.includes('[warn]') ||
		lower.includes(' warning ') ||
		lower.includes(' warn ') ||
		lower.startsWith('warn:') ||
		lower.startsWith('warning:')
	) {
		return 'warn';
	}
	if (lower.includes('[notice]') || lower.includes(' notice ')) {
		return 'notice';
	}
	if (lower.includes('[info]') || lower.includes(' info ')) {
		return 'info';
	}
	return 'default';
}

function parseLogLine(raw: string, stream: string): ParsedLogLine {
	const rfcMatch = raw.match(RFC3339_PREFIX_RE);
	let timestamp = '';
	let message = raw;

	if (rfcMatch) {
		timestamp = formatTimestamp(rfcMatch[1]);
		message = rfcMatch[2];
	} else {
		const logDateMatch = raw.match(INLINE_DATE_RE);
		if (logDateMatch) {
			timestamp = formatTimestamp(logDateMatch[1]);
		}
	}

	return {
		stream,
		timestamp,
		message,
		level: getLogLevel(message, stream),
	};
}

function getBarColor(level: LogLevel): string {
	switch (level) {
		case 'error':
			return 'bg-destructive';
		case 'warn':
			return 'bg-amber-500';
		case 'notice':
			return 'bg-cyan-500';
		case 'info':
			return 'bg-emerald-500';
		default:
			return 'bg-border';
	}
}

function getTextColor(level: LogLevel): string {
	switch (level) {
		case 'error':
			return 'text-destructive';
		case 'warn':
			return 'text-amber-500';
		case 'notice':
			return 'text-cyan-500';
		default:
			return 'text-foreground';
	}
}

/** ContainerLogsPanel streams, parses, and filters live container stdout/stderr output. */
export function ContainerLogsPanel({containerId}: {containerId: string}) {
	const [tail, setTail] = useState('300');
	const [streamFilter, setStreamFilter] = useState<StreamFilter>('all');
	const [search, setSearch] = useState('');
	const [nonce, setNonce] = useState(0);

	return (
		<ContainerLogsViewer
			key={`${containerId}-${tail}-${nonce}`}
			containerId={containerId}
			tail={tail}
			onTailChange={setTail}
			streamFilter={streamFilter}
			onStreamFilterChange={setStreamFilter}
			search={search}
			onSearchChange={setSearch}
			onReconnect={() => setNonce(n => n + 1)}
		/>
	);
}

function ContainerLogsViewer({
	containerId,
	tail,
	onTailChange,
	streamFilter,
	onStreamFilterChange,
	search,
	onSearchChange,
	onReconnect,
}: {
	containerId: string;
	tail: string;
	onTailChange: (tail: string) => void;
	streamFilter: StreamFilter;
	onStreamFilterChange: (filter: StreamFilter) => void;
	search: string;
	onSearchChange: (val: string) => void;
	onReconnect: () => void;
}) {
	const [logs, setLogs] = useState<LogEntry[]>([]);
	const [loading, setLoading] = useState(true);
	const [streaming, setStreaming] = useState(true);
	const [error, setError] = useState('');
	const [isAtBottom, setIsAtBottom] = useState(true);

	const containerRef = useRef<HTMLDivElement | null>(null);
	const atBottomRef = useRef(true);

	function scrollToBottom() {
		const el = containerRef.current;
		if (el) {
			el.scrollTop = el.scrollHeight;
		}
	}

	function handleScroll(e: React.UIEvent<HTMLDivElement>) {
		const target = e.currentTarget;
		const atBottom =
			target.scrollHeight - target.scrollTop - target.clientHeight < 60;
		atBottomRef.current = atBottom;
		setIsAtBottom(atBottom);
	}

	useEffect(() => {
		let disposed = false;
		let activeStreamId: string | null = null;
		let unbindBatch: (() => void) | null = null;
		let unbindEnd: (() => void) | null = null;

		ContainersService.StartLogStream(containerId, tail)
			.then(streamId => {
				if (disposed) {
					void ContainersService.StopLogStream(streamId);
					return;
				}
				activeStreamId = streamId;
				setLoading(false);

				unbindBatch = Events.On(`logs:batch:${streamId}`, ev => {
					const batch = ev.data as LogEntry[] | undefined;
					if (!batch || batch.length === 0) {
						return;
					}
					setLogs(prev => {
						const combined = [...prev, ...batch];
						return combined.length > 5000
							? combined.slice(-5000)
							: combined;
					});
					if (atBottomRef.current) {
						requestAnimationFrame(scrollToBottom);
					}
				});

				unbindEnd = Events.On(`logs:end:${streamId}`, () => {
					setStreaming(false);
				});
			})
			.catch(err => {
				if (!disposed) {
					setError(getErrorMessage(err, 'Failed to stream logs'));
					setLoading(false);
					setStreaming(false);
				}
			});

		return () => {
			disposed = true;
			unbindBatch?.();
			unbindEnd?.();
			if (activeStreamId) {
				void ContainersService.StopLogStream(activeStreamId);
			}
		};
	}, [containerId, tail]);

	const parsedLogs = useMemo(() => {
		const query = search.trim().toLowerCase();
		return logs
			.filter(
				item => streamFilter === 'all' || item.stream === streamFilter,
			)
			.map(item => parseLogLine(item.message, item.stream))
			.filter(parsed =>
				query ? parsed.message.toLowerCase().includes(query) : true,
			);
	}, [logs, streamFilter, search]);

	return (
		<div className="flex min-h-0 flex-1 flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex flex-wrap items-center gap-2">
					<div className="relative w-56">
						<SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
						<Input
							value={search}
							onChange={e => onSearchChange(e.currentTarget.value)}
							placeholder="Filter logs..."
							className="h-8 pl-8 text-xs"
						/>
					</div>

					<Tabs
						value={streamFilter}
						onValueChange={v => onStreamFilterChange(v as StreamFilter)}>
						<TabsList>
							<TabsTrigger value="all">All</TabsTrigger>
							<TabsTrigger value="stdout">Stdout</TabsTrigger>
							<TabsTrigger value="stderr">Stderr</TabsTrigger>
						</TabsList>
					</Tabs>

					<Tabs value={tail} onValueChange={onTailChange}>
						<TabsList>
							<TabsTrigger value="100">100</TabsTrigger>
							<TabsTrigger value="300">300</TabsTrigger>
							<TabsTrigger value="1000">1000</TabsTrigger>
						</TabsList>
					</Tabs>
				</div>

				<div className="flex items-center gap-2">
					<div className="flex h-8 items-center rounded-lg border border-border/60 bg-muted/40 px-2.5">
						<StatusDot
							state={streaming ? 'running' : 'stopped'}
							label={streaming ? 'Live' : 'Ended'}
						/>
					</div>

					<Button variant="outline" size="sm" onClick={() => setLogs([])}>
						<EraserIcon data-icon="inline-start" />
						Clear
					</Button>

					<Button variant="outline" size="sm" onClick={onReconnect}>
						<RotateCwIcon data-icon="inline-start" />
						Reconnect
					</Button>
				</div>
			</div>

			{loading && logs.length === 0 ? (
				<div className="flex flex-1 flex-col gap-2 rounded-xl border border-border/80 bg-card/40 p-4">
					{Array.from({length: 8}).map((_, i) => (
						<Skeleton key={i} className="h-5 w-full" />
					))}
				</div>
			) : error ? (
				<p className="text-sm text-destructive">{error}</p>
			) : (
				<div className="relative min-h-0 flex-1">
					<div
						ref={containerRef}
						onScroll={handleScroll}
						className="absolute inset-0 flex flex-col gap-0.5 overflow-y-auto rounded-xl border border-border/80 bg-card/60 p-3 font-mono text-xs select-text">
						{parsedLogs.length === 0 ? (
							<div className="flex flex-1 flex-col items-center justify-center gap-2 text-muted-foreground">
								<FileTextIcon className="size-5 opacity-50" />
								<span>No logs found</span>
							</div>
						) : (
							parsedLogs.map((parsed, idx) => (
								<div
									key={idx}
									className="group flex items-start rounded px-2 py-0.5 leading-relaxed transition-colors hover:bg-muted/50">
									<span className="w-9 shrink-0 pt-0.5 pr-2 text-right text-[11px] text-muted-foreground/60 tabular-nums select-none">
										{idx + 1}.
									</span>

									<div className="flex w-48.75 shrink-0 items-center gap-2 text-[11px] select-none">
										<span
											className={cn(
												'rounded border px-1.5 py-px text-[10px] font-medium tracking-wider',
												parsed.stream === 'stderr'
													? 'border-destructive/40 bg-destructive/10 text-destructive'
													: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500',
											)}>
											{(parsed.stream || 'stdout').toUpperCase()}
										</span>
										<span className="text-muted-foreground tabular-nums">
											{parsed.timestamp}
										</span>
									</div>

									<div
										className={cn(
											'mx-2 min-h-5 w-0.5 shrink-0 self-stretch rounded-full',
											getBarColor(parsed.level),
										)}
									/>

									<div
										className={cn(
											'flex-1 break-all whitespace-pre-wrap',
											getTextColor(parsed.level),
										)}>
										{parsed.message}
									</div>
								</div>
							))
						)}
					</div>

					{!isAtBottom && parsedLogs.length > 0 && (
						<Button
							size="xs"
							variant="secondary"
							onClick={() => {
								scrollToBottom();
								atBottomRef.current = true;
								setIsAtBottom(true);
							}}
							className="absolute right-5 bottom-4 shadow-lg">
							<ArrowDownIcon data-icon="inline-start" />
							Jump to latest
						</Button>
					)}
				</div>
			)}
		</div>
	);
}
