import {create} from 'zustand';
import {toast} from 'sonner';
import type {ConnectionStatus} from '#bindings/nimdock/src/docker';
import {
	Service as SystemService,
	type Overview,
} from '#bindings/nimdock/src/features/system';
import {getErrorMessage} from '#/lib/format.ts';

export type ThemeMode = 'dark' | 'light' | 'system';

const THEME_STORAGE_KEY = 'nimdock-theme';

function applyTheme(theme: ThemeMode) {
	if (typeof document === 'undefined') {
		return;
	}
	const prefersDark = window.matchMedia(
		'(prefers-color-scheme: dark)',
	).matches;
	const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
	document.documentElement.classList.toggle('dark', isDark);
}

function loadInitialTheme(): ThemeMode {
	if (typeof window === 'undefined') {
		return 'dark';
	}
	const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
	const theme: ThemeMode =
		saved === 'light' || saved === 'dark' || saved === 'system'
			? saved
			: 'dark';
	applyTheme(theme);
	return theme;
}

interface DaemonStore {
	status: ConnectionStatus | null;
	overview: Overview | null;
	loading: boolean;
	reconnecting: boolean;
	savingProfile: boolean;
	theme: ThemeMode;
	initialize: () => Promise<void>;
	refresh: () => Promise<void>;
	reconnect: (host: string) => Promise<ConnectionStatus>;
	saveProfile: (name: string, host: string) => Promise<boolean>;
	deleteProfile: (id: string) => Promise<void>;
	applyStatusEvent: (next: ConnectionStatus) => Promise<boolean>;
	setTheme: (theme: ThemeMode) => void;
}

/** Global Zustand store managing Docker daemon connection status, saved host profiles, overview stats, and UI theme. */
export const useDaemonStore = create<DaemonStore>((set, get) => ({
	status: null,
	overview: null,
	loading: true,
	reconnecting: false,
	savingProfile: false,
	theme: loadInitialTheme(),

	initialize: async () => {
		await get().refresh();
	},

	refresh: async () => {
		set({loading: true});
		try {
			const status = await SystemService.Status();
			if (status.connected) {
				try {
					const overview = await SystemService.Overview();
					set({status, overview, loading: false});
					return;
				} catch (err) {
					set({
						status: {...status, error: getErrorMessage(err)},
						overview: null,
						loading: false,
					});
					return;
				}
			}
			set({status, overview: null, loading: false});
		} catch (err) {
			set({
				status: {
					connected: false,
					host: '',
					targetHost: get().status?.targetHost ?? '',
					error: getErrorMessage(err, 'Failed to query daemon status'),
					candidates: get().status?.candidates ?? [],
					profiles: get().status?.profiles ?? [],
				},
				overview: null,
				loading: false,
			});
		}
	},

	reconnect: async (host: string) => {
		set({reconnecting: true});
		try {
			const status = await SystemService.Reconnect(host);
			let overview: Overview | null = null;
			if (status.connected) {
				try {
					overview = await SystemService.Overview();
				} catch {
					overview = null;
				}
			}
			set({status, overview, reconnecting: false});
			return status;
		} catch (err) {
			const fallback: ConnectionStatus = {
				connected: false,
				host,
				targetHost: host,
				error: getErrorMessage(err, 'Reconnect failed'),
				candidates: get().status?.candidates ?? [],
				profiles: get().status?.profiles ?? [],
			};
			set({status: fallback, overview: null, reconnecting: false});
			return fallback;
		}
	},

	saveProfile: async (name: string, host: string) => {
		set({savingProfile: true});
		try {
			const status = await SystemService.SaveHostProfile(name, host);
			set({status, savingProfile: false});
			toast.success(`Saved host profile "${name.trim()}"`);
			return true;
		} catch (err) {
			toast.error(getErrorMessage(err, 'Failed to save host profile'));
			set({savingProfile: false});
			return false;
		}
	},

	deleteProfile: async (id: string) => {
		try {
			const status = await SystemService.DeleteHostProfile(id);
			set({status});
			toast.success('Removed host profile');
		} catch (err) {
			toast.error(getErrorMessage(err, 'Failed to remove host profile'));
		}
	},

	applyStatusEvent: async (next: ConnectionStatus) => {
		const prev = get().status;
		const becameConnected =
			next.connected && (!prev?.connected || prev.host !== next.host);
		if (!next.connected) {
			set({status: next, overview: null});
			return false;
		}
		if (becameConnected) {
			try {
				const overview = await SystemService.Overview();
				set({status: next, overview});
			} catch {
				set({status: next});
			}
			return true;
		}
		set({status: next});
		return false;
	},

	setTheme: (theme: ThemeMode) => {
		if (typeof window !== 'undefined') {
			window.localStorage.setItem(THEME_STORAGE_KEY, theme);
		}
		applyTheme(theme);
		set({theme});
	},
}));
