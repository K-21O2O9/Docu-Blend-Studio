# Docu Blend Studio

Docu Blend Studio is a browser-based document workspace for working with documents, PDFs, spreadsheets, presentations, code and images. The project is published under the K210209 Studios name.

> **Release status:** This repository is not a legal or security certification. See [LEGAL_RELEASE_CHECKLIST.md](./LEGAL_RELEASE_CHECKLIST.md) and [RELEASE_BLOCKERS.md](./RELEASE_BLOCKERS.md). Do not treat the existence of policies, licence files or tests as proof that the live service is compliant.

## Requirements and local development
- Node.js 20 or newer
- npm 10 or newer

```bash
npm ci
npm run build
npm run check
npm start
```

Open http://localhost:3000. The development command builds browser vendor assets and Tailwind CSS before starting the included Node.js server.

## Build, tests and licence records
- `npm run build` builds the public assets and collects npm licence texts.
- `npm run check` runs the repository's syntax, integration and document-export checks.
- `npm run licenses` regenerates the third-party package licence collection.
- `npm run licenses:verify` refreshes the licence evidence register.

Use the committed `package-lock.json` and `npm ci` for reproducible installs. Rerun the licence review whenever dependencies, bundled vendor files, fonts, models, OCR data or CDN fallbacks change.

## Project layout
- `public/index.html` — main Docu Blend Studio application.
- `public/editor.html` — document scanning interface.
- `public/vendor/` — generated browser libraries.
- `src/tailwind.css` and `tailwind.config.cjs` — Tailwind source and configuration.
- `src/utils/assetProxy.js` — browser-side asset proxy helper.
- `functions/api/proxy.js` — external asset proxy handler.
- `functions/api/proxy-image.js` — image-only proxy wrapper.
- `functions/api/tessdata/[lang].js` — OCR language-pack handler.
- `functions/api/backblaze.js` — shared Backblaze B2 object-storage API.
- `server.mjs` — local Node.js HTTP server.
- `scripts/` — build preparation, dependency copying, licence collection and checks.

## Network, privacy and data-flow summary

“Browser-based” does not mean “offline”, “no data leaves the device” or “all processing is local”. Depending on the feature and deployment, the application can contact:

- **Supabase** for Studio authentication, account metadata, storage metadata, folders, quotas, terms acceptance and administrative API functions.
- **Backblaze B2** for the actual shared cloud-file objects.
- **Render** for application hosting and its associated request/operational logs.
- **External asset providers** such as Google Fonts and configured CDN hosts for fonts and browser libraries.
- **Tesseract language-data hosting** when an OCR language pack is requested.
- **K2-X services** when the user opens or uses the separate K2-X application; K2-X has its own Neon database and selected AI/research providers.

The cloud library currently displays a seven-day file-expiry period. Deletion depends on the deployed cleanup job and provider behaviour; users should download important work and keep independent backups. The expiry claim must be verified against the live cleanup configuration and object-version retention settings.

Review [PRIVACY.md](./PRIVACY.md) and the actual production network trace before making privacy claims. Do not submit sensitive or confidential documents to optional cloud AI providers unless you have authority and understand their terms.

## Asset-proxy deployment configuration

The asset proxy now fails closed unless `ASSET_PROXY_ALLOWED_HOSTS` is configured. Use a comma-separated list of exact hostnames that have been reviewed for the deployed application. Start with only the hosts that are actually required, for example:

```text
fonts.googleapis.com,fonts.gstatic.com,cdn.jsdelivr.net,cdnjs.cloudflare.com,unpkg.com
```

This is an example, not a claim that every listed hostname is required or that the production setting is already configured. Add other exact hosts only after tracing and reviewing their use. Redirects are rejected. The proxy does not replace platform-level egress restrictions, DNS/IP controls, request rate limits or abuse monitoring. The deployment must not be considered ready until these controls are configured and tested.

## Free access

The current Docu Blend Studio and K2-X offering is provided without user fees. There are no subscriptions, paid features or advertisements in the current offering. Hosting capacity, file-size limits and feature availability are finite; no unlimited storage, uninterrupted service or permanent cloud retention is promised.

## Publisher identity and contact

Public project attribution: **K210209 Studios**. Public contact: **k210209.studios@gmail.com**.

The project name and email address are public contact details, not proof of an incorporated business or a substitute for any natural-person identity disclosure required by law. The operator must confirm the correct legal identity, legal capacity, registration status and required public disclosures with a parent/guardian and qualified Mauritius adviser before accepting public users.

## Legal and licence documents
- Proprietary notice for original materials: [LICENSE](./LICENSE)
- Copyright and ownership record: [COPYRIGHT.md](./COPYRIGHT.md)
- Terms and Conditions: [TERMS.md](./TERMS.md) and [public Terms page](/terms.html)
- Privacy Policy: [PRIVACY.md](./PRIVACY.md) and [public Privacy page](/privacy.html)
- Acceptable Use Policy: [ACCEPTABLE_USE.md](./ACCEPTABLE_USE.md)
- Security Policy: [SECURITY.md](./SECURITY.md)
- Third-party package and asset notices: [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) and [public notices page](/third-party-notices.html)
- Generated package licence texts: `THIRD_PARTY_LICENSES.md` and [public licence page](/third-party-licenses.html)
- Licence evidence register: `LICENSES_VERIFIED.md`, `licenses/proof-manifest.json` and [public verification page](/license-proof.html)
- Non-npm assets: `licenses/non-npm-assets.json`
- Legal release checklist: [LEGAL_RELEASE_CHECKLIST.md](./LEGAL_RELEASE_CHECKLIST.md)
- Outstanding external approvals and production controls: [RELEASE_BLOCKERS.md](./RELEASE_BLOCKERS.md)

**Important:** The proprietary notice applies only to original material that the actual rights holder owns. Third-party components remain subject to their own licences. A dependency inventory is not a grant of permission, a legal opinion, or proof that all conditions are met.

## Hosting and limitations

Review the production provider configuration separately. Hosting-provider logs, regions, retention, backups, access controls, secrets, object-version retention, AI provider settings and the live database policies are not validated by a source-code build. Large documents, OCR and exports depend on browser support, device memory, available storage and network conditions. Keep an original copy of important work and verify exports before relying on them.
