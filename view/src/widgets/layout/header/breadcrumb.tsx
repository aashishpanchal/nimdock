import {Link, useRouterState} from '@tanstack/react-router';
import {ChevronRightIcon} from 'lucide-react';
import {NAV_ITEMS} from '#/consts/nav.ts';
import {useContainersStore} from '#/stores/containers.store.ts';
import {useImagesStore} from '#/stores/images.store.ts';

/** AppBreadcrumb displays the active route title or detail breadcrumb. */
export function AppBreadcrumb() {
	const pathname = useRouterState({select: s => s.location.pathname});
	const containers = useContainersStore(state => state.containers);
	const images = useImagesStore(state => state.images);

	const activeNav = NAV_ITEMS.find(item =>
		item.to === '/' ? pathname === '/' : pathname.startsWith(item.to),
	);

	const containerIdMatch = pathname.startsWith('/containers/')
		? pathname.slice('/containers/'.length)
		: null;
	const imageIdMatch = pathname.startsWith('/images/')
		? decodeURIComponent(pathname.slice('/images/'.length))
		: null;

	if (containerIdMatch) {
		const matched = containers.find(
			c => c.id === containerIdMatch || c.id.startsWith(containerIdMatch),
		);
		const label = matched?.name || containerIdMatch.slice(0, 12);

		return (
			<nav
				aria-label="Breadcrumb"
				className="flex min-w-0 items-center gap-1.5 text-xs">
				<Link
					to="/containers"
					className="font-medium text-muted-foreground transition-colors hover:text-foreground">
					Containers
				</Link>
				<ChevronRightIcon className="size-3.5 shrink-0 text-muted-foreground/50" />
				<span
					title={label}
					className="max-w-65 truncate font-semibold text-foreground">
					{label}
				</span>
			</nav>
		);
	}

	if (imageIdMatch) {
		const matched = images.find(
			i =>
				i.id === imageIdMatch ||
				i.shortId === imageIdMatch ||
				i.id.startsWith(imageIdMatch),
		);
		const label =
			matched?.repoTags?.[0] ||
			imageIdMatch.replace(/^sha256:/, '').slice(0, 12);

		return (
			<nav
				aria-label="Breadcrumb"
				className="flex min-w-0 items-center gap-1.5 text-xs">
				<Link
					to="/images"
					className="font-medium text-muted-foreground transition-colors hover:text-foreground">
					Images
				</Link>
				<ChevronRightIcon className="size-3.5 shrink-0 text-muted-foreground/50" />
				<span
					title={label}
					className="max-w-65 truncate font-semibold text-foreground">
					{label}
				</span>
			</nav>
		);
	}

	return (
		<span className="truncate text-xs font-semibold text-foreground/90">
			{activeNav?.title ?? 'Nimdock'}
		</span>
	);
}
