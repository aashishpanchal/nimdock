import {useEffect} from 'react';
import {Link} from '@tanstack/react-router';
import {ContainerIcon} from 'lucide-react';
import {DaemonDisconnectedState} from '#/feature/daemon/ui/daemon-disconnected-state.tsx';
import {useContainersStore} from '#/stores/containers.store.ts';
import {useDaemonStore} from '#/stores/daemon.store.ts';
import {Button} from '#/widgets/ui/button.tsx';
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from '#/widgets/ui/empty.tsx';
import {Skeleton} from '#/widgets/ui/skeleton.tsx';
import {
	ContainerDetailWorkspace,
	type ContainerDetailTab,
} from '../ui/container-detail-workspace.tsx';

/** ContainerDetailPage resolves a container by ID and renders its inspection workspace. */
export function ContainerDetailPage({
	containerId,
	tab,
}: {
	containerId: string;
	tab: ContainerDetailTab;
}) {
	const connected = useDaemonStore(
		state => state.status?.connected ?? false,
	);
	const daemonLoading = useDaemonStore(state => state.loading);
	const containers = useContainersStore(state => state.containers);
	const loading = useContainersStore(state => state.loading);
	const fetchContainers = useContainersStore(
		state => state.fetchContainers,
	);

	useEffect(() => {
		if (connected && containers.length === 0) {
			void fetchContainers();
		}
	}, [connected, containers.length, fetchContainers]);

	if (!daemonLoading && !connected) {
		return <DaemonDisconnectedState />;
	}

	const container = containers.find(c => c.id === containerId);

	if (loading && !container) {
		return (
			<div className="flex flex-col gap-4 p-6">
				<Skeleton className="h-14 w-full" />
				<Skeleton className="h-64 w-full" />
			</div>
		);
	}

	if (!container) {
		return (
			<div className="flex flex-1 items-center justify-center p-6">
				<Empty className="max-w-md border">
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<ContainerIcon />
						</EmptyMedia>
						<EmptyTitle>Container not found</EmptyTitle>
						<EmptyDescription>
							This container may have been removed or is no longer on the
							daemon.
						</EmptyDescription>
					</EmptyHeader>
					<EmptyContent>
						<Button
							render={<Link to="/containers" />}
							nativeButton={false}>
							Back to Containers
						</Button>
					</EmptyContent>
				</Empty>
			</div>
		);
	}

	return (
		<ContainerDetailWorkspace container={container} activeTab={tab} />
	);
}
