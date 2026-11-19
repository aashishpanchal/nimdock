import {cn} from '#/lib/utils.ts';
import {useDaemonStore} from '#/stores/daemon.store.ts';
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupContent,
	SidebarHeader,
} from '#/widgets/ui/sidebar.tsx';
import {SidebarBrand} from './brand';
import {SidebarNavItems} from './items';

/** AppSidebar renders the collapsible offcanvas navigation sidebar with traffic-light clearance. */
export function AppSidebar() {
	const status = useDaemonStore(state => state.status);
	const overview = useDaemonStore(state => state.overview);

	return (
		<Sidebar collapsible="offcanvas">
			{/* Top inset reserved for macOS traffic lights and fixed sidebar trigger */}
			<div className="wails-drag h-13 shrink-0" />

			<SidebarHeader className="px-3.5 pt-0 pb-2">
				<SidebarBrand />
			</SidebarHeader>

			<SidebarContent className="px-1.5">
				<SidebarGroup>
					<SidebarGroupContent>
						<SidebarNavItems />
					</SidebarGroupContent>
				</SidebarGroup>
			</SidebarContent>

			{/* Footer */}
			<SidebarFooter className="border-t border-sidebar-border/60 px-3.5 py-2.5">
				<div className="flex items-center justify-between gap-2">
					<div className="flex min-w-0 items-center gap-2">
						<span
							className={cn(
								'size-1.5 shrink-0 rounded-full',
								status?.connected
									? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.6)]'
									: 'bg-destructive',
							)}
						/>
						<span className="truncate font-mono text-[11px] text-muted-foreground">
							{status?.connected
								? overview?.operatingSystem || 'Docker ready'
								: 'Engine offline'}
						</span>
					</div>

					{overview?.architecture && (
						<span className="shrink-0 font-mono text-[10px] text-muted-foreground/70">
							{overview.architecture}
						</span>
					)}
				</div>
			</SidebarFooter>
		</Sidebar>
	);
}
