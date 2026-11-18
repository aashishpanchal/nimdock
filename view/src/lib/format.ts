import {Browser} from '@wailsio/runtime';
import type {PortMapping} from '#bindings/nimdock/src/features/containers';

export function formatBytes(bytes: number): string {
	if (!Number.isFinite(bytes) || bytes <= 0) {
		return '0 B';
	}
	const units = ['B', 'KB', 'MB', 'GB', 'TB'];
	const exp = Math.min(
		Math.floor(Math.log(bytes) / Math.log(1024)),
		units.length - 1,
	);
	const value = bytes / 1024 ** exp;
	return `${value >= 100 || exp === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exp]}`;
}

export function formatUnixTime(unixSeconds: number): string {
	if (!unixSeconds) {
		return '—';
	}
	return formatRelativeDate(new Date(unixSeconds * 1000));
}

export function formatIsoTime(iso: string): string {
	if (!iso) {
		return '—';
	}
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) {
		return iso;
	}
	return formatRelativeDate(date);
}

function formatRelativeDate(date: Date): string {
	const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
	if (diffSeconds < 60) {
		return 'Just now';
	}
	const diffMinutes = Math.floor(diffSeconds / 60);
	if (diffMinutes < 60) {
		return `${diffMinutes}m ago`;
	}
	const diffHours = Math.floor(diffMinutes / 60);
	if (diffHours < 24) {
		return `${diffHours}h ago`;
	}
	const diffDays = Math.floor(diffHours / 24);
	if (diffDays < 30) {
		return `${diffDays}d ago`;
	}
	return date.toLocaleDateString();
}

export function getErrorMessage(
	error: unknown,
	fallback = 'Operation failed',
): string {
	if (error instanceof Error && error.message) {
		return error.message;
	}
	if (typeof error === 'string' && error.length > 0) {
		return error;
	}
	return fallback;
}

export function getPortUrl(port: PortMapping): string | null {
	if (!port.publicPort) {
		return null;
	}
	const host =
		port.ip && port.ip !== '0.0.0.0' && port.ip !== '::'
			? port.ip
			: 'localhost';
	return `http://${host}:${port.publicPort}`;
}

export async function openPortInBrowser(port: PortMapping): Promise<void> {
	const url = getPortUrl(port);
	if (!url) {
		return;
	}
	try {
		await Browser.OpenURL(url);
	} catch {
		window.open(url, '_blank', 'noopener,noreferrer');
	}
}
