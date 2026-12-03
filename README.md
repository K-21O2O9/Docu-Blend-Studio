# PageCraft on Cloudflare Pages

This project packages the uploaded PageCraft `index.html` as a **single-page browser application** with Cloudflare Pages Functions. It is not a React/Vite migration: the original HTML editor and its existing features remain in place.

## What is included

- `public/index.html` — your uploaded PageCraft app, updated to prefer local browser libraries and same-origin asset URLs.
- `functions/api/proxy.js` — `/api/proxy?url=...`, for remote image, SVG, stylesheet, font, and model assets.
- `functions/api/tessdata/[lang].js` — `/api/tessdata/eng` and other language pack paths, served from a fixed OCR data origin.
- `src/utils/assetProxy.js` — `toProxiedUrl()`, `urlToBase64()`, and `inlineCssFonts()` browser helpers.
- `scripts/prepare-public.mjs` and `scripts/copy-vendor-dependencies.mjs` — prepare the static folders and copy pinned browser builds from `node_modules` into `public/vendor` at build time.
- `src/tailwind.css` + `tailwind.config.cjs` — compiles the current Tailwind utility classes into a local CSS file.
- `wrangler.toml` — Pages output directory and compatibility settings.

## 1. Requirements

Use a computer with Node.js 20 or newer and npm 10 or newer. The site itself does **not** run a Node server in production. Node/npm are only used to install and prepare the browser libraries and Wrangler during development/build.

## 2. Install and prepare dependencies

Open a terminal in this project folder and run:

```bash
npm install
npm run build
```

The build step downloads/copies the pinned browser libraries into `public/vendor`. This also compiles Tailwind locally. Do not delete `node_modules` until the build finishes.

## 3. Test locally with the real Pages Function

```bash
npm run dev
```

Open `http://localhost:17675`. Wrangler serves the static site and the `functions/` API together, so `/api/proxy` works locally as it will after deployment. From another device on the same Wi-Fi, use the computer's LAN IP with port `17675` (for example `http://192.168.1.20:17675`). Your firewall must allow that port.

The old command `wrangler pages dev --port 17675 -- npm run dev` is not the right setup for this plain HTML project. This project serves `./public` directly through `wrangler pages dev`.

## 4. Deploy using the Cloudflare dashboard (recommended)

1. Create a private or public Git repository and upload the **contents** of this folder.
2. In Cloudflare, open **Workers & Pages → Create application → Pages → Connect to Git**.
3. Select the repository and set:
   - Framework preset: **None**
   - Build command: `npm run build`
   - Build output directory: `public`
   - Root directory: `/` (the project root)
4. Deploy. The `/functions` directory must stay at the project root, not inside `public`.
5. After the first deployment works, add your custom domain in the Pages project's **Custom domains** section.

Cloudflare's Git build will install the dependencies declared in `package.json`, run the build command, then publish `public`. The Functions directory is compiled separately by Pages.

## 5. Deploy from a terminal instead

First authenticate and create the Pages project once:

```bash
npx wrangler login
npx wrangler pages project create pagecraft --production-branch main
```

Then deploy:

```bash
npm run deploy
```

If you named the Pages project something other than `pagecraft`, edit the `--project-name` value in `package.json` first.

## 6. Where to edit PageCraft

- Main app UI, editor behavior, menus, and document features: `public/index.html`.
- Asset URL routing and base64/font helpers: `src/utils/assetProxy.js`.
- Server-side proxy rules, response types, limits, caching, redirects: `functions/api/proxy.js`.
- OCR language download route: `functions/api/tessdata/[lang].js`.
- Browser dependency versions: `package.json`.
- Dependency copy paths: `scripts/copy-vendor-dependencies.mjs`.
- Responsive/utility CSS build configuration: `src/tailwind.css` and `tailwind.config.cjs`.

After editing `public/index.html` or dependency versions, run `npm run build` before testing/deploying. `npm run dev` does this automatically.

### Updating an app feature safely

1. Make a copy/commit before changing code.
2. Search `public/index.html` for the label or function name of the feature.
3. Change only the specific handler or style rule involved; avoid replacing the entire file with a partial snippet.
4. Run `npm run build`, then `npm run dev`.
5. Test on a phone-sized viewport and desktop, and test the file format/export you changed.
6. Commit and deploy only after the local Pages Function and editor both work.

## 7. Proxy behavior and security notes

The asset proxy:

- accepts only `GET`, `HEAD`, and CORS preflight `OPTIONS`;
- accepts only HTTP(S), rejects URL credentials, non-standard ports, IP-literal hosts, local/private-looking hostnames, and common internal suffixes;
- manually validates each redirect hop (maximum three) rather than blindly following redirects;
- only returns image, font, CSS, WebAssembly, and generic binary asset MIME types;
- enforces a 25 MiB maximum response size;
- does not forward browser cookies or authorization headers to the remote asset host;
- returns cache headers so Cloudflare can cache repeat requests at the edge.

`ASSET_PROXY_ALLOWED_HOSTS` is an optional comma-separated environment variable. Set it in Cloudflare Pages → Settings → Variables and Secrets to restrict the proxy to selected hostnames (including their subdomains). Leave it unset only when users need to load assets from arbitrary public websites.

Important: no public arbitrary-URL proxy can be guaranteed abuse-proof. Hostname checks block obvious private/local destinations, but a strict hostname allowlist and Cloudflare WAF/rate-limiting rules are recommended for a heavily used public service. Add only asset hosts you trust if you can use an allowlist.

The proxy makes remote images readable from PageCraft's own origin, but it cannot make an unavailable or access-controlled third-party URL work. Some remote sites block automated fetches, hotlinking, or downloads. In those cases users should upload the image file directly.

## 8. Global compatibility and limits

- Cloudflare serves the Pages site and Functions from its edge network; users access the same HTTPS origin worldwide.
- The editor and document processing run in each user's browser. The asset proxy only fetches permitted external assets; it does not upload the user's whole document for editing.
- Large presentations, scans, OCR language packs, and image exports still depend on the user's device memory, browser support, source file complexity, and the availability of external asset hosts. No web app can guarantee identical behavior on every device/browser/network.
- The existing app's optional Google Fonts stylesheet is routed through `/api/proxy`; individual Google font binaries are still served from Google's font host. If you later want a fully offline font bundle, add local `@fontsource` packages and replace that stylesheet.
- Tesseract language data is loaded lazily through `/api/tessdata/<language>` and cached. The ONNX handwriting model is loaded only when that feature is used.

## 9. Quick checks after deployment

Open these in the deployed domain:

- `/` — PageCraft application.
- `/api/proxy` — should return a small JSON error explaining that `url` is missing (this confirms the route exists).
- `/api/tessdata/eng.traineddata.gz` — should return OCR language data (a large download); normally PageCraft requests it automatically only when OCR is used.

Then test: open a PDF, load a DOCX, open a PPTX with images, import a workbook, insert an external image, and export a document/presentation. Also check the browser console for failed `/vendor/` requests.
