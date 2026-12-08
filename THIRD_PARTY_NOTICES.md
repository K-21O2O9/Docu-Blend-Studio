# Third-Party Software and Asset Notices — Docu Blend Studio

**Review date:** 8 December 2026

This register describes third-party components identified in the repository. It is an inventory aid, not a licence grant, legal opinion, security audit or proof that every distributed asset is authorised.

## Package inventory

The repository's current generated package report records 219 installed npm package instances, each with a collected licence notice in the checked inventory. The verification scripts also compare versions, package integrity and hashes. Re-run the report against the exact release commit:

```bash
npm ci
npm run licenses
npm run licenses:verify
npm run build
```

The generated package reports should be included with distributed builds. Inspect all composite SPDX expressions and all files included in the actual release. A package manager's `license` field is evidence of a declared licence, not a substitute for reading the controlling licence.

## Direct dependencies declared in package.json

| Component | Version | Declared licence / notes |
|---|---:|---|
| @fortawesome/fontawesome-free | 6.4.0 | MIT code, CC BY 4.0 icons, OFL 1.1 fonts; each part has separate terms |
| downloadjs | 1.4.7 | MIT |
| fabric | 5.3.0 | MIT |
| jszip | 3.10.1 | MIT OR GPL-3.0-or-later; this project records its MIT option |
| mammoth | 1.8.0 | BSD-2-Clause |
| onnxruntime-web | 1.31.1 | MIT; verify notices for code included in distributed bundle |
| pdf-lib | 1.17.1 | MIT |
| pdfjs-dist | 3.11.174 | Apache-2.0 |
| pptxgenjs | 4.0.0 | MIT |
| tesseract.js | 5.1.1 | Apache-2.0 |
| tesseract.js-core | 5.1.1 | Apache-2.0 |
| utif | 3.1.0 | MIT |
| xlsx | 0.18.5 | Apache-2.0 |
| tailwindcss (build-time) | 3.4.17 | MIT |

Versions above must be compared with the lockfile and generated licence report before every release.

## Non-npm assets and runtime hosts

| Asset | Reported licence / terms | Notes |
|---|---|---|
| Font Awesome Free icons | CC BY 4.0 | Preserve attribution where required |
| Font Awesome Free webfonts | SIL OFL 1.1 | Preserve OFL text and reserved-font-name conditions |
| Font Awesome source code | MIT | Preserve copyright and permission notices |
| Inter, JetBrains Mono, Space Grotesk, Plus Jakarta Sans, Dancing Script, Caveat, Patrick Hand, Indie Flower and Kalam | OFL 1.1 as recorded in asset register | Verify the exact files/families and their upstream metadata |
| Tesseract OCR language data | Apache-2.0 as recorded | Fetched on demand; verify source/version and retain the licence |
| AccuScan model | MIT as recorded in asset register | Verify exact model file hash and upstream permission before shipping/caching |
| PaddleOCR.js and PP-OCR models | Apache-2.0 as recorded | Verify package and each model/checkpoint version separately |
| CDN fallbacks | Same licence as the exact referenced component | Exact CDN version must match package/asset register |

The application source references Google Fonts, jsDelivr, unpkg, cdnjs, GitHub raw content, Paddle model hosting and Hugging Face. A runtime URL is not itself proof of permission to redistribute or rehost what it serves. Re-check the current asset URLs and version hashes.

## Required licence conditions

1. Retain applicable copyright and licence texts with every distributed build.
2. Preserve Font Awesome attribution for CC BY icons; preserve OFL notices for fonts.
3. Preserve Apache-2.0 licence and NOTICE files, and mark modified files where that licence requires it.
4. Follow MIT/BSD notice-retention requirements.
5. Respect any non-commercial, attribution, model-use, redistribution, access or downstream terms attached to a specific model or asset.
6. Do not describe third-party assets as owned by K210209 Studios.
7. Obtain written permission from a rights holder when no applicable licence permits the intended use.
8. Audit the actual generated `public/vendor` output and runtime-downloaded models, not just `package.json`.

## Permission record

No individual rights-holder permission is claimed to have been obtained by this repository update. Where a model, icon, font, image or embedded HTML tool is not covered by a sufficient public licence, its use must be paused until permission is documented or the asset is replaced.

## References

- SPDX licence identifiers: https://spdx.org/licenses/
- Apache License 2.0: https://www.apache.org/licenses/LICENSE-2.0
- MIT: https://opensource.org/license/mit
- GNU GPLv3: https://www.gnu.org/licenses/gpl-3.0.html
- Creative Commons Attribution 4.0: https://creativecommons.org/licenses/by/4.0/
- SIL Open Font License: https://openfontlicense.org/
