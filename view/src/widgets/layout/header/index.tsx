import {MoonIcon, RefreshCwIcon, SunIcon} from 'lucide-react';
import {cn} from '#/lib/utils.ts';
import {useDaemonStore} from '#/stores/daemon.store.ts';
import {Button} from '#/widgets/ui/button.tsx';
import {Separator} from '#/widgets/ui/separator.tsx';
import {SidebarTrigger, useSidebar} from '#/widgets/ui/sidebar.tsx';
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from '#/widgets/ui/tooltip.tsx';
import {AppBreadcrumb} from './breadcrumb';
import {HostPill} from './host-pill';

/** AppHeader renders the fixed sidebar toggle, draggable titlebar, breadcrumb, and daemon controls. */
export function AppHeader() {
	const loading = useDaemonStore(state => state.loading);
	const theme = useDaemonStore(state => state.theme);
	const refresh = useDaemonStore(state => state.refresh);
	const setTheme = useDaemonStore(state => state.setTheme);
	const {state: sidebarState, isMobile} = useSidebar();

	const isSidebarCollapsed = sidebarState === 'collapsed' || isMobile;

	return (
		<>
			{/* Fixed sidebar toggle pinned beside macOS traffic lights across open/closed states */}
			<div className="wails-no-drag fixed top-0 left-24.5 z-20 flex h-13 items-center">
				<SidebarTrigger className="size-7 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground" />
			</div>

			<header
				className={cn(
					'wails-drag flex h-13 shrink-0 items-center justify-between gap-3 border-b border-border/60 bg-background/95 pr-3 backdrop-blur-sm transition-[padding] duration-200 ease-linear',
					isSidebarCollapsed ? 'pl-34.5' : 'pl-4',
				)}>
				<div className="flex min-w-0 items-center gap-2">
					<AppBreadcrumb />
				</div>

				<div className="flex shrink-0 items-center gap-1.5">
					<HostPill />

					<Separator orientation="vertical" className="mx-0.5 h-3.5" />

					<Tooltip>
						<TooltipTrigger
							render={
								<Button
									variant="ghost"
									size="icon-xs"
									onClick={() => void refresh()}
									disabled={loading}
									className="size-7 text-muted-foreground hover:text-foreground"
								/>
							}>
							<RefreshCwIcon
								className={cn('size-3.5', loading && 'animate-spin')}
							/>
							<span className="sr-only">Refresh daemon status</span>
						</TooltipTrigger>
						<TooltipContent>Refresh daemon status</TooltipContent>
					</Tooltip>

					<Tooltip>
						<TooltipTrigger
							render={
								<Button
									variant="ghost"
									size="icon-xs"
									onClick={() =>
										setTheme(theme === 'dark' ? 'light' : 'dark')
									}
									className="size-7 text-muted-foreground hover:text-foreground"
								/>
							}>
							{theme === 'dark' ? (
								<SunIcon className="size-3.5" />
							) : (
								<MoonIcon className="size-3.5" />
							)}
							<span className="sr-only">Toggle theme</span>
						</TooltipTrigger>
						<TooltipContent>Toggle theme</TooltipContent>
					</Tooltip>
				</div>
			</header>
		</>
	);
}
