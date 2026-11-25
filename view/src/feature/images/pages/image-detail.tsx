import {useEffect} from 'react';
import {Link} from '@tanstack/react-router';
import {BoxIcon} from 'lucide-react';
import {DaemonDisconnectedState} from '#/feature/daemon/ui/daemon-disconnected-state.tsx';
import {useDaemonStore} from '#/stores/daemon.store.ts';
import {useImagesStore} from '#/stores/images.store.ts';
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
import {ImageDetailWorkspace} from '../ui/image-detail-workspace.tsx';

/** ImageDetailPage resolves an image by ID and renders its inspection workspace. */
export function ImageDetailPage({imageId}: {imageId: string}) {
	const connected = useDaemonStore(
		state => state.status?.connected ?? false,
	);
	const daemonLoading = useDaemonStore(state => state.loading);
	const images = useImagesStore(state => state.images);
	const loading = useImagesStore(state => state.loading);
	const fetchImages = useImagesStore(state => state.fetchImages);

	useEffect(() => {
		if (connected && images.length === 0) {
			void fetchImages();
		}
	}, [connected, images.length, fetchImages]);

	if (!daemonLoading && !connected) {
		return <DaemonDisconnectedState />;
	}

	const image = images.find(i => i.id === imageId);

	if (loading && !image) {
		return (
			<div className="flex flex-col gap-4 p-6">
				<Skeleton className="h-14 w-full" />
				<Skeleton className="h-64 w-full" />
			</div>
		);
	}

	if (!image) {
		return (
			<div className="flex flex-1 items-center justify-center p-6">
				<Empty className="max-w-md border">
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<BoxIcon />
						</EmptyMedia>
						<EmptyTitle>Image not found</EmptyTitle>
						<EmptyDescription>
							This image may have been deleted or pruned.
						</EmptyDescription>
					</EmptyHeader>
					<EmptyContent>
						<Button render={<Link to="/images" />} nativeButton={false}>
							Back to Images
						</Button>
					</EmptyContent>
				</Empty>
			</div>
		);
	}

	return <ImageDetailWorkspace image={image} />;
}
