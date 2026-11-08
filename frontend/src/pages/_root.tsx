import {createRootRoute, Outlet} from '@tanstack/react-router';
import '#/styles/index.css';

export const Route = createRootRoute({
	component: RootComponent,
});

function RootComponent() {
	return (
		<div className="flex h-screen w-full flex-col bg-zinc-950 text-zinc-100 select-none overflow-hidden font-sans">
			{/* Draggable Titlebar for macOS */}
			<header className="window-drag h-12 w-full border-b border-zinc-800/70 bg-zinc-900/30 px-6 flex items-center justify-between backdrop-blur-md">
				<div className="window-no-drag flex items-center gap-2.5">
					<span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)] animate-pulse" />
					<span className="text-xs font-bold tracking-wider uppercase text-zinc-200">
						Nimdock
					</span>
					<span className="text-zinc-700">/</span>
					<span className="text-xs text-zinc-400">Desktop</span>
				</div>

				<div className="window-no-drag flex items-center gap-3 text-xs text-zinc-500">
					<span>React 19</span>
					<span>•</span>
					<span>TanStack Router</span>
					<span>•</span>
					<span>Tailwind v4</span>
				</div>
			</header>

			<main className="flex-1 overflow-y-auto">
				<Outlet />
			</main>
		</div>
	);
}
