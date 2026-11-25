import {useEffect, useMemo, useState} from 'react';
import {
	NetworkIcon,
	RefreshCwIcon,
	SearchIcon,
	SparklesIcon,
	Trash2Icon,
} from 'lucide-react';
import {DaemonDisconnectedState} from '#/feature/daemon/ui/daemon-disconnected-state.tsx';
import {useNetworksStore} from '#/stores/networks.store.ts';
import {formatIsoTime} from '#/lib/format.ts';
import {useDaemonStore} from '#/stores/daemon.store.ts';
import {PageContainer} from '#/widgets/shared/page-container.tsx';
import {Badge} from '#/widgets/ui/badge.tsx';
import {Button} from '#/widgets/ui/button.tsx';
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from '#/widgets/ui/empty.tsx';
import {CreateNetworkSheet} from '../ui/create-network-sheet.tsx';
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

const BUILTIN_NETWORKS = new Set(['bridge', 'host', 'none']);

/** NetworksPage lists Docker networks with driver, subnet, and pruning controls. */
export function NetworksPage() {
	const connected = useDaemonStore(
		state => state.status?.connected ?? false,
	);
	const daemonLoading = useDaemonStore(state => state.loading);

	const networks = useNetworksStore(state => state.networks);
	const loading = useNetworksStore(state => state.loading);
	const busyId = useNetworksStore(state => state.busyId);
	const pruning = useNetworksStore(state => state.pruning);
	const fetchNetworks = useNetworksStore(state => state.fetchNetworks);
	const clearNetworks = useNetworksStore(state => state.clear);
	const removeNetwork = useNetworksStore(state => state.removeNetwork);
	const pruneNetworks = useNetworksStore(state => state.pruneNetworks);

	const [search, setSearch] = useState('');

	useEffect(() => {
		if (connected) {
			void fetchNetworks();
		} else {
			clearNetworks();
		}
	}, [connected, fetchNetworks, clearNetworks]);

	const filtered = useMemo(() => {
		const query = search.trim().toLowerCase();
		if (!query) {
			return networks;
		}
		return networks.filter(
			n =>
				n.name.toLowerCase().includes(query) ||
				n.driver.toLowerCase().includes(query) ||
				n.subnet.toLowerCase().includes(query),
		);
	}, [networks, search]);

	if (!daemonLoading && !connected) {
		return <DaemonDisconnectedState />;
	}

	return (
		<PageContainer
			icon={NetworkIcon}
			title="Networks"
			description={`${networks.length} configured networks`}
			actions={
				<>
					<Button
						variant="outline"
						size="sm"
						onClick={() => void pruneNetworks()}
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
						onClick={() => void fetchNetworks()}
						disabled={loading}>
						<RefreshCwIcon
							data-icon="inline-start"
							className={loading ? 'animate-spin' : undefined}
						/>
						Refresh
					</Button>
					<CreateNetworkSheet />
				</>
			}>
			<div className="relative">
				<SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground/70" />
				<Input
					value={search}
					onChange={e => setSearch(e.currentTarget.value)}
					placeholder="Search networks by name, driver, or subnet..."
					className="h-9 rounded-lg pl-9 text-sm hover:border-foreground/25"
				/>
			</div>

			{loading && networks.length === 0 ? (
				<div className="flex flex-col gap-2 rounded-xl border border-border/80 p-4">
					{Array.from({length: 4}).map((_, i) => (
						<Skeleton key={i} className="h-10 w-full" />
					))}
				</div>
			) : filtered.length === 0 ? (
				<Empty className="rounded-xl border border-dashed border-border/80">
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<NetworkIcon />
						</EmptyMedia>
						<EmptyTitle>No networks found</EmptyTitle>
						<EmptyDescription>
							Bridge and overlay networks will appear here.
						</EmptyDescription>
					</EmptyHeader>
					<EmptyContent>
						<CreateNetworkSheet />
					</EmptyContent>
				</Empty>
			) : (
				<div className="overflow-hidden rounded-xl border border-border/80 bg-card/40">
					<Table>
						<TableHeader>
							<TableRow className="hover:bg-transparent">
								<TableHead>Name</TableHead>
								<TableHead>Driver</TableHead>
								<TableHead>Subnet</TableHead>
								<TableHead>Gateway</TableHead>
								<TableHead>Flags</TableHead>
								<TableHead>Created</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{filtered.map(net => {
								const isBuiltin = BUILTIN_NETWORKS.has(net.name);
								const isBusy = busyId === net.id;
								return (
									<TableRow key={net.id}>
										<TableCell className="max-w-56">
											<div className="flex min-w-0 flex-col">
												<span
													title={net.name}
													className="truncate font-medium">
													{net.name}
												</span>
												<span className="truncate font-mono text-[11px] text-muted-foreground">
													{net.shortId}
												</span>
											</div>
										</TableCell>
										<TableCell>
											<Badge variant="outline">{net.driver || '—'}</Badge>
										</TableCell>
										<TableCell className="font-mono text-xs tabular-nums">
											{net.subnet || '—'}
										</TableCell>
										<TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
											{net.gateway || '—'}
										</TableCell>
										<TableCell>
											<div className="flex flex-wrap gap-1">
												{isBuiltin && (
													<Badge variant="secondary">Built-in</Badge>
												)}
												{net.internal && (
													<Badge variant="outline">Internal</Badge>
												)}
												{net.attachable && (
													<Badge variant="outline">Attachable</Badge>
												)}
											</div>
										</TableCell>
										<TableCell className="text-xs text-muted-foreground tabular-nums">
											{formatIsoTime(net.created)}
										</TableCell>
										<TableCell className="text-right">
											<Button
												variant="ghost"
												size="icon-xs"
												disabled={isBuiltin || isBusy}
												onClick={() => void removeNetwork(net)}>
												{isBusy ? <Spinner /> : <Trash2Icon />}
												<span className="sr-only">Remove network</span>
											</Button>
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
