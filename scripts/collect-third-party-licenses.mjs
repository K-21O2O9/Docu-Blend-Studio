import { readdir, readFile, mkdir, writeFile, copyFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const nodeModules = path.join(root, 'node_modules');
const fallbackRoot = path.join(root, 'licenses', 'fallback');
const outputDir = path.join(root, 'public', 'third-party-licenses');
const manifestFile = path.join(root, 'licenses', 'proof-manifest.json');

const packages = [];
const seen = new Set();

async function scanNodeModules(dir) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name === '.bin' || entry.name.startsWith('.')) continue;
    const entryPath = path.join(dir, entry.name);
    if (entry.name.startsWith('@')) {
      await scanNodeModules(entryPath);
      continue;
    }
    try {
      const manifest = JSON.parse(await readFile(path.join(entryPath, 'package.json'), 'utf8'));
      const key = String(manifest.name) + '@' + String(manifest.version) + ':' + entryPath;
      if (!seen.has(key)) {
        seen.add(key);
        packages.push({ dir: entryPath, manifest });
      }
    } catch {
      /* Not an npm package directory. */
    }
    await scanNodeModules(path.join(entryPath, 'node_modules'));
  }
}

function safeName(value) {
  return String(value).replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120) || 'package';
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}

async function listNotices(dir) {
  try {
    return (await readdir(dir, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && /^(licen[cs]e|copying|notice)(?:[._-].*)?$/i.test(entry.name))
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
}

/**
 * Packages whose code is shipped to users, derived from the vendor copy script so
 * the shipped set cannot drift from what is actually published in public/vendor.
 */
async function shippedPackageNames() {
  try {
    const script = await readFile(path.join(root, 'scripts', 'copy-vendor-dependencies.mjs'), 'utf8');
    const names = new Set();
    for (const match of script.matchAll(/node_modules\/((?:@[^/'"]+\/)?[^/'"]+)/g)) names.add(match[1]);
    return names;
  } catch {
    return new Set();
  }
}

/** Provenance recorded by verify-licenses.mjs for texts recovered from the publisher. */
async function fallbackProvenance() {
  try {
    return JSON.parse(await readFile(path.join(fallbackRoot, 'provenance.json'), 'utf8'));
  } catch {
    return {};
  }
}

/** Verification hashes, when the register has been generated. */
async function verificationIndex() {
  try {
    const manifest = JSON.parse(await readFile(manifestFile, 'utf8'));
    const index = new Map();
    for (const record of manifest.packages || []) index.set(record.name + '@' + record.version, record);
    return index;
  } catch {
    return new Map();
  }
}

await scanNodeModules(nodeModules);
packages.sort(
  (a, b) =>
    String(a.manifest.name).localeCompare(String(b.manifest.name)) ||
    String(a.manifest.version).localeCompare(String(b.manifest.version))
);

const shipped = await shippedPackageNames();
const provenance = await fallbackProvenance();
const verification = await verificationIndex();

await rm(outputDir, { recursive: true, force: true });
await mkdir(outputDir, { recursive: true });

const markdown = [
  '# Docu Blend Studio — Generated Third-Party JavaScript and Asset Licences',
  '',
  '> Generated from the exact installed node_modules tree during the build. Records installed packages, declared licence metadata and copies of the package-provided licence/notice text. Where a publisher shipped no licence file, the text recovered from the publisher repository by `scripts/verify-licenses.mjs` is used and labelled as an upstream copy.',
  '',
  'Generated: ' + new Date().toISOString(),
  'Installed package instances scanned: ' + packages.length,
  ''
];

const htmlRows = [];
const missing = [];
const upstream = [];

for (const item of packages) {
  const dir = item.dir;
  const manifest = item.manifest;
  const name = manifest.name || path.basename(dir);
  const version = manifest.version || 'unknown';
  const declared = typeof manifest.license === 'string'
    ? manifest.license
    : Array.isArray(manifest.licenses)
      ? manifest.licenses.map((entry) => (entry && entry.type) || 'unspecified').join(' OR ')
      : 'Not declared in package.json';

  const folderName = safeName(name + '-' + version);
  const target = path.join(outputDir, folderName);
  const copied = [];
  let sourceKind = 'package';

  let candidates = await listNotices(dir);
  if (!candidates.length) {
    candidates = await listNotices(path.join(fallbackRoot, folderName));
    if (candidates.length) sourceKind = 'upstream';
  }

  if (candidates.length) await mkdir(target, { recursive: true });

  for (const filename of candidates) {
    try {
      const noticeBase = sourceKind === 'upstream' ? path.join(fallbackRoot, folderName) : dir;
      const source = path.join(noticeBase, filename);
      const content = await readFile(source, 'utf8');
      await copyFile(source, path.join(target, filename));
      copied.push({
        filename,
        content,
        href: '/third-party-licenses/' + encodeURIComponent(folderName) + '/' + encodeURIComponent(filename)
      });
    } catch {
      /* Binary or unreadable notices are listed for manual review. */
    }
  }

  const record = verification.get(name + '@' + version);
  const distributed = shipped.has(name) || shipped.has(name.split('/').pop());
  const provenanceEntry = provenance[name + '@' + version] || {};
  const noticeLabel = copied.length
    ? (sourceKind === 'upstream'
      ? (provenanceEntry.kind === 'composed-spdx'
        ? 'SPDX TEXT SUPPLIED (publisher shipped no licence file)'
        : 'UPSTREAM COPY (publisher shipped no licence file)')
      : 'package')
    : 'NONE FOUND — manual review required';
  if (!copied.length) missing.push(name + '@' + version);
  else if (sourceKind === 'upstream') upstream.push(name + '@' + version);

  markdown.push(
    '## ' + name + '@' + version,
    '',
    '- Declared licence: ' + declared,
    '- Package homepage: ' + (manifest.homepage || 'Not declared'),
    '- Shipped to users: ' + (distributed ? 'yes (vendored into public/vendor)' : 'no (build-time only)'),
    '- Registry integrity match: ' + (record ? (record.integrityMatch ? 'yes' : 'not verified') : 'not recorded'),
    '- Licence/notice files copied: ' + (copied.length ? copied.map((entry) => entry.filename).join(', ') : 'NONE FOUND — manual review required'),
    '- Notice source: ' + noticeLabel,
    ''
  );
  if (sourceKind === 'upstream') {
    const prov = provenance[name + '@' + version];
    markdown.push('- Upstream licence source: ' + (prov && prov.url ? prov.url : 'licenses/fallback/' + folderName), '');
  }
  for (const notice of copied) markdown.push('### ' + notice.filename, '', '~~~text', notice.content.trimEnd(), '~~~', '');

  htmlRows.push(
    '<section class="pkg"><h2>' + escapeHtml(name) + ' <small>' + escapeHtml(version) + '</small></h2>' +
    '<p class="summary-meta">' +
    '<span class="badge ' + (copied.length ? 'ok' : 'missing') + '">' + escapeHtml(noticeLabel) + '</span>' +
    '<span>licence: ' + escapeHtml(declared) + '</span>' +
    (distributed ? '<span class="badge ok">shipped to users</span>' : '<span class="badge">build-time only</span>') +
    (record && record.integrityMatch ? '<span>integrity verified</span>' : '') +
    '</p>' +
    '<p><strong>Upstream:</strong> ' + (manifest.homepage ? '<a href="' + escapeHtml(manifest.homepage) + '" rel="noopener noreferrer">' + escapeHtml(manifest.homepage) + '</a>' : 'Not declared') + '</p>' +
    (copied.length
      ? copied.map((entry) => '<details><summary>' + escapeHtml(entry.filename) + ' — full notice text</summary><pre>' + escapeHtml(entry.content) + '</pre><p><a href="' + entry.href + '">Open original copied notice file</a></p></details>').join('')
      : '<p class="notice">No licence text found in the package or in the verified upstream register. Manual review required; do not infer that the package is unlicensed.</p>') +
    '</section>'
  );
}

markdown.push(
  '## Packages requiring manual licence-file review',
  '',
  ...(missing.length ? missing.map((entry) => '- ' + entry) : ['- None: every installed package instance has a licence text.']),
  '',
  '## Licence texts recovered from the publisher',
  '',
  ...(upstream.length ? upstream.map((entry) => '- ' + entry) : ['- None needed.']),
  '',
  '## Scope and limitations',
  '',
  '- This inventory covers installed npm packages found under node_modules, including nested/transitive dependencies.',
  '- Non-npm assets (fonts, icons, OCR language data, ONNX models, CDN-delivered code) are recorded in `licenses/non-npm-assets.json` and in `LICENSES_VERIFIED.md`.',
  '- Package metadata is not a substitute for reviewing the exact licence text and applicable obligations.',
  '- Repeat after every dependency change and retain the generated output with the release artefacts.',
  ''
);

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="dark light">
<title>Docu Blend Studio — Installed Third-Party Licence Texts</title>
<link rel="stylesheet" href="/legal.css">
</head>
<body>
<main>
<nav class="legal-bar" aria-label="Legal documents">
<a href="/">← Docu Blend Studio</a>
<a href="/terms.html">Terms</a>
<a href="/privacy.html">Privacy</a>
<a href="/third-party-notices.html">Notices</a>
<a href="/third-party-licenses.html" aria-current="page">Licence texts</a>
<a href="/license-proof.html">Verification</a>
</nav>
<h1>Installed Third-Party Licence Texts</h1>
<p class="notice">Generated from the installed npm dependency tree during the latest build. Where a package ships no licence file, the text recovered from the publisher repository is marked as an upstream copy. Missing notices are listed explicitly; this is not a legal certification.</p>
<p class="meta"><strong>Generated:</strong> ${escapeHtml(new Date().toISOString())}<br>
<strong>Installed package instances:</strong> ${packages.length}<br>
<strong>Packages whose licence text came from the publisher:</strong> ${upstream.length}<br>
<strong>Packages without any licence text:</strong> ${missing.length}</p>
${htmlRows.join('\n')}
<h2>Important scope limits</h2>
<p>This scan does not clear external fonts, icons, OCR language packs, models, WASM components or CDN-delivered files that carry separate terms. Those are recorded in the <a href="/license-proof.html">verification register</a> and in the repository notices.</p>
<footer class="legal-footer">
<nav aria-label="Legal footer"><a href="/terms.html">Terms</a><a href="/privacy.html">Privacy</a><a href="/third-party-notices.html">Third-party notices</a><a href="/license-proof.html">Verification register</a></nav>
<p>Licence obligations are determined by the licence text itself, not by this summary.</p>
</footer>
</main>
</body>
</html>
`;

await writeFile(path.join(root, 'THIRD_PARTY_LICENSES.md'), markdown.join('\n'), 'utf8');
await writeFile(path.join(root, 'public', 'third-party-licenses.html'), page, 'utf8');
console.log(
  'Generated licence notices for ' + packages.length + ' installed package instances; ' + missing.length +
  ' need manual licence-file review; ' + upstream.length + ' use verified upstream text.'
);
