# PageCraft on Netlify

PageCraft is a single-page browser document workspace. The editor and document processing run in the visitor's browser; Netlify serves the built static application and provides two Edge Function API routes used for external assets and OCR language data.

## Included deployment architecture

- `public/index.html` — the PageCraft browser application.
- `public/vendor/` — browser libraries generated during the build.
- `netlify/edge-functions/proxy.js` — Netlify Edge Function for `/api/proxy`.
- `netlify/edge-functions/tessdata.js` — Netlify Edge Function for `/api/tessdata/*`.
- `functions/api/` — shared request handlers used by the Netlify Edge Functions.
- `src/utils/assetProxy.js` — browser-side same-origin asset proxy helper.
- `scripts/prepare-public.mjs` and `scripts/copy-vendor-dependencies.mjs` — prepare static folders and copy pinned browser builds from `node_modules`.
- `netlify.toml` — Netlify build, publish, and Edge Function route configuration.

## Deploy to Netlify

Connect this GitHub repository to Netlify and use these settings:

| Setting | Value |
|---|---|
| Base directory | Leave blank (repository root) |
| Build command | `npm run build` |
| Publish directory | `public` |
| Functions directory | Not required; this project uses Edge Functions |
| Node version | `20` or newer |

The included `netlify.toml` already defines the build command, publish directory, and both API routes. Netlify should detect these settings automatically.

Do not use Wrangler, Cloudflare Pages commands, or a Cloudflare Worker deploy command for this project.

## Local development

Requirements: Node.js 20+ and npm 10+.

```bash
npm install
npm run build
npm run check
npm run dev
```

Netlify CLI starts the local site and routes the API paths through the Edge Functions. Open the local URL printed by the CLI.

## API routes

- `GET /api/proxy?url=<encoded-url>` — retrieves supported public image, font, CSS, WebAssembly, and binary assets. It validates the destination and redirects, rejects local/private-looking hosts and IP literals, and enforces a response-size limit.
- `GET /api/tessdata/<language>.traineddata.gz` — retrieves the requested Tesseract OCR language pack from the configured upstream source.

The optional `ASSET_PROXY_ALLOWED_HOSTS` environment variable restricts the asset proxy to a comma-separated list of hostnames (including their subdomains). If you set it, add it in Netlify's environment-variable settings and make it available to Functions/Edge Functions. Do not put secrets in `netlify.toml` or commit them to Git.

If the variable is unset, the proxy retains its built-in URL validation but accepts public hostnames. For a public production service, setting a narrow allowlist is safer where the app's expected external asset hosts are known.

## Build and application notes

The build compiles Tailwind CSS and copies the pinned browser libraries into `public/vendor`. It does not bundle or rewrite the main HTML application.

Keep `node_modules` available until the build completes. The app's document editing and exports are performed client-side; large files, OCR, and complex presentations still depend on the visitor's browser and device memory.

## Post-deployment checks

After the first successful deploy, verify:

1. The site root loads the PageCraft interface.
2. `/api/proxy` returns a JSON message saying the `url` parameter is missing (HTTP 400). This confirms the route is active.
3. `/api/tessdata/eng.traineddata.gz` returns a gzip OCR language file.
4. PDF, DOCX, PPTX, and spreadsheet import/export flows work.
5. External image/font loading works and the browser console has no missing `/vendor/` assets.

If a route returns HTML instead of its API response, check that Netlify deployed the Edge Functions listed in `netlify.toml`.
