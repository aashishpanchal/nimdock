import {useEffect, useState} from 'react';
import {useForm} from '@tanstack/react-form';
import {PlusIcon} from 'lucide-react';
import {useVolumesStore} from '#/stores/volumes.store.ts';
import {FormTextField, handleSubmit} from '#/widgets/form';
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
import {volumeFormDto, type VolumeFormValues} from '../dto/volume.dto.ts';

const DEFAULT_VALUES: VolumeFormValues = {
	name: '',
	driver: 'local',
	driverOpts: [],
	labels: [],
};

interface CreateVolumeSheetProps {
	render?: React.ReactElement;
}

/** CreateVolumeSheet provides a slide-over sheet to create a persistent Docker volume. */
export function CreateVolumeSheet({render}: CreateVolumeSheetProps) {
	const creating = useVolumesStore(state => state.creating);
	const createVolume = useVolumesStore(state => state.createVolume);
	const [open, setOpen] = useState(false);

	// TanStack Form instance with Valibot schema validation
	const form = useForm({
		defaultValues: DEFAULT_VALUES,
		validators: {
			onChange: volumeFormDto,
		},
		onSubmit: async ({value}) => {
			const ok = await createVolume({
				name: value.name.trim(),
				driver: value.driver.trim() || 'local',
				driverOpts: pairsToRecord(value.driverOpts),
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
							Create Volume
						</Button>
					)
				}
			/>
			<SheetContent className="p-0">
				<SheetHeader className="border-b">
					<SheetTitle>Create Volume</SheetTitle>
					<SheetDescription>
						Provision a named Docker volume with custom driver options and
						labels.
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
										id="volume-name"
										field={field}
										label="Volume Name"
										placeholder="postgres-data"
										disabled={creating}
									/>
								)}
							</form.Field>

							<form.Field name="driver">
								{field => (
									<FormTextField
										id="volume-driver"
										field={field}
										label="Driver"
										placeholder="local"
										className="font-mono text-xs"
										disabled={creating}
									/>
								)}
							</form.Field>

							<form.Field name="driverOpts">
								{field => (
									<KeyValueEditor
										label="Driver Options"
										pairs={field.state.value}
										onChange={next => field.handleChange(next)}
										disabled={creating}
										keyPlaceholder="type"
										valuePlaceholder="nfs"
										addLabel="Add Option"
									/>
								)}
							</form.Field>

							<form.Field name="labels">
								{field => (
									<KeyValueEditor
										label="Labels"
										pairs={field.state.value}
										onChange={next => field.handleChange(next)}
										disabled={creating}
										keyPlaceholder="com.example.env"
										valuePlaceholder="production"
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
							Create Volume
						</Button>
					</SheetFooter>
				</form>
			</SheetContent>
		</Sheet>
	);
}
