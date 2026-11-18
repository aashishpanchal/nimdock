import {create} from 'zustand';
import {toast} from 'sonner';
import {
	Service as NetworksService,
	type CreateNetworkRequest,
	type Network,
} from '#bindings/nimdock/src/features/networks';
import {getErrorMessage} from '#/lib/format.ts';
import {useDaemonStore} from '#/stores/daemon.store.ts';

interface NetworksStore {
	networks: Network[];
	loading: boolean;
	creating: boolean;
	busyId: string | null;
	pruning: boolean;
	fetchNetworks: () => Promise<void>;
	clear: () => void;
	createNetwork: (req: CreateNetworkRequest) => Promise<boolean>;
	removeNetwork: (net: Network) => Promise<void>;
	pruneNetworks: () => Promise<void>;
}

/** Zustand store for Docker network listing, creation, removal, and pruning. */
export const useNetworksStore = create<NetworksStore>((set, get) => ({
	networks: [],
	loading: false,
	creating: false,
	busyId: null,
	pruning: false,

	fetchNetworks: async () => {
		set({loading: true});
		try {
			const list = await NetworksService.List();
			set({networks: list ?? [], loading: false});
		} catch (err) {
			toast.error(getErrorMessage(err, 'Failed to load networks'));
			set({loading: false});
		}
	},

	clear: () => set({networks: [], loading: false}),

	createNetwork: async req => {
		set({creating: true});
		try {
			await NetworksService.Create(req);
			toast.success(`Created network ${req.name.trim()}`);
			await Promise.all([
				get().fetchNetworks(),
				useDaemonStore.getState().refresh(),
			]);
			return true;
		} catch (err) {
			toast.error(getErrorMessage(err, 'Failed to create network'));
			return false;
		} finally {
			set({creating: false});
		}
	},

	removeNetwork: async net => {
		set({busyId: net.id});
		try {
			await NetworksService.Remove(net.id);
			toast.success(`Removed network ${net.name}`);
			await get().fetchNetworks();
		} catch (err) {
			toast.error(getErrorMessage(err, 'Failed to remove network'));
		} finally {
			set({busyId: null});
		}
	},

	pruneNetworks: async () => {
		set({pruning: true});
		try {
			const res = await NetworksService.Prune();
			toast.success(`Pruned ${res.deletedCount} unused network(s)`);
			await get().fetchNetworks();
		} catch (err) {
			toast.error(getErrorMessage(err, 'Failed to prune networks'));
		} finally {
			set({pruning: false});
		}
	},
}));
