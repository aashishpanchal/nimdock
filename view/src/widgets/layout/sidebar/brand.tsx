import {ContainerIcon} from 'lucide-react';
import {useDaemonStore} from '#/stores/daemon.store.ts';

/** SidebarBrand renders the Nimdock identity and active Docker engine version. */
export function SidebarBrand() {
	const overview = useDaemonStore(state => state.overview);

	return (
		<div className="flex items-center justify-between gap-2">
			<div className="flex min-w-0 items-center gap-2.5">
				<div className="flex size-6 shrink-0 items-center justify-center rounded-md border border-primary/25 bg-primary/10 text-primary">
					<ContainerIcon className="size-3.5" />
				</div>
				<span className="truncate text-sm font-bold tracking-tight">
					Nimdock
				</span>
			</div>
			{overview?.serverVersion && (
				<span className="shrink-0 font-mono text-[10px] text-muted-foreground/80">
					v{overview.serverVersion}
				</span>
			)}
		</div>
	);
}
