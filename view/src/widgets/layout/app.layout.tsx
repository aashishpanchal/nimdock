import {Events} from '@wailsio/runtime';
import type {ConnectionStatus} from '#bindings/nimdock/src/docker';
import {useMountEffect} from '#/hooks/use-effect.ts';
import {useContainersStore} from '#/stores/containers.store.ts';
import {useDaemonStore} from '#/stores/daemon.store.ts';
import {useImagesStore} from '#/stores/images.store.ts';
import {useNetworksStore} from '#/stores/networks.store.ts';
import {useVolumesStore} from '#/stores/volumes.store.ts';
import {SidebarInset, SidebarProvider} from '#/widgets/ui/sidebar.tsx';
import {AppHeader} from './header';
import {AppSidebar} from './sidebar';

/** AppLayout wraps the application shell with daemon event sync, auto-reconnect, sidebar, and header. */
export default function AppLayout({children}: React.PropsWithChildren) {
	useMountEffect(() => {
		void useDaemonStore.getState().initialize();

		// Debounce Docker daemon events into targeted store refreshes.
		let timer: number | undefined;
		const unbindEvents = Events.On('docker:event', event => {
			const payload = event.data as {type?: string} | undefined;
			window.clearTimeout(timer);
			timer = window.setTimeout(() => {
				void useDaemonStore.getState().refresh();
				switch (payload?.type) {
					case 'container':
						void useContainersStore.getState().fetchContainers();
						break;
					case 'image':
						void useImagesStore.getState().fetchImages();
						break;
					case 'volume':
						void useVolumesStore.getState().fetchVolumes();
						break;
					case 'network':
						void useNetworksStore.getState().fetchNetworks();
						break;
					default:
						void useContainersStore.getState().fetchContainers();
						break;
				}
			}, 300);
		});

		// Sync connection recovery / drops pushed by backend auto-reconnect watcher.
		const unbindStatus = Events.On('docker:status', event => {
			const next = event.data as ConnectionStatus | undefined;
			if (!next) {
				return;
			}
			void useDaemonStore
				.getState()
				.applyStatusEvent(next)
				.then(reconnected => {
					if (reconnected) {
						void useContainersStore.getState().fetchContainers();
						void useImagesStore.getState().fetchImages();
						void useVolumesStore.getState().fetchVolumes();
						void useNetworksStore.getState().fetchNetworks();
					}
				});
		});

		// Auto-retry connection when window regains focus or network comes back online.
		const handleWakeCheck = () => {
			const state = useDaemonStore.getState();
			if (
				!state.status?.connected &&
				!state.reconnecting &&
				!state.loading
			) {
				void state.refresh();
			}
		};
		window.addEventListener('online', handleWakeCheck);
		window.addEventListener('focus', handleWakeCheck);

		return () => {
			window.clearTimeout(timer);
			unbindEvents();
			unbindStatus();
			window.removeEventListener('online', handleWakeCheck);
			window.removeEventListener('focus', handleWakeCheck);
		};
	});

	return (
		<SidebarProvider
			style={{'--sidebar-width': '15rem'} as React.CSSProperties}>
			<AppSidebar />
			<SidebarInset className="flex h-screen flex-col overflow-hidden">
				<AppHeader />
				<main className="flex min-h-0 flex-1 flex-col overflow-hidden">
					{children}
				</main>
			</SidebarInset>
		</SidebarProvider>
	);
}
