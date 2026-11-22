import {createFileRoute} from '@tanstack/react-router';
import {ContainersPage} from '#/feature/containers';

export const Route = createFileRoute('/containers')({
	component: ContainersPage,
});
