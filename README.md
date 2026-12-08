# Particle Field

A browser-based generator for procedural particle fields. You can export the results as PNG or SVG.

Built with SvelteKit (static adapter), Svelte 5 runes, Tailwind v4 and shadcn-svelte (`--preset b6FAIEZ16`). It runs on Bun.

```sh
bun install
bun run dev        # http://localhost:5173
bun run build      # static site in ./build
bun run check      # type-check
```

To reach the dev server from another machine (e.g. over Tailscale), copy `.env.example` to
`.env.local` (gitignored) and set `DEV_ALLOWED_HOSTS` to a comma-separated list of hostnames.

## Deploying

The app builds to static files. The `Dockerfile` builds them with Bun and serves them with nginx on
port 80. The image has a `/healthz` endpoint and a `HEALTHCHECK`, gzip compression, and long-term caching for the
fingerprinted `/_app/immutable/` assets.

```sh
docker build -t particlefield . && docker run --rm -p 8080:80 particlefield   # http://localhost:8080
```

### Coolify

**Docker Compose build pack (recommended):**

1. **+ New → Public Repository** → `https://github.com/idan/particlefield`.
2. Set the build pack to **Docker Compose**, with Docker Compose Location `/docker-compose.yml`.
3. **Deploy.**

`SERVICE_URL_WEB_80` makes Coolify generate a domain and route it to the container. You can
replace it under **Domains**. Because the app listens on port 80, the domain needs no `:port` suffix. The health
check is defined in the compose file.

**Dockerfile build pack (alternative):**

1. Choose **Dockerfile** and set **Ports Exposes** to `80`.
2. Add your domain and deploy.
3. To use the image's built-in health check, leave the dashboard **Healthcheck** disabled. Or configure it there as an HTTP
   `GET /healthz` on port 80.

### Analytics (optional)

Set `ANALYTICS_SCRIPT` to raw HTML, for example an Umami tag. It gets placed in `<head>` at build time:

```
ANALYTICS_SCRIPT=<script defer src="https://umami.example.com/script.js" data-website-id="…"></script>
```

- **Coolify:** with the Compose build pack, the variable appears under **Environment Variables**
  (it's passed as a build arg in `docker-compose.yml`). With the Dockerfile build pack, add it
  yourself and make sure it's available at build time.
- **Changing it:** redeploy after changing it, because it's baked into the build.
- **Leaving it empty:** an empty or unset value adds nothing.
- **Declaration:** the variable is declared in `src/env.ts` and used in `src/app.html`.

## Features

- **14 field types**
  - **Scatter:** Random (noise clumping), Blue Noise (Poisson disc), Warped Grid, Starfield (power-law magnitudes, Milky Way band and dust lanes), Clusters
  - **Geometric:** Sunflower (Fibonacci phyllotaxis), Spiral Galaxy, Orbits & Rings
  - **Waves & Flow:** Waves, Ripples (interference), Topography (contours), Flow Field (noise or curl noise), Vortex, Magnetic Field (try Scatter layout + Line shape for iron filings)
- **Particle styling:**
  - 10 shapes: dot, ring, square, diamond, triangle, hexagon, star, sparkle, cross and line.
  - Size and opacity ranges, with a bias toward small particles.
  - Rotation can follow the field, be random, or be fixed.
  - Accent shapes for the largest particles, which works well for bright stars.
  - Glow, blend modes (additive, screen, multiply) and edge fade.
- **Lines:** Waves, rings and the flow, vortex and magnetic fields can also draw continuous lines. You can show particles only, lines only, or both.
- **Color:**
  - 16 preset palettes, plus a generator that builds random harmonious palettes.
  - Editable swatches and background color, or a transparent background.
  - Color can be picked at random or mapped as a gradient by field value, x, y, radius or size.
- **Canvas:** 1920×1080 by default. You can enter a custom size or pick a preset, and set the PNG export scale from 0.5× to 4×.
- **Randomize:**
  - The **Randomize** button (or the R key) changes everything except what you've locked with **Keep: Field / Style / Colors**.
  - Each tab has its own dice button for randomizing just that section.
  - Particle sizes are picked to fit how densely the field is packed.
  - ←/→ step back and forward through history. S picks a new seed.
- **Export:**
  - PNG download, or copy the PNG to the clipboard.
  - SVG download: clean vector output, with glow as an SVG filter and blend modes as `mix-blend-mode`.
- Settings are saved to `localStorage`.

## Architecture

```
src/lib/engine/        pure, framework-free generation pipeline
  fields.ts            field generators + their parameter schemas (UI is generated from these)
  scene.ts             config → resolved primitives (positions, sizes, colors, shapes)
  render.ts            scene → Canvas 2D / SVG string (shared shape geometry via shapes.ts)
  config.ts            config types, defaults, randomizer
  worker.ts            Web Worker: renders the preview on an OffscreenCanvas, builds exports
src/lib/renderer.ts    main-thread client for the worker (coalesces renders, main-thread fallback)
src/lib/state.svelte.ts app state, history, persistence
```

Everything is deterministic from the seed. Positions, styling and line colors each use their own RNG stream, so changing a style parameter never moves the particles.

To add a field, write a `FieldDef` in `fields.ts`: declare its `params` (number, boolean or select, with optional randomizer ranges and `when` visibility rules) and a `generate()` function that returns points (plus lines if it draws any). The controls and the randomizer pick it up automatically.
