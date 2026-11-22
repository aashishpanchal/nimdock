import {useEffect, useMemo, useState} from 'react';
import {Link} from '@tanstack/react-router';
import {
	ActivityIcon,
	ContainerIcon,
	ExternalLinkIcon,
	FileTextIcon,
	InfoIcon,
	LayersIcon,
	MoreHorizontalIcon,
	PlayIcon,
	RefreshCwIcon,
	RotateCwIcon,
	SearchIcon,
	SquareIcon,
	TerminalIcon,
	Trash2Icon,
} from 'lucide-react';
import {Service as ContainersService} from '#bindings/nimdock/src/features/containers';
import {RunContainerSheet} from '#/feature/containers/ui/run-container-sheet.tsx';
import {useContainersStore} from '#/stores/containers.store.ts';
import {DaemonDisconnectedState} from '#/feature/daemon/ui/daemon-disconnected-state.tsx';
import {formatUnixTime, openPortInBrowser} from '#/lib/format.ts';
import {useDaemonStore} from '#/stores/daemon.store.ts';
import {PageContainer} from '#/widgets/shared/page-container.tsx';
import {StatusDot} from '#/widgets/shared/status-dot.tsx';
import {Badge} from '#/widgets/ui/badge.tsx';
import {Button} from '#/widgets/ui/button.tsx';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '#/widgets/ui/dropdown-menu.tsx';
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
import {Tabs, TabsList, TabsTrigger} from '#/widgets/ui/tabs.tsx';
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from '#/widgets/ui/tooltip.tsx';

type FilterTab = 'all' | 'running' | 'stopped';

/** ContainersPage lists compose-grouped and standalone containers with lifecycle actions. */
export function ContainersPage() {
	const connected = useDaemonStore(
		state => state.status?.connected ?? false,
	);
	const daemonLoading = useDaemonStore(state => state.loading);
	const refreshDaemon = useDaemonStore(state => state.refresh);

	const containers = useContainersStore(state => state.containers);
	const loading = useContainersStore(state => state.loading);
	const busyId = useContainersStore(state => state.busyId);
	const fetchContainers = useContainersStore(
		state => state.fetchContainers,
	);
	const clearContainers = useContainersStore(state => state.clear);
	const runAction = useContainersStore(state => state.runAction);

	const [search, setSearch] = useState('');
	const [filter, setFilter] = useState<FilterTab>('all');
	const [stackFilter, setStackFilter] = useState<string>('all');

	useEffect(() => {
		if (connected) {
			void fetchContainers();
		} else {
			clearContainers();
		}
	}, [connected, fetchContainers, clearContainers]);

	const stacks = useMemo(() => {
		const set = new Set<string>();
		for (const c of containers) {
			if (c.composeProject) {
				set.add(c.composeProject);
			}
		}
		return Array.from(set).sort();
	}, [containers]);

	const runningCount = useMemo(
		() => containers.filter(c => c.state === 'running').length,
		[containers],
	);

	const filtered = useMemo(() => {
		const query = search.trim().toLowerCase();
		return containers.filter(item => {
			if (filter === 'running' && item.state !== 'running') {
				return false;
			}
			if (filter === 'stopped' && item.state === 'running') {
				return false;
			}
			if (stackFilter !== 'all' && item.composeProject !== stackFilter) {
				return false;
			}
			if (!query) {
				return true;
			}
			return (
				item.name.toLowerCase().includes(query) ||
				item.image.toLowerCase().includes(query) ||
				item.composeProject.toLowerCase().includes(query) ||
				item.shortId.toLowerCase().includes(query)
			);
		});
	}, [containers, filter, stackFilter, search]);

	if (!daemonLoading && !connected) {
		return <DaemonDisconnectedState />;
	}

	return (
		<PageContainer
			icon={ContainerIcon}
			title="Containers"
			description={`${runningCount} running · ${containers.length} total`}
			actions={
				<>
					<Button
						variant="outline"
						size="sm"
						onClick={() => void fetchContainers()}
						disabled={loading}>
						<RefreshCwIcon
							data-icon="inline-start"
							className={loading ? 'animate-spin' : undefined}
						/>
						Refresh
					</Button>
					<RunContainerSheet />
				</>
			}>
			<div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
				<div className="relative flex-1">
					<SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground/70" />
					<Input
						value={search}
						onChange={e => setSearch(e.currentTarget.value)}
						placeholder="Search containers by name, image, stack, or ID..."
						className="h-9 rounded-lg pl-9 text-sm hover:border-foreground/25"
					/>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<Tabs
						value={filter}
						onValueChange={v => setFilter(v as FilterTab)}>
						<TabsList>
							<TabsTrigger value="all">
								All ({containers.length})
							</TabsTrigger>
							<TabsTrigger value="running">
								Running ({runningCount})
							</TabsTrigger>
							<TabsTrigger value="stopped">
								Stopped ({containers.length - runningCount})
							</TabsTrigger>
						</TabsList>
					</Tabs>

					{stacks.length > 0 && (
						<DropdownMenu>
							<DropdownMenuTrigger
								render={
									<Button
										variant="outline"
										size="sm"
										className="h-9 gap-1.5">
										<LayersIcon className="size-3.5 text-muted-foreground" />
										{stackFilter === 'all' ? 'All Stacks' : stackFilter}
									</Button>
								}
							/>
							<DropdownMenuContent align="end">
								<DropdownMenuGroup>
									<DropdownMenuItem onClick={() => setStackFilter('all')}>
										All Stacks
									</DropdownMenuItem>
									{stacks.map(stack => (
										<DropdownMenuItem
											key={stack}
											onClick={() => setStackFilter(stack)}>
											{stack}
										</DropdownMenuItem>
									))}
								</DropdownMenuGroup>
							</DropdownMenuContent>
						</DropdownMenu>
					)}
				</div>
			</div>

			{loading && containers.length === 0 ? (
				<div className="flex flex-col gap-2 rounded-xl border border-border/80 p-4">
					{Array.from({length: 5}).map((_, i) => (
						<Skeleton key={i} className="h-10 w-full" />
					))}
				</div>
			) : filtered.length === 0 ? (
				<Empty className="rounded-xl border border-dashed border-border/80">
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<ContainerIcon />
						</EmptyMedia>
						<EmptyTitle>No containers found</EmptyTitle>
						<EmptyDescription>
							{search
								? 'Try clearing your search or changing filters.'
								: 'Launch a container from any image to manage it here.'}
						</EmptyDescription>
					</EmptyHeader>
				</Empty>
			) : (
				<div className="overflow-hidden rounded-xl border border-border/80 bg-card/40">
					<Table>
						<TableHeader>
							<TableRow className="hover:bg-transparent">
								<TableHead>Name</TableHead>
								<TableHead>State</TableHead>
								<TableHead>Quick Actions</TableHead>
								<TableHead>Stack</TableHead>
								<TableHead>Image</TableHead>
								<TableHead>Ports</TableHead>
								<TableHead>Created</TableHead>
								<TableHead className="text-right">Controls</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{filtered.map(container => {
								const isRunning = container.state === 'running';
								const isBusy = busyId === container.id;
								const ports = (container.ports ?? []).filter(
									p => p.publicPort || p.privatePort,
								);

								return (
									<TableRow key={container.id}>
										<TableCell className="max-w-56">
											<div className="flex min-w-0 flex-col">
												<Link
													to="/containers/$id"
													params={{id: container.id}}
													search={{tab: 'info'}}
													title={container.name}
													className="truncate font-medium text-foreground hover:underline">
													{container.name}
												</Link>
												<span className="truncate font-mono text-[11px] text-muted-foreground">
													{container.shortId}
												</span>
											</div>
										</TableCell>

										<TableCell className="max-w-36">
											<div className="flex min-w-0 flex-col gap-0.5">
												<StatusDot state={container.state} />
												<span
													title={container.status}
													className="truncate text-[11px] text-muted-foreground">
													{container.status}
												</span>
											</div>
										</TableCell>

										<TableCell>
											<div className="flex items-center gap-0.5">
												<Tooltip>
													<TooltipTrigger
														render={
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
																nativeButton={false}
															/>
														}>
														<FileTextIcon />
														<span className="sr-only">Logs</span>
													</TooltipTrigger>
													<TooltipContent>Logs</TooltipContent>
												</Tooltip>

												<Tooltip>
													<TooltipTrigger
														render={
															<Button
																variant="ghost"
																size="icon-xs"
																render={
																	<Link
																		to="/containers/$id"
																		params={{id: container.id}}
																		search={{tab: 'info'}}
																	/>
																}
																nativeButton={false}
															/>
														}>
														<InfoIcon />
														<span className="sr-only">Inspect</span>
													</TooltipTrigger>
													<TooltipContent>Inspect</TooltipContent>
												</Tooltip>

												<Tooltip>
													<TooltipTrigger
														render={
															<Button
																variant="ghost"
																size="icon-xs"
																render={
																	<Link
																		to="/containers/$id"
																		params={{id: container.id}}
																		search={{tab: 'stats'}}
																	/>
																}
																nativeButton={false}
															/>
														}>
														<ActivityIcon />
														<span className="sr-only">Stats</span>
													</TooltipTrigger>
													<TooltipContent>Stats</TooltipContent>
												</Tooltip>

												<Tooltip>
													<TooltipTrigger
														render={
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
																nativeButton={false}
															/>
														}>
														<TerminalIcon />
														<span className="sr-only">Console</span>
													</TooltipTrigger>
													<TooltipContent>Console</TooltipContent>
												</Tooltip>
											</div>
										</TableCell>

										<TableCell>
											{container.composeProject ? (
												<Badge
													variant="outline"
													className="font-mono text-[11px]">
													{container.composeProject}
												</Badge>
											) : (
												<span className="text-xs text-muted-foreground">
													—
												</span>
											)}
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
													ports.slice(0, 3).map((p, idx) =>
														p.publicPort ? (
															<Button
																key={idx}
																variant="outline"
																size="xs"
																onClick={() => void openPortInBrowser(p)}>
																<span className="font-mono tabular-nums">
																	{p.publicPort}:{p.privatePort}
																</span>
																<ExternalLinkIcon data-icon="inline-end" />
															</Button>
														) : (
															<span
																key={idx}
																className="rounded border border-border/60 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
																{p.privatePort}/{p.type}
															</span>
														),
													)
												)}
											</div>
										</TableCell>

										<TableCell className="text-xs text-muted-foreground tabular-nums">
											{formatUnixTime(container.created)}
										</TableCell>

										<TableCell className="text-right">
											<div className="flex items-center justify-end gap-1">
												{isBusy ? (
													<Spinner />
												) : isRunning ? (
													<Button
														variant="ghost"
														size="icon-xs"
														onClick={() =>
															void runAction(
																container.id,
																`Stopped ${container.name}`,
																() => ContainersService.Stop(container.id),
																refreshDaemon,
															)
														}>
														<SquareIcon />
														<span className="sr-only">Stop container</span>
													</Button>
												) : (
													<Button
														variant="ghost"
														size="icon-xs"
														onClick={() =>
															void runAction(
																container.id,
																`Started ${container.name}`,
																() =>
																	ContainersService.Start(container.id),
																refreshDaemon,
															)
														}>
														<PlayIcon />
														<span className="sr-only">
															Start container
														</span>
													</Button>
												)}

												<DropdownMenu>
													<DropdownMenuTrigger
														render={
															<Button variant="ghost" size="icon-xs" />
														}>
														<MoreHorizontalIcon />
														<span className="sr-only">More actions</span>
													</DropdownMenuTrigger>
													<DropdownMenuContent align="end">
														<DropdownMenuGroup>
															<DropdownMenuItem
																disabled={isBusy}
																onClick={() =>
																	void runAction(
																		container.id,
																		`Restarted ${container.name}`,
																		() =>
																			ContainersService.Restart(
																				container.id,
																			),
																		refreshDaemon,
																	)
																}>
																<RotateCwIcon />
																Restart
															</DropdownMenuItem>
														</DropdownMenuGroup>
														<DropdownMenuSeparator />
														<DropdownMenuGroup>
															<DropdownMenuItem
																variant="destructive"
																disabled={isBusy}
																onClick={() =>
																	void runAction(
																		container.id,
																		`Removed ${container.name}`,
																		() =>
																			ContainersService.Remove(
																				container.id,
																				isRunning,
																			),
																		refreshDaemon,
																	)
																}>
																<Trash2Icon />
																{isRunning ? 'Force Remove' : 'Remove'}
															</DropdownMenuItem>
														</DropdownMenuGroup>
													</DropdownMenuContent>
												</DropdownMenu>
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
