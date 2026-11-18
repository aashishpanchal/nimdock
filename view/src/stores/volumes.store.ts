import {create} from 'zustand';
import {toast} from 'sonner';
import {
	Service as VolumesService,
	type CreateVolumeRequest,
	type Volume,
} from '#bindings/nimdock/src/features/volumes';
import {formatBytes, getErrorMessage} from '#/lib/format.ts';
import {useDaemonStore} from '#/stores/daemon.store.ts';

interface VolumesStore {
	volumes: Volume[];
	loading: boolean;
	creating: boolean;
	busyName: string | null;
	pruning: boolean;
	fetchVolumes: () => Promise<void>;
	clear: () => void;
	createVolume: (req: CreateVolumeRequest) => Promise<boolean>;
	removeVolume: (name: string) => Promise<void>;
	pruneVolumes: () => Promise<void>;
}

/** Zustand store for Docker volume listing, creation, removal, and pruning. */
export const useVolumesStore = create<VolumesStore>((set, get) => ({
	volumes: [],
	loading: false,
	creating: false,
	busyName: null,
	pruning: false,

	fetchVolumes: async () => {
		set({loading: true});
		try {
			const list = await VolumesService.List();
			set({volumes: list ?? [], loading: false});
		} catch (err) {
			toast.error(getErrorMessage(err, 'Failed to load volumes'));
			set({loading: false});
		}
	},

	clear: () => set({volumes: [], loading: false}),

	createVolume: async req => {
		set({creating: true});
		try {
			const created = await VolumesService.Create(req);
			toast.success(`Created volume ${created.name}`);
			await Promise.all([
				get().fetchVolumes(),
				useDaemonStore.getState().refresh(),
			]);
			return true;
		} catch (err) {
			toast.error(getErrorMessage(err, 'Failed to create volume'));
			return false;
		} finally {
			set({creating: false});
		}
	},

	removeVolume: async name => {
		set({busyName: name});
		try {
			await VolumesService.Remove(name, false);
			toast.success(`Removed volume ${name}`);
			await get().fetchVolumes();
		} catch (err) {
			toast.error(getErrorMessage(err, 'Failed to remove volume'));
		} finally {
			set({busyName: null});
		}
	},

	pruneVolumes: async () => {
		set({pruning: true});
		try {
			const res = await VolumesService.Prune();
			toast.success(
				`Pruned ${res.deletedCount} volume(s), reclaimed ${formatBytes(res.spaceReclaimed)}`,
			);
			await get().fetchVolumes();
		} catch (err) {
			toast.error(getErrorMessage(err, 'Failed to prune volumes'));
		} finally {
			set({pruning: false});
		}
	},
}));
