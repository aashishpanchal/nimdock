import {create} from 'zustand';
import {toast} from 'sonner';
import {
	Service as ContainersService,
	type Container,
} from '#bindings/nimdock/src/features/containers';
import {getErrorMessage} from '#/lib/format.ts';

interface ContainersStore {
	containers: Container[];
	loading: boolean;
	busyId: string | null;
	busyGroup: string | null;
	selectedId: string | null;
	setSelectedId: (id: string | null) => void;
	fetchContainers: () => Promise<void>;
	clear: () => void;
	runAction: (
		id: string,
		label: string,
		action: () => Promise<void>,
		onAfter?: () => Promise<void>,
	) => Promise<void>;
	runGroupAction: (
		groupKey: string,
		label: string,
		action: () => Promise<void>,
		onAfter?: () => Promise<void>,
	) => Promise<void>;
}

/** Zustand store for container listing, selection, and lifecycle/group actions. */
export const useContainersStore = create<ContainersStore>((set, get) => ({
	containers: [],
	loading: false,
	busyId: null,
	busyGroup: null,
	selectedId: null,

	setSelectedId: id => set({selectedId: id}),

	fetchContainers: async () => {
		set({loading: true});
		try {
			const list = (await ContainersService.List(true)) ?? [];
			const current = get().selectedId;
			const stillExists = current && list.some(c => c.id === current);
			set({
				containers: list,
				loading: false,
				selectedId: stillExists ? current : (list[0]?.id ?? null),
			});
		} catch (err) {
			toast.error(getErrorMessage(err, 'Failed to load containers'));
			set({loading: false});
		}
	},

	clear: () => set({containers: [], loading: false, selectedId: null}),

	runAction: async (id, label, action, onAfter) => {
		set({busyId: id});
		try {
			await action();
			toast.success(label);
			await get().fetchContainers();
			if (onAfter) {
				await onAfter();
			}
		} catch (err) {
			toast.error(getErrorMessage(err, `Failed: ${label}`));
		} finally {
			set({busyId: null});
		}
	},

	runGroupAction: async (groupKey, label, action, onAfter) => {
		set({busyGroup: groupKey});
		try {
			await action();
			toast.success(label);
			await get().fetchContainers();
			if (onAfter) {
				await onAfter();
			}
		} catch (err) {
			toast.error(getErrorMessage(err, `Failed: ${label}`));
		} finally {
			set({busyGroup: null});
		}
	},
}));
