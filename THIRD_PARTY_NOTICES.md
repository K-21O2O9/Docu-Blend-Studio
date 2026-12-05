# PageCraft — Third-Party Software and Asset Notices

**Inventory status: preliminary direct-dependency register plus automated package-notice collection; NOT a completed software bill of materials (SBOM).**  
Reviewed against the repository's package.json and application source. Versions below are the versions pinned in package.json, unless an application fallback is separately noted.

PageCraft's proprietary notice does not apply to these components. Their original authors retain their rights. Each component is governed by its own licence. Before distributing a production build, inspect the exact package tarballs and bundled assets, retain the complete licence texts and copyright notices required by each licence, and audit all transitive dependencies.

## Direct dependencies declared in package.json

| Component | Declared version | Licence identifier / status | Upstream |
|---|---:|---|---|
| @fortawesome/fontawesome-free | 6.4.0 | Separate MIT, CC-BY-4.0 and OFL-1.1 terms for code, icons and fonts; verify exact notices | https://github.com/FortAwesome/Font-Awesome |
| downloadjs | 1.4.7 | MIT (verify exact package notice) | https://github.com/rndme/download |
| fabric | 5.3.0 | MIT (verify exact package notice) | https://github.com/fabricjs/fabric.js |
| jszip | 3.10.1 | MIT OR GPL-3.0-or-later; choose and comply with one permitted option | https://github.com/Stuk/jszip |
| mammoth | 1.8.0 | BSD-2-Clause (verify exact package notice) | https://github.com/mwilliamson/mammoth.js |
| onnxruntime-web | 1.31.1 | MIT (verify exact package notice and bundled runtime notices) | https://github.com/microsoft/onnxruntime |
| pdf-lib | 1.17.1 | MIT (verify exact package notice) | https://github.com/Hopding/pdf-lib |
| pdfjs-dist | 3.11.174 | Apache-2.0 (verify exact release notices and bundled notices) | https://github.com/mozilla/pdf.js |
| pptxgenjs | 4.0.0 | MIT (verify exact package notice and bundled dependency notices) | https://github.com/gitbrent/PptxGenJS |
| tesseract.js | 5.1.1 | Apache-2.0 (verify exact package notice) | https://github.com/naptha/tesseract.js |
| tesseract.js-core | 5.1.1 | Apache-2.0 (verify exact package notice) | https://github.com/naptha/tesseract.js-core |
| utif | 3.1.0 | MIT (verify exact package notice and dependency notices) | https://github.com/photopea/UTIF.js |
| xlsx | 0.18.5 | Apache-2.0 per npm package metadata for this release; verify exact tarball and any separate SheetJS terms | https://github.com/SheetJS/sheetjs |
| tailwindcss (dev dependency) | 3.4.17 | MIT (verify exact package notice) | https://github.com/tailwindlabs/tailwindcss |

This table is an initial inventory, not a legal certification. Licence metadata can change between versions and a package may include separately licensed fonts, icons, models or other assets. The licence file shipped with the exact package version is the controlling source.

## Runtime fallback discrepancy to resolve

The main public/index.html references a CDN fallback for fabric@5.3.1, while package.json declares fabric@5.3.0. These versions must be reconciled and the actual runtime version recorded. Do not assume the package pin and browser fallback are identical.

The application also references Google Fonts and jsDelivr fallback URLs. Record the exact font families, font files, library versions and applicable upstream terms used by the deployed build.

## OCR language data and models

The OCR endpoint retrieves .traineddata.gz language packs from https://tessdata.projectnaptha.com/4.0.0/. These language-data files are not the same thing as the Tesseract.js source package. Confirm and preserve the licence and attribution information for every language pack distributed or cached by the production service.

If ONNX models or other model files are added, record each model's source, version, licence, attribution and any usage restrictions separately.

## Automated licence collection

The build runs `scripts/collect-third-party-licenses.mjs` after copying browser dependencies. It scans the installed `node_modules` tree, including nested/transitive packages, records each package's declared licence metadata, copies root-level LICENSE/LICENCE/COPYING/NOTICE files into `public/third-party-licenses/`, and generates `THIRD_PARTY_LICENSES.md` and `public/third-party-licenses.html`. Packages with no detected root-level notice are flagged for manual review. This is a best-effort collection tool, not a legal interpretation or proof that every embedded asset is cleared. Run `npm install` and `npm run build` to generate the current report. The report can only be reproducible once package-lock.json is committed.

## Required release work

1. Generate and commit package-lock.json; the repository reviewed did not contain one. Use npm ci for reproducible builds.
2. Run `npm run build` and review the generated `THIRD_PARTY_LICENSES.md` and `public/third-party-licenses.html`; manually resolve every package with a missing notice.
2. Generate a complete direct and transitive SBOM, for example in SPDX or CycloneDX format, from the exact release build.
3. Inspect each installed package's LICENSE, COPYING, NOTICE and asset-specific notices.
4. Include the required full licence texts and copyright notices in the distributed source and/or product notice page as required by each licence.
5. Check Apache-2.0 notice, attribution and patent provisions where applicable.
6. Check CC-BY attribution and modification notices for Font Awesome icons; check OFL requirements for redistributed font files.
7. Check the selected JSZip licence option and ensure the distribution is consistent with it.
8. Audit fonts, icons, sample documents, images, OCR language packs, models and CDN-delivered files—not only npm dependencies.
9. Re-run the audit whenever dependencies or CDN URLs change.

## Authoritative licence references

- SPDX licence list: https://spdx.org/licenses/
- Apache License 2.0: https://www.apache.org/licenses/LICENSE-2.0
- MIT licence reference: https://opensource.org/license/mit
- GNU GPL v3: https://www.gnu.org/licenses/gpl-3.0.html
- Creative Commons Attribution 4.0: https://creativecommons.org/licenses/by/4.0/
- SIL Open Font License 1.1: https://openfontlicense.org/

Do not copy a generic licence text and claim it covers all components. Preserve the actual copyright holders' notices from the exact package releases.
