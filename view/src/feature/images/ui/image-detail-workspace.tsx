import {useEffect, useState} from 'react';
import {Link, useNavigate} from '@tanstack/react-router';
import {toast} from 'sonner';
import {
	ArrowLeftIcon,
	CopyIcon,
	DownloadIcon,
	LayersIcon,
	PlayIcon,
	Trash2Icon,
} from 'lucide-react';
import {
	Service as ImagesService,
	type HistoryLayer,
	type Image,
	type ImageDetail,
} from '#bindings/nimdock/src/features/images';
import {RunContainerSheet} from '#/feature/containers/ui/run-container-sheet.tsx';
import {useImagesStore} from '#/stores/images.store.ts';
import {
	formatBytes,
	formatIsoTime,
	formatUnixTime,
	getErrorMessage,
} from '#/lib/format.ts';
import {useDaemonStore} from '#/stores/daemon.store.ts';
import {CodeEditor} from '#/widgets/shared/code-editor.tsx';
import {Badge} from '#/widgets/ui/badge.tsx';
import {Button} from '#/widgets/ui/button.tsx';
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from '#/widgets/ui/empty.tsx';
import {Skeleton} from '#/widgets/ui/skeleton.tsx';
import {Spinner} from '#/widgets/ui/spinner.tsx';
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from '#/widgets/ui/tabs.tsx';
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from '#/widgets/ui/tooltip.tsx';

/** ImageDetailWorkspace renders image metadata, layer history, env, and raw JSON inspection tabs. */
export function ImageDetailWorkspace({image}: {image: Image}) {
	const navigate = useNavigate();
	const busyId = useImagesStore(state => state.busyId);
	const exportingId = useImagesStore(state => state.exportingId);
	const exportImage = useImagesStore(state => state.exportImage);
	const removeImage = useImagesStore(state => state.removeImage);
	const refreshDaemon = useDaemonStore(state => state.refresh);

	const isBusy = busyId === image.id;
	const isExporting = exportingId === image.id;
	const tags = image.repoTags?.length ? image.repoTags : ['<none>:<none>'];

	function copyId() {
		void navigator.clipboard.writeText(image.id);
		toast.success('Copied image ID');
	}

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-6 py-3.5">
				<div className="flex min-w-0 items-center gap-3">
					<Button
						variant="outline"
						size="icon-sm"
						render={<Link to="/images" />}
						nativeButton={false}>
						<ArrowLeftIcon />
						<span className="sr-only">Back to images</span>
					</Button>

					<div className="flex min-w-0 flex-col gap-1">
						<div className="flex flex-wrap items-center gap-1.5">
							{tags.map(tag => (
								<Badge
									key={tag}
									variant={
										tag === '<none>:<none>' ? 'outline' : 'secondary'
									}
									className="font-mono">
									{tag}
								</Badge>
							))}
						</div>
						<div className="flex items-center gap-2 text-xs text-muted-foreground">
							<span className="font-mono tabular-nums">
								{formatBytes(image.size)}
							</span>
							<span>•</span>
							<span>{formatUnixTime(image.created)}</span>
							<span>•</span>
							<Tooltip>
								<TooltipTrigger
									render={
										<button
											type="button"
											onClick={copyId}
											className="inline-flex items-center gap-1 font-mono hover:text-foreground"
										/>
									}>
									<span>{image.shortId}</span>
									<CopyIcon className="size-3" />
								</TooltipTrigger>
								<TooltipContent>Copy full image digest</TooltipContent>
							</Tooltip>
						</div>
					</div>
				</div>

				<div className="flex items-center gap-2">
					<RunContainerSheet
						initialImage={
							tags[0] && tags[0] !== '<none>:<none>' ? tags[0] : image.id
						}
						imageId={image.id}
						render={
							<Button size="sm">
								<PlayIcon data-icon="inline-start" />
								Run Container
							</Button>
						}
					/>
					<Button
						variant="outline"
						size="sm"
						disabled={isExporting}
						onClick={() => void exportImage(image)}>
						{isExporting ? (
							<Spinner data-icon="inline-start" />
						) : (
							<DownloadIcon data-icon="inline-start" />
						)}
						Export
					</Button>
					<Button
						variant="destructive"
						size="sm"
						disabled={isBusy}
						onClick={() =>
							void removeImage(image, async () => {
								await refreshDaemon();
								await navigate({to: '/images'});
							})
						}>
						{isBusy ? (
							<Spinner data-icon="inline-start" />
						) : (
							<Trash2Icon data-icon="inline-start" />
						)}
						Remove Image
					</Button>
				</div>
			</div>

			<Tabs
				defaultValue="history"
				className="flex min-h-0 flex-1 flex-col">
				<div className="border-b border-border/60 px-6">
					<TabsList variant="line">
						<TabsTrigger value="history">
							Build History & Layers
						</TabsTrigger>
						<TabsTrigger value="info">Inspect</TabsTrigger>
						<TabsTrigger value="env">Env</TabsTrigger>
						<TabsTrigger value="raw">Raw JSON</TabsTrigger>
					</TabsList>
				</div>

				<ImageDetailTabsBody key={image.id} imageId={image.id} />
			</Tabs>
		</div>
	);
}

function ImageDetailTabsBody({imageId}: {imageId: string}) {
	const [history, setHistory] = useState<HistoryLayer[]>([]);
	const [detail, setDetail] = useState<ImageDetail | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');

	useEffect(() => {
		let cancelled = false;
		Promise.all([
			ImagesService.History(imageId),
			ImagesService.Inspect(imageId),
		])
			.then(([layers, inspectData]) => {
				if (cancelled) {
					return;
				}
				setHistory(layers ?? []);
				setDetail(inspectData);
			})
			.catch(err => {
				if (!cancelled) {
					setError(getErrorMessage(err, 'Failed to inspect image'));
				}
			})
			.finally(() => {
				if (!cancelled) {
					setLoading(false);
				}
			});
		return () => {
			cancelled = true;
		};
	}, [imageId]);

	const labels = Object.entries(detail?.labels ?? {});

	return (
		<>
			<TabsContent
				value="history"
				className="min-h-0 flex-1 overflow-auto p-6">
				{loading ? (
					<div className="flex flex-col gap-2">
						{Array.from({length: 5}).map((_, i) => (
							<Skeleton key={i} className="h-14 w-full rounded-xl" />
						))}
					</div>
				) : error ? (
					<p className="text-sm text-destructive">{error}</p>
				) : history.length === 0 ? (
					<Empty className="rounded-xl border border-dashed border-border/80">
						<EmptyHeader>
							<EmptyMedia variant="icon">
								<LayersIcon />
							</EmptyMedia>
							<EmptyTitle>No layer history available</EmptyTitle>
							<EmptyDescription>
								This image did not return any history steps.
							</EmptyDescription>
						</EmptyHeader>
					</Empty>
				) : (
					<div className="mx-auto flex max-w-5xl flex-col divide-y divide-border/60 overflow-hidden rounded-xl border border-border/80 bg-card/40">
						{history.map((layer, idx) => {
							const stepNumber = history.length - idx;
							return (
								<div
									key={`${layer.shortId}-${idx}`}
									className="flex items-start gap-3 px-4 py-3 text-xs">
									<Badge variant="outline" className="shrink-0 font-mono">
										#{stepNumber}
									</Badge>
									<div className="flex min-w-0 flex-1 flex-col gap-1">
										<code className="break-all font-mono leading-relaxed">
											{layer.instruction || layer.createdBy || '—'}
										</code>
										<div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground tabular-nums">
											<span>{formatBytes(layer.size)}</span>
											<span>•</span>
											<span>{formatUnixTime(layer.created)}</span>
											<span>•</span>
											<span>{layer.shortId}</span>
										</div>
									</div>
								</div>
							);
						})}
					</div>
				)}
			</TabsContent>

			<TabsContent
				value="info"
				className="min-h-0 flex-1 overflow-auto p-6">
				{loading && !detail ? (
					<Skeleton className="h-40 w-full rounded-xl" />
				) : detail ? (
					<div className="mx-auto flex max-w-5xl flex-col gap-6">
						<section className="flex flex-col gap-2">
							<h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
								Image Configuration
							</h3>
							<div className="grid gap-x-8 gap-y-2 rounded-xl border border-border/80 bg-card/40 p-4 text-xs sm:grid-cols-2">
								<Row
									label="Platform"
									value={`${detail.os}/${detail.architecture}`}
								/>
								<Row
									label="Created"
									value={formatIsoTime(detail.created)}
								/>
								<Row
									label="Working Dir"
									value={detail.workingDir || '/'}
									mono
								/>
								<Row
									label="Entrypoint"
									value={detail.entrypoint?.join(' ') || '—'}
									mono
								/>
								<Row
									label="Cmd"
									value={detail.cmd?.join(' ') || '—'}
									mono
								/>
								<Row label="Author" value={detail.author || '—'} />
								<Row
									label="Exposed Ports"
									value={detail.exposedPorts?.join(', ') || '—'}
									mono
								/>
							</div>
						</section>

						{labels.length > 0 && (
							<section className="flex flex-col gap-2">
								<h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
									Labels ({labels.length})
								</h3>
								<div className="flex flex-col gap-2 rounded-xl border border-border/80 bg-card/40 p-4 text-xs">
									{labels.map(([k, v]) => (
										<div
											key={k}
											className="flex items-start justify-between gap-4 border-b border-border/50 pb-1.5 last:border-b-0 last:pb-0">
											<span className="font-mono text-muted-foreground">
												{k}
											</span>
											<span className="max-w-96 truncate font-mono">
												{v}
											</span>
										</div>
									))}
								</div>
							</section>
						)}
					</div>
				) : null}
			</TabsContent>

			<TabsContent
				value="env"
				className="flex min-h-0 flex-1 flex-col p-6">
				<CodeEditor
					readOnly
					language="ini"
					value={detail?.env?.join('\n') ?? ''}
					placeholder="No environment variables"
					wrapperClassName="min-h-0 flex-1"
					className="h-full"
				/>
			</TabsContent>

			<TabsContent
				value="raw"
				className="flex min-h-0 flex-1 flex-col p-6">
				<CodeEditor
					readOnly
					language="json"
					value={detail?.rawJson ?? ''}
					wrapperClassName="min-h-0 flex-1"
					className="h-full"
				/>
			</TabsContent>
		</>
	);
}

function Row({
	label,
	value,
	mono = false,
}: {
	label: string;
	value: string;
	mono?: boolean;
}) {
	return (
		<div className="flex items-center justify-between gap-4 border-b border-border/50 py-1.5 last:border-b-0">
			<span className="shrink-0 text-muted-foreground">{label}</span>
			<span
				className={mono ? 'truncate font-mono' : 'truncate font-medium'}>
				{value}
			</span>
		</div>
	);
}
