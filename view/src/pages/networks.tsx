import {createFileRoute} from '@tanstack/react-router';
import {NetworksPage} from '#/feature/networks';

export const Route = createFileRoute('/networks')({
	component: NetworksPage,
});
