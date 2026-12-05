# PageCraft — Source Edition

PageCraft is a browser-based, adaptive document workspace for editing and working with documents, PDFs, spreadsheets, presentations, code and images. The repository includes a local Node.js runtime and API handlers for asset retrieval and OCR language data.

> **Project status:** Source Edition. Review the legal, privacy, security and third-party licensing documents before deploying or distributing a production build. These draft documents do not certify legal compliance.

## Requirements
- Node.js 20 or newer
- npm 10 or newer

## Run locally

    npm install
    npm run dev

Open http://localhost:3000. The development command builds browser vendor assets and the Tailwind stylesheet, then starts the included Node.js server.

For an already-built project:

    npm start

Set a different port with the PORT environment variable if needed.

## Build and checks

    npm run build
    npm run licenses
    npm run check

Use a committed package-lock.json and npm ci for reproducible release builds. A lockfile was not present in the repository when these legal documents were prepared; generate and commit it before treating the dependency inventory as complete.

## Project layout
- public/index.html — main PageCraft application.
- public/editor.html — document scanning interface.
- public/vendor/ — generated browser libraries.
- src/tailwind.css and tailwind.config.cjs — Tailwind source and configuration.
- src/utils/assetProxy.js — browser-side asset proxy helper.
- functions/api/proxy.js — external asset proxy handler.
- functions/api/proxy-image.js — image-only proxy wrapper.
- functions/api/tessdata/[lang].js — OCR language-pack handler.
- server.mjs — local Node.js HTTP server.
- scripts/ — build preparation, dependency copying and project checks.

## Network and privacy notes

Editing and document processing are designed to run in the browser. This does not mean the entire application is offline or that no information is sent over the network. The reviewed source includes same-origin API routes for external asset/image retrieval; an OCR endpoint fetching language packs from tessdata.projectnaptha.com; Google Fonts routed through the asset proxy; and CDN fallback URLs for some browser libraries.

The asset proxy receives a target URL and makes an upstream request. Hosting providers may also process request metadata and security logs. Review PRIVACY.md and the actual production network trace before making privacy claims.

## Proxy configuration

The asset proxy supports ASSET_PROXY_ALLOWED_HOSTS (comma-separated). Configure a strict allowlist in production. Hostname validation alone is not a substitute for DNS-level private-address protection, rate limiting and abuse controls.

## Project contact and publisher identity

Public project attribution: **K210209** (individual creator using a project handle; not a registered company or business). Public contact: **k210209.studios@gmail.com**. The handle is not necessarily the creator's full legal name and must not be presented as a registered legal entity. Confirm any mandatory identity/address disclosure and legal capacity requirements with an adult/guardian and qualified Mauritius counsel before public launch.

## Legal and compliance documents
- Proprietary software notice: LICENSE
- Terms and Conditions: TERMS.md and [public Terms page](/terms.html)
- Privacy Policy: PRIVACY.md and [public Privacy page](/privacy.html)
- Third-party notices: THIRD_PARTY_NOTICES.md and [public notices page](/third-party-notices.html)
- Generated installed dependency licence texts: THIRD_PARTY_LICENSES.md and [public licence page](/third-party-licenses.html), generated during `npm run build`
- Copyright and ownership: COPYRIGHT.md
- Acceptable Use Policy: ACCEPTABLE_USE.md
- Security Policy: SECURITY.md
- Legal release checklist: LEGAL_RELEASE_CHECKLIST.md

**Legal warning:** Legal documents contain placeholders that must be completed by the actual rights holder/operator. They are drafts, not a legal opinion. The proprietary notice covers only original PageCraft materials and does not replace third-party licences. The build now runs `scripts/collect-third-party-licenses.mjs` to collect package-provided licence and notice texts from all installed npm package instances, including nested dependencies. It writes `THIRD_PARTY_LICENSES.md`, `public/third-party-licenses.html` and individual notice files under `public/third-party-licenses/`. Packages with no detected root-level notice are flagged for manual review. External fonts, icons, OCR data, model files, CDN assets and embedded subcomponents still require separate review. Complete the SBOM and licence audit before distributing generated vendor assets.

## Hosting
This repository includes a local Node.js server and API handlers. Hosting-provider deployment configuration is separate and must be reviewed for provider logging, retention, region, security and data-processing terms.

## Compatibility and limitations
Large documents, OCR and exports depend on browser support, device memory, available storage and network conditions. Preserve an original copy of important files and verify exports before relying on them.
