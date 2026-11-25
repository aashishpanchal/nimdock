import {useEffect, useState} from 'react';
import {useForm} from '@tanstack/react-form';
import {toast} from 'sonner';
import {DownloadIcon} from 'lucide-react';
import {Service as ImagesService} from '#bindings/nimdock/src/features/images';
import {getErrorMessage} from '#/lib/format.ts';
import {useDaemonStore} from '#/stores/daemon.store.ts';
import {useImagesStore} from '#/stores/images.store.ts';
import {FormTextField, handleSubmit} from '#/widgets/form';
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
import {
	pullImageFormDto,
	type PullImageFormValues,
} from '../dto/image.dto.ts';

const DEFAULT_VALUES: PullImageFormValues = {
	imageRef: '',
};

/** PullImageDialog pulls an image reference from a registry and refreshes the image list. */
export function PullImageDialog() {
	const fetchImages = useImagesStore(state => state.fetchImages);
	const refreshDaemon = useDaemonStore(state => state.refresh);

	const [open, setOpen] = useState(false);
	const [pulling, setPulling] = useState(false);

	// TanStack Form instance with Valibot schema validation
	const form = useForm({
		defaultValues: DEFAULT_VALUES,
		validators: {
			onChange: pullImageFormDto,
		},
		onSubmit: async ({value}) => {
			const ref = value.imageRef.trim();
			setPulling(true);
			try {
				await ImagesService.Pull(ref);
				toast.success(`Pulled ${ref}`);
				setOpen(false);
				await Promise.all([fetchImages(), refreshDaemon()]);
			} catch (err) {
				toast.error(getErrorMessage(err, `Failed to pull ${ref}`));
			} finally {
				setPulling(false);
			}
		},
	});

	// Reset form values whenever the dialog opens
	useEffect(() => {
		if (open) {
			form.reset(DEFAULT_VALUES);
		}
	}, [open, form]);

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger
				render={
					<Button size="sm">
						<DownloadIcon data-icon="inline-start" />
						Pull Image
					</Button>
				}
			/>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Pull Image</DialogTitle>
					<DialogDescription>
						Download a Docker image from Docker Hub or a container
						registry.
					</DialogDescription>
				</DialogHeader>

				<form
					noValidate
					onSubmit={handleSubmit(form)}
					className="flex flex-col gap-4">
					<form.Field name="imageRef">
						{field => (
							<FormTextField
								id="pull-image-ref"
								field={field}
								label="Image Reference"
								placeholder="nginx:alpine"
								className="font-mono text-xs"
								disabled={pulling}
							/>
						)}
					</form.Field>

					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							onClick={() => setOpen(false)}
							disabled={pulling}>
							Cancel
						</Button>
						<Button type="submit" disabled={pulling}>
							{pulling && <Spinner data-icon="inline-start" />}
							Pull
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
