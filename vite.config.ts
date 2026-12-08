import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
	// Machine-specific dev server hosts (e.g. Tailscale names) live in the gitignored
	// .env.local — see .env.example. Comma-separated.
	const env = loadEnv(mode, '.', '');
	const allowedHosts = env.DEV_ALLOWED_HOSTS?.split(',')
		.map((h) => h.trim())
		.filter(Boolean);

	return {
		server: {
			allowedHosts
		},
		plugins: [
			tailwindcss(),
			sveltekit({
				compilerOptions: {
					// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
					runes: ({ filename }) =>
						filename.split(/[/\\]/).includes('node_modules') ? undefined : true
				},
				adapter: adapter()
			})
		]
	};
});
