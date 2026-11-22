import {useEffect, useRef, useState} from 'react';
import {Events} from '@wailsio/runtime';
import {FitAddon} from '@xterm/addon-fit';
import {Terminal} from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import {
	EraserIcon,
	PlugIcon,
	PowerOffIcon,
	RotateCwIcon,
	TerminalIcon,
} from 'lucide-react';
import {Service as TerminalService} from '#bindings/nimdock/src/features/terminal';
import {closeTerminalSession} from '#/feature/containers/utils.ts';
import {getErrorMessage} from '#/lib/format.ts';
import {useDaemonStore} from '#/stores/daemon.store.ts';
import {Badge} from '#/widgets/ui/badge.tsx';
import {Button} from '#/widgets/ui/button.tsx';
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from '#/widgets/ui/empty.tsx';
import {Tabs, TabsList, TabsTrigger} from '#/widgets/ui/tabs.tsx';

const SHELLS = ['/bin/sh', '/bin/bash', '/bin/ash', '/bin/zsh'] as const;

function decodeBase64Bytes(base64: string): Uint8Array {
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes;
}

/** ContainerTerminalPanel mounts an interactive xterm.js PTY exec session inside a container. */
export function ContainerTerminalPanel({
	containerId,
	isRunning,
}: {
	containerId: string;
	isRunning: boolean;
}) {
	if (!isRunning) {
		return (
			<Empty className="border">
				<EmptyHeader>
					<EmptyMedia variant="icon">
						<TerminalIcon />
					</EmptyMedia>
					<EmptyTitle>Container is stopped</EmptyTitle>
					<EmptyDescription>
						Start this container to open an interactive shell session.
					</EmptyDescription>
				</EmptyHeader>
			</Empty>
		);
	}

	return (
		<ContainerTerminalLive key={containerId} containerId={containerId} />
	);
}

function ContainerTerminalLive({containerId}: {containerId: string}) {
	const theme = useDaemonStore(state => state.theme);
	const isDark =
		theme === 'dark' ||
		(theme === 'system' &&
			typeof window !== 'undefined' &&
			window.matchMedia('(prefers-color-scheme: dark)').matches);

	const [shell, setShell] = useState<string>('/bin/sh');
	const [sessionNonce, setSessionNonce] = useState(0);
	const [connState, setConnState] = useState<
		'connecting' | 'connected' | 'disconnected'
	>('connecting');
	const [errorMsg, setErrorMsg] = useState('');

	const hostRef = useRef<HTMLDivElement | null>(null);
	const termRef = useRef<Terminal | null>(null);
	const sessionIdRef = useRef<string | null>(null);

	useEffect(() => {
		const hostEl = hostRef.current;
		if (!hostEl) {
			return;
		}

		let disposed = false;
		let unbindData: (() => void) | null = null;
		let unbindExit: (() => void) | null = null;
		let currentSessionId: string | null = null;

		const term = new Terminal({
			cursorBlink: true,
			fontSize: 13,
			fontFamily:
				"'JetBrains Mono Variable', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
			scrollback: 5000,
			theme: isDark
				? {
						background: '#0f0f10',
						foreground: '#fafafa',
						cursor: '#a3e635',
						selectionBackground: '#27272a',
					}
				: {
						background: '#ffffff',
						foreground: '#18181b',
						cursor: '#4d7c0f',
						selectionBackground: '#e4e4e7',
					},
		});
		const fitAddon = new FitAddon();
		term.loadAddon(fitAddon);
		term.open(hostEl);
		fitAddon.fit();
		termRef.current = term;

		const dataSub = term.onData(input => {
			if (currentSessionId) {
				void TerminalService.Write(currentSessionId, input);
			}
		});

		const resizeObserver = new ResizeObserver(() => {
			if (disposed) {
				return;
			}
			fitAddon.fit();
			if (currentSessionId) {
				void TerminalService.Resize(
					currentSessionId,
					term.cols,
					term.rows,
				);
			}
		});
		resizeObserver.observe(hostEl);

		TerminalService.Open(
			containerId,
			shell,
			term.cols || 80,
			term.rows || 24,
		)
			.then(sessionId => {
				if (disposed) {
					void closeTerminalSession(sessionId);
					return;
				}
				currentSessionId = sessionId;
				sessionIdRef.current = sessionId;
				setConnState('connected');
				setErrorMsg('');
				term.focus();

				unbindData = Events.On(`terminal:data:${sessionId}`, ev => {
					if (typeof ev.data === 'string' && ev.data.length > 0) {
						term.write(decodeBase64Bytes(ev.data));
					}
				});

				unbindExit = Events.On(`terminal:exit:${sessionId}`, () => {
					currentSessionId = null;
					sessionIdRef.current = null;
					setConnState('disconnected');
					term.writeln('\r\n\x1b[90m[terminal session ended]\x1b[0m');
				});
			})
			.catch(err => {
				if (!disposed) {
					const msg = getErrorMessage(err, 'Failed to attach shell');
					setConnState('disconnected');
					setErrorMsg(msg);
					term.writeln(`\x1b[31mError: ${msg}\x1b[0m`);
				}
			});

		return () => {
			disposed = true;
			resizeObserver.disconnect();
			dataSub.dispose();
			unbindData?.();
			unbindExit?.();
			if (currentSessionId) {
				void closeTerminalSession(currentSessionId);
			}
			sessionIdRef.current = null;
			termRef.current = null;
			term.dispose();
		};
	}, [containerId, shell, sessionNonce, isDark]);

	function handleDisconnect() {
		const id = sessionIdRef.current;
		if (id) {
			void closeTerminalSession(id);
			sessionIdRef.current = null;
			setConnState('disconnected');
		}
	}

	function handleReconnect() {
		setConnState('connecting');
		setErrorMsg('');
		setSessionNonce(n => n + 1);
	}

	return (
		<div className="flex min-h-0 flex-1 flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex flex-wrap items-center gap-2">
					<Tabs
						value={shell}
						onValueChange={next => {
							setShell(next);
							setConnState('connecting');
							setErrorMsg('');
						}}>
						<TabsList>
							{SHELLS.map(item => (
								<TabsTrigger
									key={item}
									value={item}
									className="font-mono text-xs">
									{item}
								</TabsTrigger>
							))}
						</TabsList>
					</Tabs>

					<Badge
						variant={
							connState === 'connected'
								? 'default'
								: connState === 'connecting'
									? 'outline'
									: 'destructive'
						}>
						{connState === 'connected'
							? 'Connected'
							: connState === 'connecting'
								? 'Connecting...'
								: 'Disconnected'}
					</Badge>

					{errorMsg && (
						<span className="text-xs text-destructive">{errorMsg}</span>
					)}
				</div>

				<div className="flex items-center gap-2">
					<Button
						variant="outline"
						size="sm"
						onClick={() => termRef.current?.clear()}>
						<EraserIcon data-icon="inline-start" />
						Clear
					</Button>

					{connState === 'connected' ? (
						<Button variant="outline" size="sm" onClick={handleDisconnect}>
							<PowerOffIcon data-icon="inline-start" />
							Disconnect
						</Button>
					) : (
						<Button size="sm" onClick={handleReconnect}>
							{connState === 'connecting' ? (
								<RotateCwIcon
									data-icon="inline-start"
									className="animate-spin"
								/>
							) : (
								<PlugIcon data-icon="inline-start" />
							)}
							Connect
						</Button>
					)}
				</div>
			</div>

			<div
				ref={hostRef}
				className="min-h-0 flex-1 overflow-hidden rounded-xl border p-2"
				style={{backgroundColor: isDark ? '#0f0f10' : '#ffffff'}}
			/>
		</div>
	);
}
