import {createFileRoute} from '@tanstack/react-router';
import {ImagesPage} from '#/feature/images';

export const Route = createFileRoute('/images')({
	component: ImagesPage,
});
