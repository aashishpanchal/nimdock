import {
	BoxIcon,
	ContainerIcon,
	HardDriveIcon,
	LayoutDashboardIcon,
	NetworkIcon,
} from 'lucide-react';
import type {LucideIcon} from 'lucide-react';

// Primary navigation route entry rendered inside the sidebar.
export type NavItem = {
	title: string;
	to: '/' | '/containers' | '/images' | '/volumes' | '/networks';
	icon: LucideIcon;
};

/** Sidebar navigation items shown across the desktop shell. */
export const NAV_ITEMS: NavItem[] = [
	{title: 'Overview', to: '/', icon: LayoutDashboardIcon},
	{title: 'Containers', to: '/containers', icon: ContainerIcon},
	{title: 'Images', to: '/images', icon: BoxIcon},
	{title: 'Volumes', to: '/volumes', icon: HardDriveIcon},
	{title: 'Networks', to: '/networks', icon: NetworkIcon},
];
