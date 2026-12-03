# PageCraft on Cloudflare Workers

PageCraft is a single-page browser document workspace deployed as a **Cloudflare Worker with Static Assets**. The original HTML editor remains in `public/index.html`; this deployment setup does not migrate the app to React or Vite.

## What is included

- `public/index.html` — the PageCraft browser application.
- `public/vendor/` — browser libraries generated during the build.
- The ONNX Runtime copy step omits the unused `*.asyncify.wasm` WebGPU/WebNN variant. PageCraft loads `ort.min.js` and explicitly selects the WASM execution provider, so it uses the standard WASM binary instead.
- `src/worker.js` — Worker entrypoint that routes API requests and serves the static asset binding.
- `functions/api/proxy.js` — shared handler for `/api/proxy?url=...`, including URL validation, redirect checks, MIME checks, and response-size limits.
- `functions/api/tessdata/[lang].js` — shared handler for `/api/tessdata/<language>.traineddata.gz`.
- `src/utils/assetProxy.js` — browser helpers for same-origin external asset loading.
- `scripts/prepare-public.mjs` and `scripts/copy-vendor-dependencies.mjs` — prepare the static folders and copy pinned browser builds from `node_modules` into `public/vendor`.
- `src/tailwind.css` + `tailwind.config.cjs` — compile the current Tailwind utility classes.
- `wrangler.jsonc` — Worker name, entrypoint, static asset directory, and API routing configuration.

## 1. Requirements

Use Node.js 20 or newer and npm 10 or newer. The production editor and document processing run in each visitor's browser. Node/npm are used to install dependencies and prepare the static files.

## 2. Install and build

```bash
npm install
npm run build
```

The build copies pinned browser libraries into `public/vendor` and compiles Tailwind CSS. Keep `node_modules` until the build finishes.

## 3. Test locally

```bash
npm run dev
```

Open `http://localhost:17675`. Wrangler runs the Worker and its Static Assets configuration locally. The `/api/*` routes are sent to the Worker; ordinary files are served from `public`.

## 4. Deploy to the existing Cloudflare Worker

This repository targets a **Worker**, not a Pages project. The Worker name is configured as `page-craft-pro` in `wrangler.jsonc`.

For a Cloudflare Workers Git build, use:

| Setting | Value |
|---|---|
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Root directory | `/` |
| Worker name | `page-craft-pro` |

Do not use `wrangler pages deploy`, `wrangler pages dev`, or `wrangler preview` for this Worker deployment.

For a local terminal deployment:

```bash
npx wrangler login
npm run deploy
```

The deploy script builds the app and then runs `wrangler deploy`. Cloudflare will publish the Worker and the contents of `public` together.

## 5. API routing

The Worker routes:

- `/api/proxy` to `functions/api/proxy.js`.
- `/api/tessdata/<language>.traineddata.gz` to `functions/api/tessdata/[lang].js`.
- Unknown `/api/*` paths return a 404.
- Other requests are served through the `ASSETS` binding.

The handlers are reused directly so their existing validation, CORS, caching, and response behavior are retained. The `run_worker_first` setting is limited to `/api/*`, allowing normal static files to be served directly by Cloudflare's asset layer.

## 6. Where to edit PageCraft

- Main app UI, editor behavior, menus, and document features: `public/index.html`.
- Worker routing: `src/worker.js`.
- Asset URL routing and browser helpers: `src/utils/assetProxy.js`.
- External asset proxy rules: `functions/api/proxy.js`.
- OCR language data route: `functions/api/tessdata/[lang].js`.
- Browser dependency versions and scripts: `package.json`.
- Dependency copy paths: `scripts/copy-vendor-dependencies.mjs`.
- Tailwind build configuration: `src/tailwind.css` and `tailwind.config.cjs`.
- Cloudflare deployment configuration: `wrangler.jsonc`.

After editing the app or dependency versions, run `npm run build`. Run `npm run dev` to test locally before deploying.

### Updating an app feature safely

1. Make a commit before changing code.
2. Find the relevant feature in `public/index.html`.
3. Change only the relevant handler or style rule; avoid replacing the entire application with a partial snippet.
4. Run `npm run build` and `npm run check`.
5. Test on a phone-sized viewport and desktop, including the affected import/edit/export workflow.
6. Deploy only after the checks pass.

## 7. Proxy behavior and security notes

The asset proxy:

- accepts only `GET`, `HEAD`, and CORS preflight `OPTIONS`;
- accepts only HTTP(S), rejects URL credentials, non-standard ports, IP-literal hosts, local/private-looking hostnames, and common internal suffixes;
- manually validates each redirect hop, with a maximum of three redirects;
- only returns image, font, CSS, WebAssembly, and generic binary asset MIME types;
- enforces a 25 MiB maximum response size;
- does not forward browser cookies or authorization headers to remote asset hosts;
- returns cache headers so Cloudflare can cache repeat requests.

`ASSET_PROXY_ALLOWED_HOSTS` is an optional comma-separated Worker environment variable. Set it in the Worker settings to restrict the proxy to selected hostnames, including their subdomains. Leave it unset only when users need assets from arbitrary public websites.

A public arbitrary-URL proxy cannot be guaranteed abuse-proof. Hostname checks block obvious private/local destinations, but a strict hostname allowlist and Cloudflare rate-limiting rules are recommended for a heavily used public service.

The proxy cannot make an unavailable or access-controlled third-party URL work. Some remote sites block automated fetches, hotlinking, or downloads. In those cases users should upload the asset directly.

## 8. Compatibility and limits

- Cloudflare serves the Worker and static assets from its edge network.
- The editor and document processing run in each user's browser. The asset proxy does not upload the user's whole document for editing.
- Large presentations, scans, OCR language packs, and image exports still depend on the user's device memory, browser support, source file complexity, and external asset availability.
- Tesseract language data is loaded lazily through `/api/tessdata/<language>`. The ONNX handwriting model is loaded only when that feature is used.

## 9. Quick checks after deployment

- `/` — PageCraft application.
- `/api/proxy` — should return a JSON error explaining that the `url` parameter is missing. This confirms the route exists.
- `/api/tessdata/eng.traineddata.gz` — should return OCR language data; this is a large download and is normally requested only when OCR is used.

Then test PDF, DOCX, PPTX, workbook imports, external image insertion, and exports. Also check the browser console for failed `/vendor/` requests.
