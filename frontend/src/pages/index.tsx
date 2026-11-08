import {Events} from '@wailsio/runtime';
import {useState, useEffect} from 'react';
import {createFileRoute} from '@tanstack/react-router';
import {GreetService} from '#bindings/nimdock/internal';

export const Route = createFileRoute('/')({
	component: Home,
});

function Home() {
	const [name, setName] = useState('');
	const [result, setResult] = useState('');
	const [isLoading, setIsLoading] = useState(false);
	const [serverTime, setServerTime] = useState(
		'Listening for Go events...',
	);

	// Listen to real-time events emitted by the Go backend (main.go)
	useEffect(() => {
		const unsubscribe = Events.On('time', (event: any) => {
			if (event?.data) {
				setServerTime(event.data);
			}
		});

		return () => {
			if (typeof unsubscribe === 'function') {
				unsubscribe();
			}
		};
	}, []);

	// Call Go backend GreetService.Greet
	const handleGreet = async (e: any) => {
		e.preventDefault();
		const targetName = name.trim() || 'developer';
		setIsLoading(true);

		try {
			const res = await GreetService.Greet(targetName);
			setResult(res);
		} catch (error) {
			console.error('Failed to greet:', error);
			setResult('Error calling Go service');
		} finally {
			setIsLoading(false);
		}
	};

	return (
		<div className="flex flex-col items-center justify-center min-h-[calc(100vh-3rem)] px-6 py-12 relative">
			{/* Background ambient lighting */}
			<div className="absolute inset-0 flex items-center justify-center pointer-events-none">
				<div className="w-96 h-96 bg-sky-500/10 rounded-full blur-3xl" />
				<div className="w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl -ml-24 -mt-24" />
			</div>

			<div className="relative z-10 max-w-lg w-full flex flex-col items-center text-center">
				{/* Nimdock Icon Badge */}
				<div className="mb-6 p-4 rounded-2xl bg-linear-to-tr from-sky-500/20 to-indigo-500/20 border border-sky-500/30 shadow-lg shadow-sky-500/10 backdrop-blur-md">
					<svg
						className="w-10 h-10 text-sky-400"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.8"
						strokeLinecap="round"
						strokeLinejoin="round">
						<rect x="2" y="7" width="20" height="14" rx="3" />
						<path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
					</svg>
				</div>

				<h1 className="text-3xl font-extrabold tracking-tight text-white mb-2">
					Nimdock{' '}
					<span className="text-transparent bg-clip-text bg-linear-to-r from-sky-400 via-indigo-300 to-indigo-400">
						Dashboard
					</span>
				</h1>
				<p className="text-sm text-zinc-400 max-w-md mb-8">
					TanStack Router file-based route with live Go backend bindings.
				</p>

				{/* Greeting Card */}
				<div className="w-full bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 shadow-xl backdrop-blur-md text-left">
					<div className="flex items-center justify-between mb-4">
						<h2 className="text-sm font-semibold text-zinc-200">
							Go Service Example
						</h2>
						<span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
							internal.GreetService
						</span>
					</div>

					<form onSubmit={handleGreet} className="flex gap-2 mb-4">
						<input
							type="text"
							value={name}
							onChange={e => setName(e.target.value)}
							placeholder="Enter your name..."
							className="flex-1 px-4 py-2.5 bg-zinc-950/80 border border-zinc-800 rounded-xl text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500/60 transition-all"
						/>
						<button
							type="submit"
							disabled={isLoading}
							className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-sky-500 hover:bg-sky-400 active:bg-sky-600 text-zinc-950 shadow-md shadow-sky-500/25 transition-all cursor-pointer disabled:opacity-50">
							{isLoading ? 'Calling...' : 'Greet'}
						</button>
					</form>

					{/* Result Preview */}
					{result && (
						<div className="mt-3 p-3.5 rounded-xl bg-zinc-950/90 border border-zinc-800 flex items-center justify-between">
							<span className="text-xs text-zinc-500 font-mono">
								Go Response:
							</span>
							<span className="text-sm font-medium text-sky-400 font-mono">
								{result}
							</span>
						</div>
					)}

					{/* Live Server Time from Go Event */}
					<div className="mt-4 pt-3 border-t border-zinc-800/50 flex items-center justify-between text-xs text-zinc-500 font-mono">
						<span>Live Go Event:</span>
						<span className="text-zinc-400">{serverTime}</span>
					</div>
				</div>
			</div>
		</div>
	);
}
