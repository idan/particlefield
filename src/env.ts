import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	/**
	 * Optional raw HTML inserted into <head> (see src/app.html), e.g. an analytics tag:
	 * <script defer src="https://umami.example.com/script.js" data-website-id="…"></script>
	 * Static: the value is baked in at build time; changing it requires a rebuild.
	 */
	ANALYTICS_SCRIPT: {
		public: true,
		static: true,
		schema: (value) => value ?? ''
	}
});
