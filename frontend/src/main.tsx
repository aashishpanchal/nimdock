import ReactDOM from 'react-dom/client';
import {routeTree} from './routeTree.gen';
import {RouterProvider, createRouter} from '@tanstack/react-router';

const router = createRouter({
	routeTree,
	defaultPreload: false,
	scrollRestoration: true,
});

declare module '@tanstack/react-router' {
	interface Register {
		router: typeof router;
	}
}

// Restore saved theme before React renders
const theme = localStorage.getItem('theme') ?? 'light';
document.documentElement.classList.toggle('dark', theme === 'dark');

const rootElement = document.getElementById('app')!;
if (!rootElement.innerHTML) {
	const root = ReactDOM.createRoot(rootElement);
	root.render(<RouterProvider router={router} />);
}
