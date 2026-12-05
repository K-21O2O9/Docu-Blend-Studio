# PageCraft — Third-Party JavaScript Licences

The complete report is generated from the installed npm dependency tree by `npm run build` using `scripts/collect-third-party-licenses.mjs`.

The generator copies package-provided LICENSE/LICENCE/COPYING/NOTICE files for direct and nested/transitive packages into `public/third-party-licenses/`, writes a full report here, and generates `public/third-party-licenses.html`.

The repository currently has no committed package-lock.json. Until one is generated and committed, the exact transitive dependency tree may vary between installs. Do not treat the report as complete until the release build has run from a lockfile and all missing notices are reviewed.

The generator does not clear separately licensed fonts, icons, OCR language packs, model files, CDN assets or subcomponents embedded within packages. Those require a separate review.
