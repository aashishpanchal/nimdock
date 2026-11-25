import {useEffect, useMemo, useState} from 'react';
import {
	HardDriveIcon,
	RefreshCwIcon,
	SearchIcon,
	SparklesIcon,
	Trash2Icon,
} from 'lucide-react';
import {DaemonDisconnectedState} from '#/feature/daemon/ui/daemon-disconnected-state.tsx';
import {useVolumesStore} from '#/stores/volumes.store.ts';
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
import {CreateVolumeSheet} from '../ui/create-volume-sheet.tsx';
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

/** VolumesPage lists Docker volumes with search, removal, and unused-volume pruning. */
export function VolumesPage() {
	const connected = useDaemonStore(
		state => state.status?.connected ?? false,
	);
	const daemonLoading = useDaemonStore(state => state.loading);

	const volumes = useVolumesStore(state => state.volumes);
	const loading = useVolumesStore(state => state.loading);
	const busyName = useVolumesStore(state => state.busyName);
	const pruning = useVolumesStore(state => state.pruning);
	const fetchVolumes = useVolumesStore(state => state.fetchVolumes);
	const clearVolumes = useVolumesStore(state => state.clear);
	const removeVolume = useVolumesStore(state => state.removeVolume);
	const pruneVolumes = useVolumesStore(state => state.pruneVolumes);

	const [search, setSearch] = useState('');

	useEffect(() => {
		if (connected) {
			void fetchVolumes();
		} else {
			clearVolumes();
		}
	}, [connected, fetchVolumes, clearVolumes]);

	const filtered = useMemo(() => {
		const query = search.trim().toLowerCase();
		if (!query) {
			return volumes;
		}
		return volumes.filter(
			v =>
				v.name.toLowerCase().includes(query) ||
				v.driver.toLowerCase().includes(query),
		);
	}, [volumes, search]);

	if (!daemonLoading && !connected) {
		return <DaemonDisconnectedState />;
	}

	return (
		<PageContainer
			icon={HardDriveIcon}
			title="Volumes"
			description={`${volumes.length} persistent volumes`}
			actions={
				<>
					<Button
						variant="outline"
						size="sm"
						onClick={() => void pruneVolumes()}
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
						onClick={() => void fetchVolumes()}
						disabled={loading}>
						<RefreshCwIcon
							data-icon="inline-start"
							className={loading ? 'animate-spin' : undefined}
						/>
						Refresh
					</Button>
					<CreateVolumeSheet />
				</>
			}>
			<div className="relative">
				<SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground/70" />
				<Input
					value={search}
					onChange={e => setSearch(e.currentTarget.value)}
					placeholder="Search volumes by name or driver..."
					className="h-9 rounded-lg pl-9 text-sm hover:border-foreground/25"
				/>
			</div>

			{loading && volumes.length === 0 ? (
				<div className="flex flex-col gap-2 rounded-xl border border-border/80 p-4">
					{Array.from({length: 5}).map((_, i) => (
						<Skeleton key={i} className="h-10 w-full" />
					))}
				</div>
			) : filtered.length === 0 ? (
				<Empty className="rounded-xl border border-dashed border-border/80">
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<HardDriveIcon />
						</EmptyMedia>
						<EmptyTitle>No volumes found</EmptyTitle>
						<EmptyDescription>
							Create a volume or mount persistent storage in a container.
						</EmptyDescription>
					</EmptyHeader>
					<EmptyContent>
						<CreateVolumeSheet />
					</EmptyContent>
				</Empty>
			) : (
				<div className="overflow-hidden rounded-xl border border-border/80 bg-card/40">
					<Table>
						<TableHeader>
							<TableRow className="hover:bg-transparent">
								<TableHead>Name</TableHead>
								<TableHead>Driver</TableHead>
								<TableHead>Mountpoint</TableHead>
								<TableHead>Created</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{filtered.map(vol => {
								const isBusy = busyName === vol.name;
								return (
									<TableRow key={vol.name}>
										<TableCell className="max-w-52 truncate font-medium">
											{vol.name}
										</TableCell>
										<TableCell>
											<Badge variant="outline">{vol.driver}</Badge>
										</TableCell>
										<TableCell className="max-w-72 truncate font-mono text-xs text-muted-foreground">
											{vol.mountpoint}
										</TableCell>
										<TableCell className="text-xs text-muted-foreground tabular-nums">
											{formatIsoTime(vol.createdAt)}
										</TableCell>
										<TableCell className="text-right">
											<Button
												variant="ghost"
												size="icon-xs"
												disabled={isBusy}
												onClick={() => void removeVolume(vol.name)}>
												{isBusy ? <Spinner /> : <Trash2Icon />}
												<span className="sr-only">Remove volume</span>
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
