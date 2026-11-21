import {AlertCircleIcon, RefreshCwIcon, ServerOffIcon} from 'lucide-react';
import {SocketDialog} from '#/feature/daemon/ui/socket-dialog.tsx';
import {useDaemonStore} from '#/stores/daemon.store.ts';
import {Alert, AlertDescription, AlertTitle} from '#/widgets/ui/alert.tsx';
import {Button} from '#/widgets/ui/button.tsx';
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from '#/widgets/ui/empty.tsx';
import {Spinner} from '#/widgets/ui/spinner.tsx';

/** DaemonDisconnectedState renders connection status, target host info, and quick recovery actions. */
export function DaemonDisconnectedState() {
	const status = useDaemonStore(state => state.status);
	const loading = useDaemonStore(state => state.loading);
	const reconnecting = useDaemonStore(state => state.reconnecting);
	const refresh = useDaemonStore(state => state.refresh);
	const reconnect = useDaemonStore(state => state.reconnect);

	const busy = loading || reconnecting;

	return (
		<div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
			<Empty className="max-w-lg border">
				<EmptyHeader>
					<EmptyMedia variant="icon">
						<ServerOffIcon />
					</EmptyMedia>
					<EmptyTitle>Docker Daemon Not Reachable</EmptyTitle>
					<EmptyDescription>
						{status?.targetHost
							? `Waiting for ${status.targetHost}. Retry, switch hosts, or fall back to local auto-discovery.`
							: 'Start OrbStack, Colima, Rancher Desktop, or Docker Desktop, then retry or pick a custom socket.'}
					</EmptyDescription>
				</EmptyHeader>
				<EmptyContent className="flex flex-col gap-3">
					{status?.error && (
						<Alert variant="destructive">
							<AlertCircleIcon />
							<AlertTitle>Connection error</AlertTitle>
							<AlertDescription className="font-mono text-xs break-all">
								{status.error}
							</AlertDescription>
						</Alert>
					)}
					<div className="flex flex-wrap items-center justify-center gap-2">
						<Button onClick={() => void refresh()} disabled={busy}>
							{busy ? (
								<Spinner data-icon="inline-start" />
							) : (
								<RefreshCwIcon data-icon="inline-start" />
							)}
							Retry Connection
						</Button>
						{status?.targetHost && (
							<Button
								variant="outline"
								onClick={() => void reconnect('')}
								disabled={busy}>
								Auto-discover Local
							</Button>
						)}
						<SocketDialog />
					</div>
				</EmptyContent>
			</Empty>
		</div>
	);
}
