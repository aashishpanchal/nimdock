import {useEffect, useMemo} from 'react';
import {Link} from '@tanstack/react-router';
import {
	ArrowUpRightIcon,
	ExternalLinkIcon,
	FileTextIcon,
	ServerIcon,
	SquareIcon,
	TerminalIcon,
} from 'lucide-react';
import {Service as ContainersService} from '#bindings/nimdock/src/features/containers';
import {RunContainerSheet} from '#/feature/containers/ui/run-container-sheet.tsx';
import {useContainersStore} from '#/stores/containers.store.ts';
import {DaemonDisconnectedState} from '#/feature/daemon/ui/daemon-disconnected-state.tsx';
import {SocketDialog} from '#/feature/daemon/ui/socket-dialog.tsx';
import {useImagesStore} from '#/stores/images.store.ts';
import {useNetworksStore} from '#/stores/networks.store.ts';
import {useVolumesStore} from '#/stores/volumes.store.ts';
import {formatBytes, openPortInBrowser} from '#/lib/format.ts';
import {useDaemonStore} from '#/stores/daemon.store.ts';
import {PageContainer} from '#/widgets/shared/page-container.tsx';
import {StatusDot} from '#/widgets/shared/status-dot.tsx';
import {Badge} from '#/widgets/ui/badge.tsx';
import {Button} from '#/widgets/ui/button.tsx';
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

/** OverviewPage displays Docker engine summary metrics, quick actions, and active containers. */
export function OverviewPage() {
	const status = useDaemonStore(state => state.status);
	const overview = useDaemonStore(state => state.overview);
	const loading = useDaemonStore(state => state.loading);
	const refreshDaemon = useDaemonStore(state => state.refresh);

	const containers = useContainersStore(state => state.containers);
	const busyId = useContainersStore(state => state.busyId);
	const fetchContainers = useContainersStore(
		state => state.fetchContainers,
	);
	const runAction = useContainersStore(state => state.runAction);
	const images = useImagesStore(state => state.images);
	const fetchImages = useImagesStore(state => state.fetchImages);
	const volumes = useVolumesStore(state => state.volumes);
	const fetchVolumes = useVolumesStore(state => state.fetchVolumes);
	const networks = useNetworksStore(state => state.networks);
	const fetchNetworks = useNetworksStore(state => state.fetchNetworks);

	useEffect(() => {
		if (!status?.connected) {
			return;
		}
		void Promise.all([
			fetchContainers(),
			fetchImages(),
			fetchVolumes(),
			fetchNetworks(),
		]);
	}, [
		status?.connected,
		fetchContainers,
		fetchImages,
		fetchVolumes,
		fetchNetworks,
	]);

	const runningContainers = useMemo(
		() => containers.filter(c => c.state === 'running'),
		[containers],
	);

	const stacksCount = useMemo(() => {
		const projects = new Set<string>();
		for (const c of containers) {
			if (c.composeProject) {
				projects.add(c.composeProject);
			}
		}
		return projects.size;
	}, [containers]);

	const totalImagesSize = useMemo(
		() => images.reduce((acc, img) => acc + (img.size || 0), 0),
		[images],
	);

	if (loading && !overview) {
		return (
			<PageContainer icon={ServerIcon} title="Environment">
				<Skeleton className="h-24 w-full rounded-xl" />
				<Skeleton className="h-56 w-full rounded-xl" />
			</PageContainer>
		);
	}

	if (!status?.connected || !overview) {
		return <DaemonDisconnectedState />;
	}

	return (
		<PageContainer
			icon={ServerIcon}
			title={overview.name || 'Docker Engine'}
			description={
				<span className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
					<span>{overview.host}</span>
					<span>•</span>
					<span>
						{overview.platform || `Docker ${overview.serverVersion}`}
					</span>
				</span>
			}
			actions={
				<>
					<div className="flex h-8 items-center gap-2 rounded-lg border border-border/60 bg-muted/40 px-3">
						<StatusDot state="connected" label="Online" />
					</div>
					<SocketDialog />
					<RunContainerSheet />
				</>
			}>
			<div className="grid grid-cols-2 divide-y divide-border/70 overflow-hidden rounded-xl border border-border/80 bg-card/40 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
				<Link
					to="/containers"
					className="group flex flex-col gap-1 p-4 transition-colors hover:bg-muted/40">
					<div className="flex items-center justify-between text-xs text-muted-foreground">
						<span>Containers</span>
						<ArrowUpRightIcon className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
					</div>
					<div className="flex items-baseline gap-2">
						<span className="font-mono text-2xl font-bold tabular-nums">
							{overview.containersRunning}
						</span>
						<span className="font-mono text-xs text-muted-foreground tabular-nums">
							/ {overview.containers} total
						</span>
					</div>
					<span className="text-[11px] text-muted-foreground">
						{stacksCount} compose stack{stacksCount === 1 ? '' : 's'}
					</span>
				</Link>

				<Link
					to="/images"
					className="group flex flex-col gap-1 p-4 transition-colors hover:bg-muted/40">
					<div className="flex items-center justify-between text-xs text-muted-foreground">
						<span>Images</span>
						<ArrowUpRightIcon className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
					</div>
					<div className="flex items-baseline gap-2">
						<span className="font-mono text-2xl font-bold tabular-nums">
							{overview.images}
						</span>
						<span className="font-mono text-xs text-muted-foreground tabular-nums">
							{formatBytes(totalImagesSize)}
						</span>
					</div>
					<span className="text-[11px] text-muted-foreground">
						{overview.storageDriver || 'overlay2'} driver
					</span>
				</Link>

				<Link
					to="/volumes"
					className="group flex flex-col gap-1 p-4 transition-colors hover:bg-muted/40">
					<div className="flex items-center justify-between text-xs text-muted-foreground">
						<span>Storage & Net</span>
						<ArrowUpRightIcon className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
					</div>
					<div className="flex items-baseline gap-2">
						<span className="font-mono text-2xl font-bold tabular-nums">
							{volumes.length}
						</span>
						<span className="font-mono text-xs text-muted-foreground tabular-nums">
							vol • {networks.length} net
						</span>
					</div>
					<span className="text-[11px] text-muted-foreground">
						Local volumes & bridges
					</span>
				</Link>

				<div className="flex flex-col gap-1 p-4">
					<span className="text-xs text-muted-foreground">
						Host Capacity
					</span>
					<div className="flex items-baseline gap-2">
						<span className="font-mono text-2xl font-bold tabular-nums">
							{overview.ncpu}
						</span>
						<span className="font-mono text-xs text-muted-foreground tabular-nums">
							vCPU • {formatBytes(overview.memTotal)}
						</span>
					</div>
					<span className="truncate font-mono text-[11px] text-muted-foreground">
						{overview.architecture} ({overview.osType})
					</span>
				</div>
			</div>

			<div className="flex flex-col gap-2">
				<div className="flex items-center justify-between">
					<h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
						Active Containers ({runningContainers.length})
					</h2>
					<Button
						variant="ghost"
						size="xs"
						render={<Link to="/containers" />}
						nativeButton={false}>
						View all
						<ArrowUpRightIcon data-icon="inline-end" />
					</Button>
				</div>

				{runningContainers.length === 0 ? (
					<div className="flex items-center justify-between rounded-xl border border-dashed border-border/80 bg-card/30 px-4 py-6 text-xs text-muted-foreground">
						<span>No containers currently running.</span>
						<RunContainerSheet />
					</div>
				) : (
					<div className="overflow-hidden rounded-xl border border-border/80 bg-card/40">
						<Table>
							<TableHeader>
								<TableRow className="hover:bg-transparent">
									<TableHead>Name</TableHead>
									<TableHead>Image</TableHead>
									<TableHead>Ports</TableHead>
									<TableHead>Uptime</TableHead>
									<TableHead className="text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{runningContainers.slice(0, 6).map(container => {
									const isBusy = busyId === container.id;
									const ports = (container.ports ?? []).filter(
										p => p.publicPort,
									);
									return (
										<TableRow key={container.id}>
											<TableCell className="max-w-64">
												<div className="flex min-w-0 items-center gap-2.5">
													<StatusDot state={container.state} label="" />
													<Link
														to="/containers/$id"
														params={{id: container.id}}
														search={{tab: 'info'}}
														title={container.name}
														className="min-w-0 truncate font-medium hover:underline">
														{container.name}
													</Link>
													{container.composeProject && (
														<Badge
															variant="outline"
															className="max-w-28 shrink-0 truncate text-[10px]">
															{container.composeProject}
														</Badge>
													)}
												</div>
											</TableCell>
											<TableCell className="max-w-52 truncate font-mono text-xs text-muted-foreground">
												{container.image}
											</TableCell>
											<TableCell>
												<div className="flex flex-wrap gap-1">
													{ports.length === 0 ? (
														<span className="text-xs text-muted-foreground">
															—
														</span>
													) : (
														ports.slice(0, 2).map((p, idx) => (
															<Button
																key={idx}
																variant="outline"
																size="xs"
																onClick={() => void openPortInBrowser(p)}>
																<span className="font-mono">
																	{p.publicPort}:{p.privatePort}
																</span>
																<ExternalLinkIcon data-icon="inline-end" />
															</Button>
														))
													)}
												</div>
											</TableCell>
											<TableCell className="text-xs text-muted-foreground">
												{container.status}
											</TableCell>
											<TableCell className="text-right">
												<div className="flex items-center justify-end gap-1">
													<Button
														variant="ghost"
														size="icon-xs"
														render={
															<Link
																to="/containers/$id"
																params={{id: container.id}}
																search={{tab: 'logs'}}
															/>
														}
														nativeButton={false}>
														<FileTextIcon />
														<span className="sr-only">Logs</span>
													</Button>
													<Button
														variant="ghost"
														size="icon-xs"
														render={
															<Link
																to="/containers/$id"
																params={{id: container.id}}
																search={{tab: 'terminal'}}
															/>
														}
														nativeButton={false}>
														<TerminalIcon />
														<span className="sr-only">Console</span>
													</Button>
													<Button
														variant="ghost"
														size="icon-xs"
														disabled={isBusy}
														onClick={() =>
															void runAction(
																container.id,
																`Stopped ${container.name}`,
																() => ContainersService.Stop(container.id),
																refreshDaemon,
															)
														}>
														{isBusy ? <Spinner /> : <SquareIcon />}
														<span className="sr-only">Stop</span>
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
			</div>

			<div className="flex flex-col gap-2">
				<h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
					Engine Metadata
				</h2>
				<div className="grid gap-x-8 gap-y-2 rounded-xl border border-border/80 bg-card/40 p-4 text-xs sm:grid-cols-2">
					<SpecRow label="Server Version" value={overview.serverVersion} />
					<SpecRow label="API Version" value={overview.apiVersion} />
					<SpecRow
						label="Operating System"
						value={overview.operatingSystem}
					/>
					<SpecRow label="Kernel" value={overview.kernelVersion} />
					<SpecRow label="Docker Root" value={overview.dockerRootDir} />
					<SpecRow label="Storage Driver" value={overview.storageDriver} />
				</div>
			</div>
		</PageContainer>
	);
}

function SpecRow({label, value}: {label: string; value: string}) {
	return (
		<div className="flex items-center justify-between gap-4 border-b border-border/50 py-1.5 last:border-b-0">
			<span className="text-muted-foreground">{label}</span>
			<span className="truncate font-mono">{value || '—'}</span>
		</div>
	);
}
