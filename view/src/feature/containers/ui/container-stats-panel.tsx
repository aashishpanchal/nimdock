import {useEffect, useState} from 'react';
import {
	ActivityIcon,
	CpuIcon,
	HardDriveIcon,
	MemoryStickIcon,
	NetworkIcon,
} from 'lucide-react';
import {
	Service as ContainersService,
	type ContainerStats,
} from '#bindings/nimdock/src/features/containers';
import {formatBytes, getErrorMessage} from '#/lib/format.ts';
import {Badge} from '#/widgets/ui/badge.tsx';
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from '#/widgets/ui/card.tsx';
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from '#/widgets/ui/empty.tsx';
import {Skeleton} from '#/widgets/ui/skeleton.tsx';

/** ContainerStatsPanel polls and renders live CPU, memory, network, and disk I/O metrics. */
export function ContainerStatsPanel({
	containerId,
	isRunning,
}: {
	containerId: string;
	isRunning: boolean;
}) {
	if (!isRunning) {
		return (
			<Empty className="border">
				<EmptyHeader>
					<EmptyMedia variant="icon">
						<ActivityIcon />
					</EmptyMedia>
					<EmptyTitle>Container is stopped</EmptyTitle>
					<EmptyDescription>
						Start this container to stream live CPU, memory, network, and
						disk I/O metrics.
					</EmptyDescription>
				</EmptyHeader>
			</Empty>
		);
	}

	return (
		<ContainerStatsLive key={containerId} containerId={containerId} />
	);
}

function ContainerStatsLive({containerId}: {containerId: string}) {
	const [stats, setStats] = useState<ContainerStats | null>(null);
	const [history, setHistory] = useState<number[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');

	useEffect(() => {
		let cancelled = false;

		function poll() {
			ContainersService.Stats(containerId)
				.then(sample => {
					if (cancelled) {
						return;
					}
					setStats(sample);
					setError('');
					setHistory(prev => {
						const next = [...prev, sample.cpuPercent];
						return next.length > 24 ? next.slice(-24) : next;
					});
				})
				.catch(err => {
					if (!cancelled) {
						setError(
							getErrorMessage(err, 'Failed to read container stats'),
						);
					}
				})
				.finally(() => {
					if (!cancelled) {
						setLoading(false);
					}
				});
		}

		poll();
		const timer = window.setInterval(poll, 2000);
		return () => {
			cancelled = true;
			window.clearInterval(timer);
		};
	}, [containerId]);

	if (loading && !stats) {
		return (
			<div className="grid gap-4 sm:grid-cols-2">
				{Array.from({length: 4}).map((_, i) => (
					<Card key={i}>
						<CardHeader>
							<Skeleton className="h-4 w-24" />
							<Skeleton className="h-7 w-20" />
						</CardHeader>
					</Card>
				))}
			</div>
		);
	}

	if (error && !stats) {
		return <p className="text-sm text-destructive">{error}</p>;
	}

	if (!stats) {
		return null;
	}

	return (
		<div className="flex flex-col gap-4">
			<div className="grid gap-4 sm:grid-cols-2">
				<Card>
					<CardHeader className="pb-2">
						<CardDescription className="flex items-center justify-between">
							<span>CPU Utilization</span>
							<CpuIcon className="size-4 text-muted-foreground" />
						</CardDescription>
						<CardTitle className="text-2xl font-mono">
							{stats.cpuPercent.toFixed(2)}%
						</CardTitle>
					</CardHeader>
					<CardContent className="flex flex-col gap-2">
						<div className="flex h-8 items-end gap-1">
							{history.map((val, idx) => (
								<div
									key={idx}
									className="flex-1 rounded-xs bg-primary/80 transition-all"
									style={{
										height: `${Math.max(8, Math.min(100, val))}%`,
									}}
								/>
							))}
						</div>
						<span className="text-xs text-muted-foreground">
							{stats.numCpus} CPU core(s) • PIDs: {stats.pids}
							{stats.pidsLimit > 0 ? ` / ${stats.pidsLimit}` : ''}
						</span>
					</CardContent>
				</Card>

				<Card>
					<CardHeader className="pb-2">
						<CardDescription className="flex items-center justify-between">
							<span>Memory Usage</span>
							<MemoryStickIcon className="size-4 text-muted-foreground" />
						</CardDescription>
						<CardTitle className="text-2xl font-mono">
							{formatBytes(stats.memoryUsage)}
						</CardTitle>
					</CardHeader>
					<CardContent className="flex flex-col gap-2">
						<div className="h-2 w-full overflow-hidden rounded-full bg-muted">
							<div
								className="h-full rounded-full bg-primary transition-all"
								style={{
									width: `${Math.min(100, stats.memoryPercent)}%`,
								}}
							/>
						</div>
						<div className="flex items-center justify-between text-xs text-muted-foreground">
							<span>{stats.memoryPercent.toFixed(1)}% used</span>
							<span>
								Limit:{' '}
								{stats.memoryLimit > 0
									? formatBytes(stats.memoryLimit)
									: 'Unlimited'}
							</span>
						</div>
					</CardContent>
				</Card>

				<Card>
					<CardHeader className="pb-2">
						<CardDescription className="flex items-center justify-between">
							<span>Network I/O</span>
							<NetworkIcon className="size-4 text-muted-foreground" />
						</CardDescription>
						<CardTitle className="text-lg font-mono">
							RX {formatBytes(stats.netRxBytes)}
						</CardTitle>
					</CardHeader>
					<CardContent className="flex items-center justify-between text-xs text-muted-foreground">
						<span>Transmitted</span>
						<Badge variant="outline" className="font-mono">
							TX {formatBytes(stats.netTxBytes)}
						</Badge>
					</CardContent>
				</Card>

				<Card>
					<CardHeader className="pb-2">
						<CardDescription className="flex items-center justify-between">
							<span>Block I/O</span>
							<HardDriveIcon className="size-4 text-muted-foreground" />
						</CardDescription>
						<CardTitle className="text-lg font-mono">
							Read {formatBytes(stats.blockReadBytes)}
						</CardTitle>
					</CardHeader>
					<CardContent className="flex items-center justify-between text-xs text-muted-foreground">
						<span>Written</span>
						<Badge variant="outline" className="font-mono">
							Write {formatBytes(stats.blockWriteBytes)}
						</Badge>
					</CardContent>
				</Card>
			</div>
		</div>
	);
}
