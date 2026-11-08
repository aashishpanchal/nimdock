import {routes} from '#/routes';
import {defineConfig} from 'vite';
import tailwind from '@tailwindcss/vite';
import babel from '@rolldown/plugin-babel';
import {devtools} from '@tanstack/devtools-vite';
import {tanstackRouter} from '@tanstack/router-plugin/vite';
import viteReact, {reactCompilerPreset} from '@vitejs/plugin-react';
import wails from '@wailsio/runtime/plugins/vite';

// https://vitejs.dev/config/
export default defineConfig({
	server: {
		host: '127.0.0.1',
		port: Number(process.env.WAILS_VITE_PORT) || 9245,
		strictPort: true,
	},
	plugins: [
		devtools({removeDevtoolsOnBuild: true}),
		tailwind(),
		tanstackRouter({
			target: 'react',
			autoCodeSplitting: true,
			routesDirectory: './src/pages',
			virtualRouteConfig: routes,
		}),
		viteReact(),
		babel({presets: [reactCompilerPreset()]}),
		wails('./bindings'),
	],
});
