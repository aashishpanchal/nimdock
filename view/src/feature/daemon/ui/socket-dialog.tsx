import {useEffect, useState} from 'react';
import {useForm} from '@tanstack/react-form';
import {toast} from 'sonner';
import {BookmarkPlusIcon, PlugZapIcon, Trash2Icon} from 'lucide-react';
import type {HostProfile} from '#bindings/nimdock/src/docker';
import {useDaemonStore} from '#/stores/daemon.store.ts';
import {FormTextField, handleSubmit} from '#/widgets/form';
import {Badge} from '#/widgets/ui/badge.tsx';
import {Button} from '#/widgets/ui/button.tsx';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from '#/widgets/ui/dialog.tsx';
import {Spinner} from '#/widgets/ui/spinner.tsx';
import {socketFormDto} from '../dto/socket.dto.ts';

const EMPTY_LIST: string[] = [];
const EMPTY_PROFILES: HostProfile[] = [];

function deriveProfileName(host: string): string {
	if (host.startsWith('tcp://')) {
		return host.slice('tcp://'.length);
	}
	if (host.startsWith('ssh://')) {
		return host.slice('ssh://'.length);
	}
	if (host.startsWith('unix://')) {
		const path = host.slice('unix://'.length);
		if (path.includes('.orbstack')) return 'OrbStack';
		if (path.includes('.colima')) return 'Colima';
		if (path.includes('.rd')) return 'Rancher';
		return 'Local Docker';
	}
	return host;
}

interface SocketDialogProps {
	trigger?: React.ReactElement;
}

/** SocketDialog manages saved Docker host profiles, detected local sockets, and custom connections. */
export function SocketDialog({trigger}: SocketDialogProps) {
	const status = useDaemonStore(state => state.status);
	const reconnecting = useDaemonStore(state => state.reconnecting);
	const savingProfile = useDaemonStore(state => state.savingProfile);
	const reconnect = useDaemonStore(state => state.reconnect);
	const saveProfile = useDaemonStore(state => state.saveProfile);
	const deleteProfile = useDaemonStore(state => state.deleteProfile);

	const [open, setOpen] = useState(false);
	const candidates = status?.candidates ?? EMPTY_LIST;
	const profiles = status?.profiles ?? EMPTY_PROFILES;
	const currentUri =
		status?.host ||
		status?.targetHost ||
		candidates[0] ||
		'unix:///var/run/docker.sock';

	async function connectHost(targetHost: string) {
		const res = await reconnect(targetHost);
		if (res.connected) {
			toast.success(`Connected to ${res.host}`);
			setOpen(false);
		} else {
			toast.error(res.error || 'Could not reach Docker socket');
		}
	}

	// TanStack Form instance with Valibot URI validation
	const form = useForm({
		defaultValues: {
			profileName: '',
			host: currentUri,
		},
		validators: {
			onChange: socketFormDto,
		},
		onSubmit: async ({value}) => {
			const uri = value.host.trim();
			const name = value.profileName.trim();
			if (name) {
				await saveProfile(name, uri);
			}
			await connectHost(uri);
		},
	});

	// Sync active daemon host whenever the dialog opens
	useEffect(() => {
		if (open) {
			const matched = profiles.find(p => p.host === currentUri);
			form.reset({
				profileName: matched?.name ?? '',
				host: currentUri,
			});
		}
	}, [open, currentUri, profiles, form]);

	async function handleSaveOnly() {
		const host = form.getFieldValue('host').trim();
		if (!host) {
			return;
		}
		const name =
			form.getFieldValue('profileName').trim() || deriveProfileName(host);
		await saveProfile(name, host);
	}

	const busy = reconnecting || savingProfile;

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger
				render={
					trigger ?? (
						<Button variant="outline" size="sm">
							<PlugZapIcon data-icon="inline-start" />
							Socket
						</Button>
					)
				}
			/>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Docker Hosts & Sockets</DialogTitle>
					<DialogDescription>
						Connect to local runtimes or save remote hosts for automatic
						reconnection on startup.
					</DialogDescription>
				</DialogHeader>

				<form
					noValidate
					onSubmit={handleSubmit(form)}
					className="flex flex-col gap-4">
					{profiles.length > 0 && (
						<div className="flex flex-col gap-2">
							<span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
								Saved Profiles
							</span>
							<div className="flex max-h-40 flex-col gap-1.5 overflow-y-auto">
								{profiles.map(profile => {
									const isActive =
										status?.connected && status.host === profile.host;
									const isTarget =
										!status?.connected &&
										status?.targetHost === profile.host;
									return (
										<div
											key={profile.id}
											className="flex items-center gap-1.5">
											<button
												type="button"
												disabled={busy}
												onClick={() => void connectHost(profile.host)}
												className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-accent disabled:opacity-50">
												<div className="flex min-w-0 flex-col">
													<span className="truncate font-medium">
														{profile.name}
													</span>
													<span className="truncate font-mono text-[11px] text-muted-foreground">
														{profile.host}
													</span>
												</div>
												{isActive && (
													<Badge variant="secondary">Active</Badge>
												)}
												{isTarget && (
													<Badge variant="outline">Offline</Badge>
												)}
											</button>
											<Button
												type="button"
												variant="ghost"
												size="icon-sm"
												disabled={busy}
												onClick={() => void deleteProfile(profile.id)}>
												<Trash2Icon />
												<span className="sr-only">Delete profile</span>
											</Button>
										</div>
									);
								})}
							</div>
						</div>
					)}

					<div className="grid gap-3 sm:grid-cols-[1fr_1.4fr]">
						<form.Field name="profileName">
							{field => (
								<FormTextField
									id="docker-profile-name"
									field={field}
									label="Profile Name (optional)"
									placeholder="Fedora VPS"
									disabled={busy}
								/>
							)}
						</form.Field>

						<form.Field name="host">
							{field => (
								<FormTextField
									id="docker-host-input"
									field={field}
									label="Host URI"
									placeholder="tcp://fedora:2375"
									className="font-mono text-xs"
									disabled={busy}
								/>
							)}
						</form.Field>
					</div>

					{candidates.length > 0 && (
						<div className="flex flex-col gap-2">
							<span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
								Detected Local Sockets
							</span>
							<div className="flex max-h-36 flex-col gap-1.5 overflow-y-auto">
								{candidates.map(candidate => {
									const isActive =
										status?.connected && status.host === candidate;
									return (
										<button
											key={candidate}
											type="button"
											disabled={busy}
											onClick={() => {
												form.setFieldValue('host', candidate);
												const matched = profiles.find(
													p => p.host === candidate,
												);
												form.setFieldValue(
													'profileName',
													matched?.name ?? '',
												);
											}}
											className="flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-accent">
											<span className="truncate font-mono">
												{candidate}
											</span>
											{isActive && (
												<Badge variant="secondary">Active</Badge>
											)}
										</button>
									);
								})}
							</div>
						</div>
					)}

					<DialogFooter className="gap-2 sm:justify-between">
						<div className="flex items-center gap-2">
							<Button
								type="button"
								variant="outline"
								onClick={() => void connectHost('')}
								disabled={busy}>
								Auto-discover
							</Button>
							<Button
								type="button"
								variant="outline"
								onClick={() => void handleSaveOnly()}
								disabled={busy}>
								<BookmarkPlusIcon data-icon="inline-start" />
								Save
							</Button>
						</div>

						<Button type="submit" disabled={busy}>
							{reconnecting && <Spinner data-icon="inline-start" />}
							Connect
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
