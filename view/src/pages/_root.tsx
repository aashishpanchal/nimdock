import {createRootRoute, Outlet} from '@tanstack/react-router';
import {useDaemonStore} from '#/stores/daemon.store.ts';
import AppLayout from '#/widgets/layout/app.layout.tsx';
import {Toaster} from '#/widgets/ui/sonner.tsx';
import {TooltipProvider} from '#/widgets/ui/tooltip.tsx';
import '#/styles/index.css';

// TanStack Router root configuration
export const Route = createRootRoute({
	component: RootComponent,
});

function RootComponent() {
	const theme = useDaemonStore(state => state.theme);

	return (
		<TooltipProvider>
			<AppLayout>
				<Outlet />
			</AppLayout>
			<Toaster theme={theme} richColors />
		</TooltipProvider>
	);
}
