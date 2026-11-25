import {useEffect, useMemo, useState} from 'react';
import {Link} from '@tanstack/react-router';
import {
	BoxIcon,
	DownloadIcon,
	LayersIcon,
	PlayIcon,
	RefreshCwIcon,
	SearchIcon,
	SparklesIcon,
	Trash2Icon,
	UploadIcon,
} from 'lucide-react';
import {RunContainerSheet} from '#/feature/containers/ui/run-container-sheet.tsx';
import {DaemonDisconnectedState} from '#/feature/daemon/ui/daemon-disconnected-state.tsx';
import {PullImageDialog} from '#/feature/images/ui/pull-image-dialog.tsx';
import {useImagesStore} from '#/stores/images.store.ts';
import {formatBytes, formatUnixTime} from '#/lib/format.ts';
import {useDaemonStore} from '#/stores/daemon.store.ts';
import {PageContainer} from '#/widgets/shared/page-container.tsx';
import {Badge} from '#/widgets/ui/badge.tsx';
import {Button} from '#/widgets/ui/button.tsx';
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from '#/widgets/ui/empty.tsx';
import {Input} from '#/widgets/ui/input.tsx';
import {Skeleton} from '#/widgets/ui/skeleton.tsx';
import {Spinner} from '#/widgets/ui/spinner.tsx';
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from '#/widgets/ui/table.tsx';
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from '#/widgets/ui/tooltip.tsx';

/** ImagesPage lists local Docker images with pull, inspect, run, remove, and prune controls. */
export function ImagesPage() {
	const connected = useDaemonStore(
		state => state.status?.connected ?? false,
	);
	const daemonLoading = useDaemonStore(state => state.loading);
	const refreshDaemon = useDaemonStore(state => state.refresh);

	const images = useImagesStore(state => state.images);
	const loading = useImagesStore(state => state.loading);
	const busyId = useImagesStore(state => state.busyId);
	const exportingId = useImagesStore(state => state.exportingId);
	const importing = useImagesStore(state => state.importing);
	const pruning = useImagesStore(state => state.pruning);
	const fetchImages = useImagesStore(state => state.fetchImages);
	const clearImages = useImagesStore(state => state.clear);
	const importImage = useImagesStore(state => state.importImage);
	const exportImage = useImagesStore(state => state.exportImage);
	const removeImage = useImagesStore(state => state.removeImage);
	const pruneImages = useImagesStore(state => state.pruneImages);

	const [search, setSearch] = useState('');

	useEffect(() => {
		if (connected) {
			void fetchImages();
		} else {
			clearImages();
		}
	}, [connected, fetchImages, clearImages]);

	const totalSize = useMemo(
		() => images.reduce((sum, img) => sum + (img.size || 0), 0),
		[images],
	);

	const filtered = useMemo(() => {
		const query = search.trim().toLowerCase();
		if (!query) {
			return images;
		}
		return images.filter(img => {
			const tags = img.repoTags?.join(' ').toLowerCase() ?? '';
			return (
				tags.includes(query) || img.shortId.toLowerCase().includes(query)
			);
		});
	}, [images, search]);

	if (!daemonLoading && !connected) {
		return <DaemonDisconnectedState />;
	}

	return (
		<PageContainer
			icon={BoxIcon}
			title="Images"
			description={`${images.length} images · ${formatBytes(totalSize)} total`}
			actions={
				<>
					<Button
						variant="outline"
						size="sm"
						onClick={() => void pruneImages(refreshDaemon)}
						disabled={pruning}>
						{pruning ? (
							<Spinner data-icon="inline-start" />
						) : (
							<SparklesIcon data-icon="inline-start" />
						)}
						Prune Unused
					</Button>
					<Button
						variant="outline"
						size="sm"
						onClick={() => void fetchImages()}
						disabled={loading}>
						<RefreshCwIcon
							data-icon="inline-start"
							className={loading ? 'animate-spin' : undefined}
						/>
						Refresh
					</Button>
					<Button
						variant="outline"
						size="sm"
						onClick={() => void importImage(refreshDaemon)}
						disabled={importing}>
						{importing ? (
							<Spinner data-icon="inline-start" />
						) : (
							<UploadIcon data-icon="inline-start" />
						)}
						Import .tar
					</Button>
					<PullImageDialog />
				</>
			}>
			<div className="relative">
				<SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground/70" />
				<Input
					value={search}
					onChange={e => setSearch(e.currentTarget.value)}
					placeholder="Search images by repository, tag, or digest..."
					className="h-9 rounded-lg pl-9 text-sm hover:border-foreground/25"
				/>
			</div>

			{loading && images.length === 0 ? (
				<div className="flex flex-col gap-2 rounded-xl border border-border/80 p-4">
					{Array.from({length: 5}).map((_, i) => (
						<Skeleton key={i} className="h-10 w-full" />
					))}
				</div>
			) : filtered.length === 0 ? (
				<Empty className="rounded-xl border border-dashed border-border/80">
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<BoxIcon />
						</EmptyMedia>
						<EmptyTitle>No images found</EmptyTitle>
						<EmptyDescription>
							Pull an image from a registry to run containers and inspect
							build layers.
						</EmptyDescription>
					</EmptyHeader>
				</Empty>
			) : (
				<div className="overflow-hidden rounded-xl border border-border/80 bg-card/40">
					<Table>
						<TableHeader>
							<TableRow className="hover:bg-transparent">
								<TableHead>Repository / Tags</TableHead>
								<TableHead>ID</TableHead>
								<TableHead>Size</TableHead>
								<TableHead>Created</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{filtered.map(img => {
								const tags = img.repoTags?.length
									? img.repoTags
									: ['<none>:<none>'];
								const isBusy = busyId === img.id;
								return (
									<TableRow key={img.id}>
										<TableCell className="max-w-80">
											<Link
												to="/images/$id"
												params={{id: encodeURIComponent(img.id)}}
												className="flex flex-wrap gap-1.5">
												{tags.map(tag => (
													<Badge
														key={tag}
														title={tag}
														variant={
															tag === '<none>:<none>'
																? 'outline'
																: 'secondary'
														}
														className="max-w-72 truncate font-mono hover:underline">
														{tag}
													</Badge>
												))}
											</Link>
										</TableCell>
										<TableCell className="font-mono text-xs text-muted-foreground">
											{img.shortId}
										</TableCell>
										<TableCell className="font-mono text-xs tabular-nums">
											{formatBytes(img.size)}
										</TableCell>
										<TableCell className="text-xs text-muted-foreground tabular-nums">
											{formatUnixTime(img.created)}
										</TableCell>
										<TableCell className="text-right">
											<div className="flex items-center justify-end gap-1">
												<RunContainerSheet
													initialImage={
														img.repoTags?.[0] &&
														img.repoTags[0] !== '<none>:<none>'
															? img.repoTags[0]
															: img.id
													}
													imageId={img.id}
													render={
														<Button variant="ghost" size="icon-xs">
															<PlayIcon />
															<span className="sr-only">
																Run container
															</span>
														</Button>
													}
												/>

												<Tooltip>
													<TooltipTrigger
														render={
															<Button
																variant="ghost"
																size="icon-xs"
																render={
																	<Link
																		to="/images/$id"
																		params={{
																			id: encodeURIComponent(img.id),
																		}}
																	/>
																}
																nativeButton={false}
															/>
														}>
														<LayersIcon />
														<span className="sr-only">
															Inspect & Layers
														</span>
													</TooltipTrigger>
													<TooltipContent>Inspect & Layers</TooltipContent>
												</Tooltip>

												<Tooltip>
													<TooltipTrigger
														render={
															<Button
																variant="ghost"
																size="icon-xs"
																disabled={exportingId === img.id}
																onClick={() => void exportImage(img)}
															/>
														}>
														{exportingId === img.id ? (
															<Spinner />
														) : (
															<DownloadIcon />
														)}
														<span className="sr-only">
															Export image (.tar)
														</span>
													</TooltipTrigger>
													<TooltipContent>
														Export image (.tar)
													</TooltipContent>
												</Tooltip>

												<Button
													variant="ghost"
													size="icon-xs"
													disabled={isBusy}
													onClick={() =>
														void removeImage(img, refreshDaemon)
													}>
													{isBusy ? <Spinner /> : <Trash2Icon />}
													<span className="sr-only">Remove image</span>
												</Button>
											</div>
										</TableCell>
									</TableRow>
								);
							})}
						</TableBody>
					</Table>
				</div>
			)}
		</PageContainer>
	);
}
