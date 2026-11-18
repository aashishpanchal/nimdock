import {create} from 'zustand';
import {toast} from 'sonner';
import {
	Service as ImagesService,
	type Image,
} from '#bindings/nimdock/src/features/images';
import {formatBytes, getErrorMessage} from '#/lib/format.ts';

interface ImagesStore {
	images: Image[];
	loading: boolean;
	busyId: string | null;
	exportingId: string | null;
	importing: boolean;
	pruning: boolean;
	selectedId: string | null;
	setSelectedId: (id: string | null) => void;
	fetchImages: () => Promise<void>;
	clear: () => void;
	importImage: (onAfter?: () => Promise<void>) => Promise<void>;
	exportImage: (img: Image) => Promise<void>;
	removeImage: (
		img: Image,
		onAfter?: () => Promise<void>,
	) => Promise<void>;
	pruneImages: (onAfter?: () => Promise<void>) => Promise<void>;
}

/** Zustand store for local image listing, import/export, removal, and pruning. */
export const useImagesStore = create<ImagesStore>((set, get) => ({
	images: [],
	loading: false,
	busyId: null,
	exportingId: null,
	importing: false,
	pruning: false,
	selectedId: null,

	setSelectedId: id => set({selectedId: id}),

	fetchImages: async () => {
		set({loading: true});
		try {
			const list = (await ImagesService.List()) ?? [];
			const current = get().selectedId;
			const stillExists = current && list.some(i => i.id === current);
			set({
				images: list,
				loading: false,
				selectedId: stillExists ? current : (list[0]?.id ?? null),
			});
		} catch (err) {
			toast.error(getErrorMessage(err, 'Failed to load images'));
			set({loading: false});
		}
	},

	clear: () => set({images: [], loading: false, selectedId: null}),

	importImage: async onAfter => {
		set({importing: true});
		try {
			const summary = await ImagesService.ImportImage();
			if (!summary) {
				return;
			}
			toast.success(summary);
			await get().fetchImages();
			if (onAfter) {
				await onAfter();
			}
		} catch (err) {
			toast.error(getErrorMessage(err, 'Failed to import image'));
		} finally {
			set({importing: false});
		}
	},

	exportImage: async img => {
		const primaryTag =
			img.repoTags?.[0] && img.repoTags[0] !== '<none>:<none>'
				? img.repoTags[0]
				: img.shortId;
		set({exportingId: img.id});
		try {
			const savedPath = await ImagesService.ExportImage(
				img.id,
				primaryTag,
			);
			if (savedPath) {
				toast.success(`Exported image to ${savedPath}`);
			}
		} catch (err) {
			toast.error(getErrorMessage(err, 'Failed to export image'));
		} finally {
			set({exportingId: null});
		}
	},

	removeImage: async (img, onAfter) => {
		set({busyId: img.id});
		try {
			await ImagesService.Remove(img.id, false);
			toast.success(`Removed image ${img.shortId}`);
			await get().fetchImages();
			if (onAfter) {
				await onAfter();
			}
		} catch (err) {
			toast.error(getErrorMessage(err, 'Failed to remove image'));
		} finally {
			set({busyId: null});
		}
	},

	pruneImages: async onAfter => {
		set({pruning: true});
		try {
			const res = await ImagesService.Prune();
			toast.success(
				`Pruned ${res.deletedCount} image(s), reclaimed ${formatBytes(res.spaceReclaimed)}`,
			);
			await get().fetchImages();
			if (onAfter) {
				await onAfter();
			}
		} catch (err) {
			toast.error(getErrorMessage(err, 'Failed to prune images'));
		} finally {
			set({pruning: false});
		}
	},
}));
