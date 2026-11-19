import {ChevronsUpDownIcon} from 'lucide-react';
import type {ConnectionStatus} from '#bindings/nimdock/src/docker';
import {SocketDialog} from '#/feature/daemon/ui/socket-dialog.tsx';
import {cn} from '#/lib/utils.ts';
import {useDaemonStore} from '#/stores/daemon.store.ts';
import {Button} from '#/widgets/ui/button.tsx';

function formatHostUri(host?: string): string {
	if (!host) {
		return 'Disconnected';
	}
	if (host.startsWith('tcp://')) {
		return host.slice('tcp://'.length);
	}
	if (host.startsWith('unix://')) {
		const socketPath = host.slice('unix://'.length);
		if (socketPath === '/var/run/docker.sock') {
			return 'local · docker.sock';
		}
		const parts = socketPath.split('/').filter(Boolean);
		return parts.length > 0
			? `local · ${parts[parts.length - 1]}`
			: socketPath;
	}
	return host;
}

function resolveHostLabel(status: ConnectionStatus | null): string {
	if (!status) {
		return 'Connecting...';
	}
	const uri = status.host || status.targetHost;
	if (!uri) {
		return 'Disconnected';
	}
	const matched = status.profiles?.find(p => p.host === uri);
	const display = matched?.name || formatHostUri(uri);
	return status.connected ? display : `Offline · ${display}`;
}

/** HostPill displays the active Docker daemon profile or socket and opens the host switcher. */
export function HostPill() {
	const status = useDaemonStore(state => state.status);
	const hostDisplay = resolveHostLabel(status);
	const fullUri =
		status?.host || status?.targetHost || 'Switch Docker socket';

	return (
		<SocketDialog
			trigger={
				<Button
					variant="outline"
					size="xs"
					title={fullUri}
					className="h-7 max-w-55 gap-1.5 rounded-full border-border/70 bg-muted/40 px-2.5 font-mono text-[11px] font-normal text-foreground/90 shadow-none hover:bg-muted/80">
					<span
						className={cn(
							'size-1.5 shrink-0 rounded-full',
							status?.connected
								? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.7)]'
								: 'bg-destructive',
						)}
					/>
					<span className="truncate">{hostDisplay}</span>
					<ChevronsUpDownIcon className="size-3 shrink-0 text-muted-foreground/70" />
				</Button>
			}
		/>
	);
}
