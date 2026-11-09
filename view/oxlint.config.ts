import {defineConfig} from 'oxlint';

export default defineConfig({
	ignorePatterns: ['bindings/**'],
	categories: {
		correctness: 'error',
	},
	plugins: ['react', 'typescript', 'unicorn', 'oxc'],
	rules: {
		'react/rules-of-hooks': 'error',
	},
});
