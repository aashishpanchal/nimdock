import {useEffect, useState} from 'react';
import {useForm} from '@tanstack/react-form';
import {useNavigate} from '@tanstack/react-router';
import {toast} from 'sonner';
import {PlayIcon, PlusIcon, Trash2Icon} from 'lucide-react';
import {Service as ContainersService} from '#bindings/nimdock/src/features/containers';
import {Service as ImagesService} from '#bindings/nimdock/src/features/images';
import {getErrorMessage} from '#/lib/format.ts';
import {useContainersStore} from '#/stores/containers.store.ts';
import {useDaemonStore} from '#/stores/daemon.store.ts';
import {
	FormSelectField,
	FormSwitchField,
	FormTextField,
	handleSubmit,
	type SelectOption,
} from '#/widgets/form';
import {CodeEditor} from '#/widgets/shared/code-editor.tsx';
import {Button} from '#/widgets/ui/button.tsx';
import {FieldGroup, FieldLabel} from '#/widgets/ui/field.tsx';
import {Input} from '#/widgets/ui/input.tsx';
import {
	Select,
	SelectContent,
	SelectGroup,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '#/widgets/ui/select.tsx';
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from '#/widgets/ui/sheet.tsx';
import {Spinner} from '#/widgets/ui/spinner.tsx';
import {
	runContainerFormDto,
	type RunContainerFormValues,
} from '../dto/container.dto.ts';

const NETWORK_OPTIONS: SelectOption[] = [
	{label: 'bridge (default)', value: 'bridge'},
	{label: 'host', value: 'host'},
	{label: 'none', value: 'none'},
];

const RESTART_OPTIONS: SelectOption[] = [
	{label: 'No', value: 'no'},
	{label: 'Unless stopped', value: 'unless-stopped'},
	{label: 'Always', value: 'always'},
	{label: 'On failure', value: 'on-failure'},
];

const PROTOCOL_OPTIONS: SelectOption[] = [
	{label: 'tcp', value: 'tcp'},
	{label: 'udp', value: 'udp'},
];

function getInitialValues(initialImage: string): RunContainerFormValues {
	return {
		image: initialImage,
		name: '',
		cmd: '',
		envText: '',
		ports: [],
		volumes: [],
		networkMode: 'bridge',
		restartPolicy: 'no',
		tty: false,
		autoRemove: false,
		startNow: true,
	};
}

interface RunContainerSheetProps {
	initialImage?: string;
	imageId?: string;
	render?: React.ReactElement;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

/** RunContainerSheet provides a slide-over sheet to create and start a new Docker container. */
export function RunContainerSheet({
	initialImage = '',
	imageId,
	render,
	open: openProp,
	onOpenChange,
}: RunContainerSheetProps) {
	const navigate = useNavigate();
	const fetchContainers = useContainersStore(
		state => state.fetchContainers,
	);
	const refreshDaemon = useDaemonStore(state => state.refresh);

	const [internalOpen, setInternalOpen] = useState(false);
	const open = openProp ?? internalOpen;
	const setOpen = (next: boolean) => {
		setInternalOpen(next);
		onOpenChange?.(next);
	};
	const [submitting, setSubmitting] = useState(false);

	// TanStack Form instance with Valibot schema validation
	const form = useForm({
		defaultValues: getInitialValues(initialImage),
		validators: {
			onChange: runContainerFormDto,
		},
		onSubmit: async ({value}) => {
			const targetImage = value.image.trim();
			setSubmitting(true);
			try {
				const containerId = await ContainersService.CreateAndRun({
					image: targetImage,
					name: value.name.trim(),
					cmd: value.cmd.trim(),
					env: value.envText
						.split('\n')
						.map(line => line.trim())
						.filter(Boolean),
					ports: value.ports.filter(p => p.containerPort.trim() !== ''),
					volumes: value.volumes.map(v => v.trim()).filter(Boolean),
					networkMode: value.networkMode,
					restartPolicy: value.restartPolicy,
					autoRemove: value.autoRemove,
					tty: value.tty,
					startNow: value.startNow,
				});

				toast.success(
					value.startNow
						? `Container started from ${targetImage}`
						: `Container created from ${targetImage}`,
				);
				setOpen(false);
				await Promise.all([fetchContainers(), refreshDaemon()]);
				if (containerId) {
					await navigate({
						to: '/containers/$id',
						params: {id: containerId},
						search: {tab: 'info'},
					});
				}
			} catch (err) {
				toast.error(getErrorMessage(err, 'Failed to create container'));
			} finally {
				setSubmitting(false);
			}
		},
	});

	// Reset form and prefill exposed ports when opened from an image
	useEffect(() => {
		if (!open) {
			return;
		}
		form.reset(getInitialValues(initialImage));

		const lookupTarget = imageId || initialImage;
		if (!lookupTarget) {
			return;
		}
		let cancelled = false;
		ImagesService.Inspect(lookupTarget)
			.then(detail => {
				if (cancelled) {
					return;
				}
				const exposed = detail.exposedPorts ?? [];
				if (exposed.length > 0) {
					form.setFieldValue(
						'ports',
						exposed.map(spec => {
							const [portStr, proto = 'tcp'] = spec.split('/');
							return {
								hostPort: portStr ?? '',
								containerPort: portStr ?? '',
								protocol: proto,
							};
						}),
					);
				}
			})
			.catch(() => undefined);

		return () => {
			cancelled = true;
		};
	}, [open, initialImage, imageId, form]);

	return (
		<Sheet open={open} onOpenChange={setOpen}>
			{openProp === undefined && (
				<SheetTrigger
					render={
						render ?? (
							<Button size="sm">
								<PlayIcon data-icon="inline-start" />
								Run Container
							</Button>
						)
					}
				/>
			)}
			<SheetContent className="p-0">
				<SheetHeader className="border-b">
					<SheetTitle>Run Container</SheetTitle>
					<SheetDescription>
						Configure image, ports, volumes, and environment to launch a
						container.
					</SheetDescription>
				</SheetHeader>

				<form
					noValidate
					onSubmit={handleSubmit(form)}
					className="flex min-h-0 flex-1 flex-col">
					<div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
						<FieldGroup>
							<form.Field name="image">
								{field => (
									<FormTextField
										id="run-image"
										field={field}
										label="Image"
										placeholder="nginx:latest"
										disabled={submitting}
									/>
								)}
							</form.Field>

							<form.Field name="name">
								{field => (
									<FormTextField
										id="run-name"
										field={field}
										label="Container Name"
										placeholder="my-web (optional)"
										disabled={submitting}
									/>
								)}
							</form.Field>

							<form.Field name="cmd">
								{field => (
									<FormTextField
										id="run-cmd"
										field={field}
										label="Command Override"
										placeholder="e.g. /bin/sh -c 'npm start'"
										className="font-mono text-xs"
										disabled={submitting}
									/>
								)}
							</form.Field>

							<form.Field name="ports">
								{field => {
									const ports = field.state.value;
									return (
										<div className="flex flex-col gap-2">
											<div className="flex items-center justify-between">
												<FieldLabel className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
													Port Mappings
												</FieldLabel>
												<Button
													type="button"
													variant="outline"
													size="xs"
													disabled={submitting}
													onClick={() =>
														field.handleChange([
															...ports,
															{
																hostPort: '',
																containerPort: '',
																protocol: 'tcp',
															},
														])
													}>
													<PlusIcon data-icon="inline-start" />
													Add Port
												</Button>
											</div>
											{ports.length > 0 && (
												<div className="flex flex-col gap-2">
													{ports.map((port, idx) => (
														<div
															key={idx}
															className="flex items-center gap-2">
															<Input
																value={port.hostPort}
																onChange={e => {
																	const val = e.currentTarget.value;
																	field.handleChange(
																		ports.map((p, i) =>
																			i === idx
																				? {...p, hostPort: val}
																				: p,
																		),
																	);
																}}
																placeholder="Host (8080)"
																className="font-mono text-xs"
																disabled={submitting}
															/>
															<span className="text-xs text-muted-foreground">
																→
															</span>
															<Input
																value={port.containerPort}
																onChange={e => {
																	const val = e.currentTarget.value;
																	field.handleChange(
																		ports.map((p, i) =>
																			i === idx
																				? {...p, containerPort: val}
																				: p,
																		),
																	);
																}}
																placeholder="Container (80)"
																className="font-mono text-xs"
																disabled={submitting}
															/>
															<Select
																items={PROTOCOL_OPTIONS}
																value={port.protocol}
																onValueChange={val => {
																	if (!val) {
																		return;
																	}
																	field.handleChange(
																		ports.map((p, i) =>
																			i === idx
																				? {...p, protocol: val}
																				: p,
																		),
																	);
																}}
																disabled={submitting}>
																<SelectTrigger className="w-24">
																	<SelectValue />
																</SelectTrigger>
																<SelectContent>
																	<SelectGroup>
																		{PROTOCOL_OPTIONS.map(opt => (
																			<SelectItem
																				key={opt.value}
																				value={opt.value}>
																				{opt.label}
																			</SelectItem>
																		))}
																	</SelectGroup>
																</SelectContent>
															</Select>
															<Button
																type="button"
																variant="ghost"
																size="icon-sm"
																disabled={submitting}
																onClick={() =>
																	field.handleChange(
																		ports.filter((_, i) => i !== idx),
																	)
																}>
																<Trash2Icon />
																<span className="sr-only">
																	Remove port
																</span>
															</Button>
														</div>
													))}
												</div>
											)}
										</div>
									);
								}}
							</form.Field>

							<form.Field name="volumes">
								{field => {
									const volumes = field.state.value;
									return (
										<div className="flex flex-col gap-2">
											<div className="flex items-center justify-between">
												<FieldLabel className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
													Volume Mounts
												</FieldLabel>
												<Button
													type="button"
													variant="outline"
													size="xs"
													disabled={submitting}
													onClick={() =>
														field.handleChange([...volumes, ''])
													}>
													<PlusIcon data-icon="inline-start" />
													Add Volume
												</Button>
											</div>
											{volumes.length > 0 && (
												<div className="flex flex-col gap-2">
													{volumes.map((vol, idx) => (
														<div
															key={idx}
															className="flex items-center gap-2">
															<Input
																value={vol}
																onChange={e => {
																	const val = e.currentTarget.value;
																	field.handleChange(
																		volumes.map((v, i) =>
																			i === idx ? val : v,
																		),
																	);
																}}
																placeholder="/host/path:/container/path"
																className="font-mono text-xs"
																disabled={submitting}
															/>
															<Button
																type="button"
																variant="ghost"
																size="icon-sm"
																disabled={submitting}
																onClick={() =>
																	field.handleChange(
																		volumes.filter((_, i) => i !== idx),
																	)
																}>
																<Trash2Icon />
																<span className="sr-only">
																	Remove volume
																</span>
															</Button>
														</div>
													))}
												</div>
											)}
										</div>
									);
								}}
							</form.Field>

							<div className="grid gap-3 sm:grid-cols-2">
								<form.Field name="networkMode">
									{field => (
										<FormSelectField
											field={field}
											label="Network"
											options={NETWORK_OPTIONS}
											disabled={submitting}
										/>
									)}
								</form.Field>

								<form.Subscribe
									selector={state => state.values.autoRemove}>
									{autoRemove => (
										<form.Field name="restartPolicy">
											{field => (
												<FormSelectField
													field={field}
													label="Restart Policy"
													options={RESTART_OPTIONS}
													disabled={submitting || autoRemove}
												/>
											)}
										</form.Field>
									)}
								</form.Subscribe>
							</div>

							<form.Field name="envText">
								{field => (
									<div className="flex flex-col gap-2">
										<FieldLabel className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
											Environment Variables
										</FieldLabel>
										<CodeEditor
											language="ini"
											value={field.state.value}
											onChange={val => field.handleChange(val)}
											disabled={submitting}
											placeholder={'NODE_ENV=production\nPORT=3000'}
											wrapperClassName="min-h-40 h-40"
											className="min-h-40 h-40"
										/>
									</div>
								)}
							</form.Field>

							<div className="flex flex-col gap-3 rounded-lg border p-3">
								<form.Field name="startNow">
									{field => (
										<FormSwitchField
											id="run-start-now"
											field={field}
											label="Start immediately"
											disabled={submitting}
										/>
									)}
								</form.Field>
								<form.Field name="tty">
									{field => (
										<FormSwitchField
											id="run-tty"
											field={field}
											label="Interactive TTY (-it)"
											disabled={submitting}
										/>
									)}
								</form.Field>
								<form.Field name="autoRemove">
									{field => (
										<FormSwitchField
											id="run-auto-remove"
											field={field}
											label="Auto-remove (--rm)"
											disabled={submitting}
										/>
									)}
								</form.Field>
							</div>
						</FieldGroup>
					</div>

					<SheetFooter className="border-t">
						<form.Subscribe selector={state => state.values.startNow}>
							{startNow => (
								<Button type="submit" disabled={submitting}>
									{submitting ? (
										<Spinner data-icon="inline-start" />
									) : (
										<PlayIcon data-icon="inline-start" />
									)}
									{startNow
										? 'Create & Start Container'
										: 'Create Container'}
								</Button>
							)}
						</form.Subscribe>
					</SheetFooter>
				</form>
			</SheetContent>
		</Sheet>
	);
}
