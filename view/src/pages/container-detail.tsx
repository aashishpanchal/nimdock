import {createFileRoute} from '@tanstack/react-router';
import {
	ContainerDetailPage,
	type ContainerDetailTab,
} from '#/feature/containers';

const VALID_TABS = new Set<ContainerDetailTab>([
	'info',
	'stats',
	'logs',
	'processes',
	'terminal',
	'files',
	'env',
	'raw',
]);

export const Route = createFileRoute('/containers/$id')({
	validateSearch: (
		search: Record<string, unknown>,
	): {tab: ContainerDetailTab} => {
		const raw = typeof search.tab === 'string' ? search.tab : 'info';
		const tab = VALID_TABS.has(raw as ContainerDetailTab)
			? (raw as ContainerDetailTab)
			: 'info';
		return {tab};
	},
	component: ContainerDetailRoute,
});

function ContainerDetailRoute() {
	const {id} = Route.useParams();
	const {tab} = Route.useSearch();
	return <ContainerDetailPage containerId={id} tab={tab} />;
}
