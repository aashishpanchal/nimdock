import {createFileRoute} from '@tanstack/react-router';
import {ImageDetailPage} from '#/feature/images';

export const Route = createFileRoute('/images/$id')({
	component: ImageDetailRoute,
});

function ImageDetailRoute() {
	const {id} = Route.useParams();
	return <ImageDetailPage imageId={decodeURIComponent(id)} />;
}
