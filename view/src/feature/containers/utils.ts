import {Service as TerminalService} from '#bindings/nimdock/src/features/terminal';

let pendingClose: Promise<void> | null = null;

/** Sends graceful interrupt/EOF and closes the backend PTY terminal session. */
export function closeTerminalSession(sessionId: string): Promise<void> {
	const promise = TerminalService.Close(sessionId)
		.catch(() => undefined)
		.finally(() => {
			if (pendingClose === promise) {
				pendingClose = null;
			}
		});
	pendingClose = promise;
	return promise;
}

export async function waitForPendingTerminalClose(): Promise<void> {
	if (pendingClose) {
		await pendingClose;
	}
}
