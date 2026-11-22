import {useEffect, useState} from 'react';
import {Link, useNavigate} from '@tanstack/react-router';
import {toast} from 'sonner';
import {
	ArrowLeftIcon,
	CopyIcon,
	DownloadIcon,
	ExternalLinkIcon,
	PlayIcon,
	RotateCwIcon,
	SquareIcon,
	Trash2Icon,
} from 'lucide-react';
import {
	Service as ContainersService,
	type Container,
	type Detail,
} from '#bindings/nimdock/src/features/containers';
import {ContainerFilesPanel} from '#/feature/containers/ui/container-files-panel.tsx';
import {ContainerLogsPanel} from '#/feature/containers/ui/container-logs-panel.tsx';
import {ContainerProcessesPanel} from '#/feature/containers/ui/container-processes-panel.tsx';
import {ContainerStatsPanel} from '#/feature/containers/ui/container-stats-panel.tsx';
import {ContainerTerminalPanel} from '#/feature/containers/ui/container-terminal-panel.tsx';
import {useContainersStore} from '#/stores/containers.store.ts';
import {
	getErrorMessage,
	getPortUrl,
	openPortInBrowser,
} from '#/lib/format.ts';
import {useDaemonStore} from '#/stores/daemon.store.ts';
import {CodeEditor} from '#/widgets/shared/code-editor.tsx';
import {StatusDot} from '#/widgets/shared/status-dot.tsx';
import {Badge} from '#/widgets/ui/badge.tsx';
import {Button} from '#/widgets/ui/button.tsx';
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

export type ContainerDetailTab =
	| 'info'
	| 'stats'
	| 'logs'
	| 'processes'
	| 'terminal'
	| 'files'
	| 'env'
	| 'raw';

/** ContainerDetailWorkspace renders tabbed container inspection, stats, logs, processes, terminal, and env views. */
export function ContainerDetailWorkspace({
	container,
	activeTab = 'info',
}: {
	container: Container;
	activeTab?: ContainerDetailTab;
}) {
	const navigate = useNavigate();
	const busyId = useContainersStore(state => state.busyId);
	const runAction = useContainersStore(state => state.runAction);
	const refreshDaemon = useDaemonStore(state => state.refresh);

	const isRunning = container.state === 'running';
	const isBusy = busyId === container.id;
	const publishedPort = (container.ports ?? []).find(p => p.publicPort);
	const [exporting, setExporting] = useState(false);

	function copyId() {
		void navigator.clipboard.writeText(container.id);
		toast.success('Copied container ID');
	}

	async function handleExportArchive() {
		setExporting(true);
		try {
			const savedPath = await ContainersService.ExportArchive(
				container.id,
				container.name,
			);
			if (savedPath) {
				toast.success(`Exported container to ${savedPath}`);
			}
		} catch (err) {
			toast.error(getErrorMessage(err, 'Failed to export container'));
		} finally {
			setExporting(false);
		}
	}

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-6 py-3.5">
				<div className="flex min-w-0 items-center gap-3">
					<Button
						variant="outline"
						size="icon-sm"
						render={<Link to="/containers" />}
						nativeButton={false}>
						<ArrowLeftIcon />
						<span className="sr-only">Back to containers</span>
					</Button>

					<div className="flex min-w-0 flex-col gap-0.5">
						<div className="flex flex-wrap items-center gap-2.5">
							<h2
								title={container.name}
								className="max-w-md truncate text-base font-bold tracking-tight">
								{container.name}
							</h2>
							<StatusDot state={container.state} />
							{container.composeProject && (
								<Badge
									variant="outline"
									className="max-w-36 truncate font-mono text-[11px]">
									{container.composeProject}
								</Badge>
							)}
						</div>
						<div className="flex items-center gap-2 text-xs text-muted-foreground">
							<span
								title={container.image}
								className="max-w-xs truncate font-mono">
								{container.image}
							</span>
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
									<span>{container.shortId}</span>
									<CopyIcon className="size-3" />
								</TooltipTrigger>
								<TooltipContent>Copy full container ID</TooltipContent>
							</Tooltip>
						</div>
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					{publishedPort && (
						<Button
							variant="outline"
							size="sm"
							onClick={() => void openPortInBrowser(publishedPort)}>
							<ExternalLinkIcon data-icon="inline-start" />:
							{publishedPort.publicPort}
						</Button>
					)}

					{isRunning ? (
						<Button
							variant="outline"
							size="sm"
							disabled={isBusy}
							onClick={() =>
								void runAction(
									container.id,
									`Stopped ${container.name}`,
									() => ContainersService.Stop(container.id),
									refreshDaemon,
								)
							}>
							{isBusy ? (
								<Spinner data-icon="inline-start" />
							) : (
								<SquareIcon data-icon="inline-start" />
							)}
							Stop
						</Button>
					) : (
						<Button
							size="sm"
							disabled={isBusy}
							onClick={() =>
								void runAction(
									container.id,
									`Started ${container.name}`,
									() => ContainersService.Start(container.id),
									refreshDaemon,
								)
							}>
							{isBusy ? (
								<Spinner data-icon="inline-start" />
							) : (
								<PlayIcon data-icon="inline-start" />
							)}
							Start
						</Button>
					)}

					<Button
						variant="outline"
						size="sm"
						disabled={isBusy}
						onClick={() =>
							void runAction(
								container.id,
								`Restarted ${container.name}`,
								() => ContainersService.Restart(container.id),
								refreshDaemon,
							)
						}>
						<RotateCwIcon data-icon="inline-start" />
						Restart
					</Button>

					<Button
						variant="outline"
						size="sm"
						disabled={exporting}
						onClick={() => void handleExportArchive()}>
						{exporting ? (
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
							void runAction(
								container.id,
								`Removed ${container.name}`,
								async () => {
									await ContainersService.Remove(container.id, isRunning);
									await navigate({to: '/containers'});
								},
								refreshDaemon,
							)
						}>
						<Trash2Icon data-icon="inline-start" />
						{isRunning ? 'Force Remove' : 'Remove'}
					</Button>
				</div>
			</div>

			<Tabs
				value={activeTab}
				onValueChange={val => {
					void navigate({
						to: '/containers/$id',
						params: {id: container.id},
						search: {tab: val as ContainerDetailTab},
						replace: true,
					});
				}}
				className="flex min-h-0 flex-1 flex-col">
				<div className="border-b border-border/60 px-6">
					<TabsList variant="line">
						<TabsTrigger value="info">Info</TabsTrigger>
						<TabsTrigger value="stats">Stats</TabsTrigger>
						<TabsTrigger value="logs">Logs</TabsTrigger>
						<TabsTrigger value="processes">Processes</TabsTrigger>
						<TabsTrigger value="terminal">Console</TabsTrigger>
						<TabsTrigger value="files">Files</TabsTrigger>
						<TabsTrigger value="env">Env</TabsTrigger>
						<TabsTrigger value="raw">Raw JSON</TabsTrigger>
					</TabsList>
				</div>

				<ContainerDetailTabsBody
					key={container.id}
					container={container}
				/>
			</Tabs>
		</div>
	);
}

function ContainerDetailTabsBody({container}: {container: Container}) {
	const [detail, setDetail] = useState<Detail | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');

	useEffect(() => {
		let cancelled = false;
		ContainersService.Inspect(container.id)
			.then(res => {
				if (!cancelled) {
					setDetail(res);
				}
			})
			.catch(err => {
				if (!cancelled) {
					setError(getErrorMessage(err, 'Failed to inspect container'));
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
	}, [container.id]);

	const isRunning = container.state === 'running';
	const labels = Object.entries(detail?.labels ?? container.labels ?? {});
	const ports = detail?.ports ?? container.ports ?? [];

	return (
		<>
			<TabsContent
				value="info"
				className="min-h-0 flex-1 overflow-auto p-6">
				{loading && !detail ? (
					<div className="flex flex-col gap-3">
						<Skeleton className="h-32 w-full rounded-xl" />
						<Skeleton className="h-24 w-full rounded-xl" />
					</div>
				) : error && !detail ? (
					<p className="text-sm text-destructive">{error}</p>
				) : (
					<div className="mx-auto flex max-w-5xl flex-col gap-6">
						<section className="flex flex-col gap-2">
							<h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
								Container Spec
							</h3>
							<div className="grid gap-x-8 gap-y-2 rounded-xl border border-border/80 bg-card/40 p-4 text-xs sm:grid-cols-2">
								<MetaRow label="ID" value={container.id} mono />
								<MetaRow label="Image" value={container.image} mono />
								<MetaRow
									label="Working Dir"
									value={detail?.workingDir || '/'}
									mono
								/>
								<MetaRow
									label="Command"
									value={
										[
											...(detail?.entrypoint ?? []),
											...(detail?.cmd ?? []),
										].join(' ') || container.command
									}
									mono
								/>
								<MetaRow
									label="Platform / Driver"
									value={`${detail?.platform || 'linux'} / ${detail?.driver || 'overlay2'}`}
								/>
								<MetaRow
									label="Restarts"
									value={String(detail?.restartCount ?? 0)}
								/>
							</div>
						</section>

						<section className="flex flex-col gap-2">
							<h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
								Port Bindings
							</h3>
							<div className="rounded-xl border border-border/80 bg-card/40 p-4">
								{ports.length === 0 ? (
									<p className="text-xs text-muted-foreground">
										No exposed or published ports.
									</p>
								) : (
									<div className="flex flex-wrap gap-2">
										{ports.map((port, idx) => {
											const url = getPortUrl(port);
											return url ? (
												<Button
													key={idx}
													variant="outline"
													size="xs"
													onClick={() => void openPortInBrowser(port)}>
													<span className="font-mono">
														{port.publicPort}:{port.privatePort}/
														{port.type}
													</span>
													<ExternalLinkIcon data-icon="inline-end" />
												</Button>
											) : (
												<Badge
													key={idx}
													variant="secondary"
													className="font-mono">
													{port.privatePort}/{port.type}
												</Badge>
											);
										})}
									</div>
								)}
							</div>
						</section>

						<section className="flex flex-col gap-2">
							<h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
								Mounts ({detail?.mounts?.length ?? 0})
							</h3>
							<div className="rounded-xl border border-border/80 bg-card/40 p-4">
								{detail?.mounts?.length ? (
									<div className="flex flex-col gap-1.5">
										{detail.mounts.map((mount, idx) => (
											<code
												key={idx}
												className="break-all rounded bg-muted/60 px-2.5 py-1.5 font-mono text-xs">
												{mount}
											</code>
										))}
									</div>
								) : (
									<p className="text-xs text-muted-foreground">
										No mounts configured.
									</p>
								)}
							</div>
						</section>

						<section className="flex flex-col gap-2">
							<h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
								Labels ({labels.length})
							</h3>
							<div className="rounded-xl border border-border/80 bg-card/40 p-4">
								{labels.length === 0 ? (
									<p className="text-xs text-muted-foreground">
										No labels attached.
									</p>
								) : (
									<div className="flex flex-col gap-2 text-xs">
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
								)}
							</div>
						</section>
					</div>
				)}
			</TabsContent>

			<TabsContent
				value="stats"
				className="min-h-0 flex-1 overflow-auto p-6">
				<ContainerStatsPanel
					containerId={container.id}
					isRunning={isRunning}
				/>
			</TabsContent>

			<TabsContent
				value="logs"
				className="flex min-h-0 flex-1 flex-col p-6">
				<ContainerLogsPanel containerId={container.id} />
			</TabsContent>

			<TabsContent
				value="processes"
				className="min-h-0 flex-1 overflow-auto p-6">
				<ContainerProcessesPanel
					containerId={container.id}
					isRunning={isRunning}
				/>
			</TabsContent>

			<TabsContent
				value="terminal"
				className="flex min-h-0 flex-1 flex-col p-6">
				<ContainerTerminalPanel
					containerId={container.id}
					isRunning={isRunning}
				/>
			</TabsContent>

			<TabsContent
				value="files"
				className="flex min-h-0 flex-1 flex-col p-6">
				<ContainerFilesPanel
					containerId={container.id}
					isRunning={isRunning}
				/>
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

function MetaRow({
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
				{value || '—'}
			</span>
		</div>
	);
}
