# Docu Blend Studio

Docu Blend Studio is a browser-based document workspace for editing and working with documents, PDFs, spreadsheets, presentations, code and images. This repository includes a local Node.js runtime and API handlers for external asset retrieval, OCR language data and the Studio cloud library.

> **Release status:** This repository is under legal, privacy, licensing and security review. The documents in this repository are operational notices and draft terms, not legal advice, proof of ownership, regulatory registration or a compliance certificate. Do not treat a successful build as launch clearance.

## Free-service position

As at 8 December 2026, Docu Blend Studio and K2-X are intended to be offered with no user fee, subscription, paid feature or advertising. This statement describes the current model; it is not a guarantee that the services will operate forever or that infrastructure will be unlimited. Any future material change must be communicated clearly and handled in accordance with applicable law.

## Requirements and local run

- Node.js 20 or newer
- npm 10 or newer

```bash
npm ci
npm run dev
```

Open http://localhost:3000. The development command builds browser vendor assets and the Tailwind stylesheet, then starts the included Node.js server.

For an already-built project:

```bash
npm start
```

## Build and checks

```bash
npm ci
npm run build
npm run licenses
npm run licenses:verify
npm run check
```

Use the committed `package-lock.json` and `npm ci` for reproducible builds. Keep the lockfile in sync with `package.json`. Re-run the package and non-npm asset review whenever a dependency, model, font, CDN URL or bundled asset changes.

## Project layout

- `public/index.html` — main Docu Blend Studio application.
- `public/editor.html` — document-scanning interface.
- `public/vendor/` — generated browser libraries.
- `src/tailwind.css` and `tailwind.config.cjs` — Tailwind source and configuration.
- `src/utils/assetProxy.js` — browser-side asset proxy helper.
- `functions/api/proxy.js` — external asset proxy handler.
- `functions/api/proxy-image.js` — image-only proxy wrapper.
- `functions/api/tessdata/[lang].js` — OCR language-pack handler.
- `functions/api/backblaze.js` — authenticated Studio cloud-library API.
- `server.mjs` — local Node.js HTTP server.
- `scripts/` — build preparation, dependency collection, licence verification and tests.

## Data handling and network behaviour

Document editing and many document-processing operations run in the browser. This does not mean the whole application is offline or that no data leaves the device. The source includes:

- Supabase Auth for Studio account authentication and Supabase database records for cloud-file metadata, folders and Terms acceptance.
- Backblaze B2 for cloud-file object contents. Objects are stored under account-specific paths by the application. The live bucket's privacy settings, credentials and retention configuration still require independent production verification.
- Render hosting for the deployed application and API runtime.
- External font, CDN, OCR language-data and OCR/model hosts. The browser may request assets from Google Fonts, the pinned PaddleOCR.js 0.4.2 jsDelivr module, Tesseract language data, the pinned AccuScan model and PaddleOCR model hosting, depending on the feature used. Ordinary application libraries and embedded PDF Editor libraries load from local vendor files.
- K2-X may send prompts and document content to the AI provider the user selects. The default WebLLM workflow is designed to run in the browser; a selected server AI provider processes submitted content on that provider's infrastructure. K2-X's policy describes the relevant possibilities.

Cloud files are currently documented as expiring seven days after upload. The account interface has a 50 MiB per-account default allocation and a 50 MiB per-file maximum; quotas and actual scheduled cleanup must be checked in the deployed service before relying on them. Keep independent copies of important documents.

## External asset proxy — production configuration required

The asset proxy now **fails closed** when no host allowlist is configured. Set `ASSET_PROXY_ALLOWED_HOSTS` in the hosting environment to a comma-separated list of exact hostnames required by the features you actually deploy. The source currently references these external asset hosts:

```text
fonts.googleapis.com,fonts.gstatic.com,cdn.jsdelivr.net,raw.githubusercontent.com,paddle-model-ecology.bj.bcebos.com,huggingface.co
```

Only add a host after checking why the application needs it. The allowlist uses exact hostname matching, not wildcard subdomains. User-supplied URLs on other hosts will be rejected by the proxy. Do not add broad wildcards to make those requests work.

The proxy also checks redirect targets, protocols, destination ports, response MIME types and response size. This is a meaningful reduction in SSRF exposure, but the edge runtime does not pin a validated DNS answer to the actual socket. Therefore this change is **not a guarantee against DNS rebinding or a substitute for an egress proxy with DNS/IP validation**. Apply platform-level rate limits/WAF rules and obtain a production security test before public beta. The proxy is not an authentication system.

Same-origin application requests do not need CORS. Cross-origin use is denied unless an exact origin is separately configured in `ASSET_PROXY_ALLOWED_ORIGINS`.

## Legal and compliance documents

- Proprietary rights notice: `LICENSE`
- Copyright and ownership record: `COPYRIGHT.md`
- Terms and Conditions: `TERMS.md` and [public Terms page](/terms.html)
- Privacy Policy: `PRIVACY.md` and [public Privacy page](/privacy.html)
- Acceptable Use Policy: `ACCEPTABLE_USE.md`
- Security reporting and deployment policy: `SECURITY.md`
- Third-party software and non-npm asset notices: `THIRD_PARTY_NOTICES.md`
- Generated installed package licence texts: `THIRD_PARTY_LICENSES.md` and [public licence page](/third-party-licenses.html), generated during `npm run build`
- Licence verification register: `LICENSES_VERIFIED.md`, `licenses/proof-manifest.json` and [public verification page](/license-proof.html`)
- Non-npm asset register: `licenses/non-npm-assets.json`
- Shared stylesheet for static legal pages: `public/legal.css`
- Public release gate: `LEGAL_RELEASE_CHECKLIST.md`

**Important:** a licence notice does not prove that the person publishing it owns every original file. The proprietary notice applies only to original material that its lawful owner has authority to license. Third-party libraries, fonts, icons, models and OCR data are governed by their own licences. The exact distributed build and all runtime assets require review.

## Publisher identity

Public project attribution: **K210209 Studios**. Public contact: **k210209.studios@gmail.com**. This attribution does not, by itself, identify a registered company or establish the natural person's full legal identity. Do not treat the project handle as a company registration, DPO registration or trademark registration. The publisher must confirm any identity, address and legal-capacity disclosures required in the places where the service is offered.

## Hosting and limitations

Hosting-provider deployment settings are separate from this repository. Review provider logging, regions, backups, access controls, retention, security and data-processing terms. Large documents, OCR and exports also depend on browser support, device memory, available storage and network conditions. Keep originals and verify important exports.


## Legal, privacy and release status

- [Terms and Conditions](public/terms.html)
- [Privacy Policy](public/privacy.html)
- [Third-party software and asset notices](public/third-party-notices.html)
- [Security Policy](SECURITY.md)
- [Deployment security configuration](DEPLOYMENT_SECURITY.md)
- [Supabase production security audit](SUPABASE_AUDIT.md)
- [Public release checklist](LEGAL_RELEASE_CHECKLIST.md)
- [Outstanding release blockers](RELEASE_BLOCKERS.md)
- [Cross-app account deletion runbook](ACCOUNT_DELETION_RUNBOOK.md)

These documents are working notices and engineering records, not a legal opinion, permission from third-party rights holders, security certification or confirmation of every live production setting. The current service model is free, without subscriptions, paid features or advertising. Public release remains blocked until the external legal, licensing and production checks are completed.

Trademark availability has not been verified. See [TRADEMARK_CLEARANCE.md](TRADEMARK_CLEARANCE.md) before adopting or registering the Studio marks.

Data-protection readiness and official Mauritius DPO actions: [DATA_PROTECTION_MAURITIUS.md](DATA_PROTECTION_MAURITIUS.md).
