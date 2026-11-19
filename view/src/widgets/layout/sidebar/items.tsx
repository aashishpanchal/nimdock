import {Link, useRouterState} from '@tanstack/react-router';
import {NAV_ITEMS} from '#/consts/nav.ts';
import {useDaemonStore} from '#/stores/daemon.store.ts';
import {
	SidebarMenu,
	SidebarMenuBadge,
	SidebarMenuButton,
	SidebarMenuItem,
} from '#/widgets/ui/sidebar.tsx';

/** SidebarNavItems renders primary routes with live daemon resource counts. */
export function SidebarNavItems() {
	const pathname = useRouterState({select: s => s.location.pathname});
	const overview = useDaemonStore(state => state.overview);

	function getBadgeCount(to: string): number | undefined {
		if (!overview) {
			return undefined;
		}
		if (to === '/containers') {
			return overview.containers;
		}
		if (to === '/images') {
			return overview.images;
		}
		return undefined;
	}

	return (
		<SidebarMenu>
			{NAV_ITEMS.map(item => {
				const Icon = item.icon;
				const count = getBadgeCount(item.to);
				const isActive =
					item.to === '/'
						? pathname === '/'
						: pathname.startsWith(item.to);
				return (
					<SidebarMenuItem key={item.to}>
						<SidebarMenuButton
							isActive={isActive}
							tooltip={item.title}
							render={<Link to={item.to} />}>
							<Icon />
							<span>{item.title}</span>
						</SidebarMenuButton>
						{count !== undefined && (
							<SidebarMenuBadge className="font-mono tabular-nums">
								{count}
							</SidebarMenuBadge>
						)}
					</SidebarMenuItem>
				);
			})}
		</SidebarMenu>
	);
}
