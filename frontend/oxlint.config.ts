import {defineConfig} from 'oxlint';

export default defineConfig({
	categories: {
		correctness: 'error',
	},
	plugins: ['react', 'typescript', 'unicorn', 'oxc'],
	rules: {
		'react/rules-of-hooks': 'error',
	},
});
