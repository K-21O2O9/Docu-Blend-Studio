# Docu Blend Studio — Third-Party Software and Asset Notices

**Important status clarification:** This is an inventory and notice collection, not legal clearance or permission from rights holders. Package metadata and copied licence text do not prove provenance, satisfy every condition, or authorise uses outside the licence. Review each distributed asset, model, font, CDN fallback and exact release build. See LEGAL_RELEASE_CHECKLIST.md and RELEASE_BLOCKERS.md.

**Status: package-notice inventory; not legal clearance.** The collected npm inventory records 219 installed package instances, including nested transitive dependencies. Collected texts and evidence must still be checked against the exact release build and all applicable licence conditions. Where a publisher shipped no licence file, the text was recovered from the publisher's own repository or, when none exists, composed from the declared licence plus the canonical SPDX text, with the source URL and hash recorded. Per-package hashes, versions and npm integrity matches are in `LICENSES_VERIFIED.md` and on the **Licence Verification** page (`/license-proof.html`).

This is evidence, not a legal opinion. It does not replace reading the licence text that governs each component.

## How the register is produced and re-checked

```bash
npm ci
node scripts/verify-licenses.mjs          # registry + hash verification
node scripts/verify-licenses.mjs --fetch-missing   # refresh upstream/SPDX texts
npm run build                             # regenerate licence pages
```

`scripts/verify-licenses.mjs` checks, for every installed package: the version, the declared licence, the lockfile integrity hash against the hash npm publishes for that exact version, the SHA-256 of every collected licence file, and whether the code is shipped to users or build-time only. Non-npm assets are registered in `licenses/non-npm-assets.json` with an upstream proof URL and a file hash.

Current result: **219 package instances, 219 integrity-matched, 219 with a licence text, 0 missing, 0 registry failures.** Of the 11 packages that publish no licence file, 3 recovered a real upstream licence file and 8 use the SPDX text with an explicit provenance note.

## Direct dependencies declared in package.json

| Component | Version | Licence | Upstream |
|---|---:|---|---|
| @fortawesome/fontawesome-free | 6.4.0 | MIT (code), CC-BY-4.0 (icons), OFL-1.1 (fonts) | https://github.com/FortAwesome/Font-Awesome |
| downloadjs | 1.4.7 | MIT | https://github.com/rndme/download |
| fabric | 5.3.0 | MIT | https://github.com/fabricjs/fabric.js |
| jszip | 3.10.1 | MIT OR GPL-3.0-or-later (MIT option used) | https://github.com/Stuk/jszip |
| mammoth | 1.8.0 | BSD-2-Clause | https://github.com/mwilliamson/mammoth.js |
| onnxruntime-web | 1.31.1 | MIT (bundle also contains Apache-2.0 code) | https://github.com/microsoft/onnxruntime |
| pdf-lib | 1.17.1 | MIT | https://github.com/Hopding/pdf-lib |
| pdfjs-dist | 3.11.174 | Apache-2.0 | https://github.com/mozilla/pdf.js |
| pptxgenjs | 4.0.0 | MIT | https://github.com/gitbrent/PptxGenJS |
| tesseract.js | 5.1.1 | Apache-2.0 | https://github.com/naptha/tesseract.js |
| tesseract.js-core | 5.1.1 | Apache-2.0 | https://github.com/naptha/tesseract.js-core |
| utif | 3.1.0 | MIT | https://github.com/photopea/UTIF.js |
| xlsx | 0.18.5 | Apache-2.0 (npm release) | https://github.com/SheetJS/sheetjs |
| tailwindcss (dev) | 3.4.17 | MIT | https://github.com/tailwindlabs/tailwindcss |

## Non-npm assets

| Asset | Licence | Distribution | Rights holder | Proof |
|---|---|---|---|---|
| Font Awesome Free icons | CC-BY-4.0 | Shipped (`public/vendor/fontawesome`) | Fonticons, Inc. | https://creativecommons.org/licenses/by/4.0/ |
| Font Awesome Free webfonts | OFL-1.1 | Shipped (`public/vendor/fontawesome`) | Fonticons, Inc. | https://openfontlicense.org/ |
| Inter, JetBrains Mono, Space Grotesk, Plus Jakarta Sans, Dancing Script, Caveat, Patrick Hand, Indie Flower, Kalam | OFL-1.1 (each family) | Runtime, Google Fonts | The respective Project Authors | Google Fonts `METADATA.pb` (`license: "OFL"` per family) |
| Tesseract OCR language data | Apache-2.0 | Fetched on demand | Tesseract OCR contributors | https://github.com/tesseract-ocr/tessdata_fast/blob/main/LICENSE |
| AccuScan `model.onnx` | MIT | Fetched on demand | Shashank Yadav (2026) | https://github.com/shashank11yadav/AccuScan/blob/main/LICENSE |
| PaddleOCR.js + PP-OCR models | Apache-2.0 | Fetched on demand | PaddlePaddle Authors | https://github.com/PaddlePaddle/PaddleOCR/blob/main/LICENSE |
| CDN fallbacks (jsDelivr, cdnjs, unpkg) | Same as bundled package | Not redistributed | Respective authors | package records |

### Attribution wording published with the app

- **Font Awesome Free** — icons by Fonticons, Inc., licensed under CC BY 4.0; font software under SIL OFL 1.1; code under MIT. Icons are used unmodified.
- **Apache-2.0 components** — the full licence text is reproduced with the installed package notices.
- **OFL-1.1 fonts** — not sold separately; no Reserved Font Name is claimed by Docu Blend Studio.

## Obligations that still apply to a distributor

1. Ship the licence texts and copyright notices with any build you distribute — `public/third-party-licenses/` contains the collected texts and is published at `/third-party-licenses.html`.
2. Keep the Font Awesome CC-BY-4.0 attribution visible where the icons appear.
3. Mark any modified Apache-2.0 file as changed.
4. Do not rely on `package.json` metadata alone; it is recorded here only to show what the publisher declared.
5. Re-run the verification whenever a dependency, CDN URL or model URL changes.
6. Assets fetched at runtime (fonts, OCR data, models) are not redistributed by this repository; if a build caches and re-serves them, the same notices apply.

## Authoritative licence references

- SPDX licence list: https://spdx.org/licenses/
- Apache License 2.0: https://www.apache.org/licenses/LICENSE-2.0
- MIT licence: https://opensource.org/license/mit
- GNU GPL v3: https://www.gnu.org/licenses/gpl-3.0.html
- Creative Commons Attribution 4.0: https://creativecommons.org/licenses/by/4.0/
- SIL Open Font License 1.1: https://openfontlicense.org/

Do not copy a generic licence text and claim it covers all components. The licence text that ships with each component governs that component.
