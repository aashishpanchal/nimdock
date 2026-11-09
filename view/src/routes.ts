import {index, rootRoute, route} from '@tanstack/virtual-file-routes';

export const routes = rootRoute('_root.tsx', [
	index('index.tsx'),
	route('/containers', 'containers.tsx'),
	route('/containers/$id', 'container-detail.tsx'),
	route('/images', 'images.tsx'),
	route('/images/$id', 'image-detail.tsx'),
	route('/volumes', 'volumes.tsx'),
	route('/networks', 'networks.tsx'),
]);
