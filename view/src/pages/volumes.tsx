import {createFileRoute} from '@tanstack/react-router';
import {VolumesPage} from '#/feature/volumes';

export const Route = createFileRoute('/volumes')({
	component: VolumesPage,
});
