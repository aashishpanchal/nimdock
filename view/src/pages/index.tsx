import {createFileRoute} from '@tanstack/react-router';
import {OverviewPage} from '#/feature/overview';

export const Route = createFileRoute('/')({
	component: OverviewPage,
});
