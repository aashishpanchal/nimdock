import {useEffect, useState} from 'react';
import {useForm} from '@tanstack/react-form';
import {PlusIcon} from 'lucide-react';
import {useNetworksStore} from '#/stores/networks.store.ts';
import {
	FormSelectField,
	FormSwitchField,
	FormTextField,
	handleSubmit,
	type SelectOption,
} from '#/widgets/form';
import {
	KeyValueEditor,
	pairsToRecord,
} from '#/widgets/shared/key-value-editor.tsx';
import {Button} from '#/widgets/ui/button.tsx';
import {FieldGroup} from '#/widgets/ui/field.tsx';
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
	networkFormDto,
	type NetworkFormValues,
} from '../dto/network.dto.ts';

const DRIVER_OPTIONS: SelectOption[] = [
	{label: 'bridge (default)', value: 'bridge'},
	{label: 'overlay', value: 'overlay'},
	{label: 'macvlan', value: 'macvlan'},
	{label: 'ipvlan', value: 'ipvlan'},
];

const DEFAULT_VALUES: NetworkFormValues = {
	name: '',
	driver: 'bridge',
	subnet: '',
	gateway: '',
	internal: false,
	attachable: true,
	enableIpv6: false,
	labels: [],
};

interface CreateNetworkSheetProps {
	render?: React.ReactElement;
}

/** CreateNetworkSheet provides a slide-over sheet to create a Docker network. */
export function CreateNetworkSheet({render}: CreateNetworkSheetProps) {
	const creating = useNetworksStore(state => state.creating);
	const createNetwork = useNetworksStore(state => state.createNetwork);
	const [open, setOpen] = useState(false);

	// TanStack Form instance with Valibot schema validation
	const form = useForm({
		defaultValues: DEFAULT_VALUES,
		validators: {
			onChange: networkFormDto,
		},
		onSubmit: async ({value}) => {
			const ok = await createNetwork({
				name: value.name.trim(),
				driver: value.driver,
				subnet: value.subnet.trim(),
				gateway: value.gateway.trim(),
				internal: value.internal,
				attachable: value.attachable,
				enableIpv6: value.enableIpv6,
				labels: pairsToRecord(value.labels),
			});
			if (ok) {
				setOpen(false);
			}
		},
	});

	// Reset form values whenever the sheet opens
	useEffect(() => {
		if (open) {
			form.reset(DEFAULT_VALUES);
		}
	}, [open, form]);

	return (
		<Sheet open={open} onOpenChange={setOpen}>
			<SheetTrigger
				render={
					render ?? (
						<Button size="sm">
							<PlusIcon data-icon="inline-start" />
							Create Network
						</Button>
					)
				}
			/>
			<SheetContent className="p-0">
				<SheetHeader className="border-b">
					<SheetTitle>Create Network</SheetTitle>
					<SheetDescription>
						Configure driver, IPAM subnet, and isolation flags for a new
						Docker network.
					</SheetDescription>
				</SheetHeader>

				<form
					noValidate
					onSubmit={handleSubmit(form)}
					className="flex min-h-0 flex-1 flex-col">
					<div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
						<FieldGroup>
							<form.Field name="name">
								{field => (
									<FormTextField
										id="network-name"
										field={field}
										label="Network Name"
										placeholder="app-internal"
										disabled={creating}
									/>
								)}
							</form.Field>

							<form.Field name="driver">
								{field => (
									<FormSelectField
										field={field}
										label="Driver"
										options={DRIVER_OPTIONS}
										disabled={creating}
									/>
								)}
							</form.Field>

							<div className="grid grid-cols-2 gap-3">
								<form.Field name="subnet">
									{field => (
										<FormTextField
											id="network-subnet"
											field={field}
											label="Subnet (CIDR)"
											placeholder="172.28.0.0/16"
											className="font-mono text-xs"
											disabled={creating}
										/>
									)}
								</form.Field>

								<form.Field name="gateway">
									{field => (
										<FormTextField
											id="network-gateway"
											field={field}
											label="Gateway"
											placeholder="172.28.0.1"
											className="font-mono text-xs"
											disabled={creating}
										/>
									)}
								</form.Field>
							</div>

							<div className="flex flex-col gap-3 rounded-lg border p-3">
								<form.Field name="internal">
									{field => (
										<FormSwitchField
											id="network-internal"
											field={field}
											label="Internal"
											description="Restrict external network access"
											disabled={creating}
										/>
									)}
								</form.Field>
								<form.Field name="attachable">
									{field => (
										<FormSwitchField
											id="network-attachable"
											field={field}
											label="Attachable"
											description="Allow standalone containers to attach"
											disabled={creating}
										/>
									)}
								</form.Field>
								<form.Field name="enableIpv6">
									{field => (
										<FormSwitchField
											id="network-ipv6"
											field={field}
											label="Enable IPv6"
											disabled={creating}
										/>
									)}
								</form.Field>
							</div>

							<form.Field name="labels">
								{field => (
									<KeyValueEditor
										label="Labels"
										pairs={field.state.value}
										onChange={next => field.handleChange(next)}
										disabled={creating}
										keyPlaceholder="com.example.tier"
										valuePlaceholder="backend"
										addLabel="Add Label"
									/>
								)}
							</form.Field>
						</FieldGroup>
					</div>

					<SheetFooter className="border-t">
						<Button type="submit" disabled={creating}>
							{creating ? (
								<Spinner data-icon="inline-start" />
							) : (
								<PlusIcon data-icon="inline-start" />
							)}
							Create Network
						</Button>
					</SheetFooter>
				</form>
			</SheetContent>
		</Sheet>
	);
}
