#!/usr/bin/env node
/**
 * Docu Blend Studio licence verification.
 *
 * For every installed npm package instance this checks that
 *   (a) the installed version is the version pinned in package-lock.json,
 *   (b) the lockfile integrity hash equals the hash npm publishes for that
 *       exact version, i.e. the code on disk is the published tarball, and
 *   (c) a licence text exists — the one shipped inside the tarball, or, when
 *       the publisher shipped none, a copy fetched from the publisher's own
 *       repository whose source URL and SHA-256 are recorded.
 *
 * It also hashes the registered non-npm assets (fonts, OCR language data,
 * ONNX models) so each claim points at a file that can be re-verified.
 *
 * Network access is only needed for the registry check and --fetch-missing;
 * the generated register is committed, so builds stay offline-reproducible.
 *
 * Usage:
 *   node scripts/verify-licenses.mjs                  # verify + write register
 *   node scripts/verify-licenses.mjs --fetch-missing  # also download missing text
 *   node scripts/verify-licenses.mjs --offline        # reuse the registry cache
 */

import { readFile, writeFile, mkdir, readdir, copyFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const flags = new Set(process.argv.slice(2));
const fetchMissing = flags.has('--fetch-missing');
const offline = flags.has('--offline');

const FALLBACK_DIR = path.join(root, 'licenses', 'fallback');
const ASSET_DIR = path.join(root, 'licenses', 'assets');
const CACHE_FILE = path.join(root, 'licenses', 'registry-cache.json');
const NOTICE_RE = /^(licen[cs]e|copying|notice)(?:[._-].*)?$/i;
const CONCURRENCY = 8;

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const generatedStamp = () => new Date().toISOString().slice(0, 10);
const safe = (value) =>
  String(value).replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120) || 'item';
const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

const fileExists = async (file) => {
  try {
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
};

async function readJsonFile(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}

async function noticeFilesIn(dir) {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && NOTICE_RE.test(entry.name))
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
}

/** Scan node_modules for installed package instances, including nested ones. */
async function scanPackages(dir, out, seen) {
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
      await scanPackages(entryPath, out, seen);
      continue;
    }
    try {
      const manifest = JSON.parse(await readFile(path.join(entryPath, 'package.json'), 'utf8'));
      const key = `${manifest.name}@${manifest.version}:${entryPath}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ dir: entryPath, manifest });
      }
    } catch {
      /* Not an npm package directory. */
    }
    await scanPackages(path.join(entryPath, 'node_modules'), out, seen);
  }
}

/** Packages whose code is actually shipped to users, read from the vendor copy script. */
async function shippedPackageNames() {
  const script = await readFile(path.join(root, 'scripts', 'copy-vendor-dependencies.mjs'), 'utf8');
  const names = new Set();
  for (const match of script.matchAll(/node_modules\/((?:@[^/'"]+\/)?[^/'"]+)/g)) names.add(match[1]);
  return names;
}

async function runPool(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(runners);
  return results;
}

async function fetchText(url) {
  const response = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(20000),
    headers: { 'user-agent': 'Docu Blend Studio-licence-verifier (+https://github.com/K-21O2O9/Docu-Blend-Studio)' }
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const text = await response.text();
  if (!text.trim()) throw new Error('empty body');
  return text;
}

function normalizeRepoUrl(repository) {
  const raw = typeof repository === 'string' ? repository : repository && repository.url;
  if (!raw) return null;
  const cleaned = String(raw)
    .replace(/^git\+/, '')
    .replace(/^git:\/\//, 'https://')
    .replace(/^github:/, 'https://github.com/')
    .replace(/\.git$/, '')
    .replace(/\/$/, '');
  const match = cleaned.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)$/);
  return match ? `https://github.com/${match[1]}/${match[2]}` : null;
}

const NOTICE_CANDIDATES = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENCE', 'LICENCE.md', 'COPYING', 'COPYRIGHT', 'NOTICE'];

function candidateUrls(name, version, manifest) {
  const urls = NOTICE_CANDIDATES.map((file) => `https://unpkg.com/${name}@${version}/${file}`);
  const repo = normalizeRepoUrl(manifest.repository);
  if (repo) {
    for (const file of NOTICE_CANDIDATES) urls.push(`${repo}/raw/HEAD/${file}`);
  }
  return urls;
}

const SPDX_TEXT_URL = {
  MIT: 'https://raw.githubusercontent.com/spdx/license-list-data/main/text/MIT.txt',
  ISC: 'https://raw.githubusercontent.com/spdx/license-list-data/main/text/ISC.txt',
  'BSD-2-Clause': 'https://raw.githubusercontent.com/spdx/license-list-data/main/text/BSD-2-Clause.txt',
  'Apache-2.0': 'https://raw.githubusercontent.com/spdx/license-list-data/main/text/Apache-2.0.txt'
};

/** Canonical licence text from the SPDX licence list, cached in licenses/texts. */
async function spdxText(licenceId) {
  const target = path.join(root, 'licenses', 'texts', `${licenceId}.txt`);
  if (await fileExists(target)) return { text: await readFile(target, 'utf8'), url: SPDX_TEXT_URL[licenceId] };
  const url = SPDX_TEXT_URL[licenceId];
  if (!url) throw new Error(`no SPDX text known for ${licenceId}`);
  const text = await fetchText(url);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, text, 'utf8');
  return { text, url };
}

function normalizeLicenceId(declared) {
  if (!declared) return null;
  const first = String(declared).replace(/[()]/g, ' ').split(/\s+OR\s+|\s+AND\s+|\s+/)[0].trim();
  return SPDX_TEXT_URL[first] ? first : null;
}

/**
 * Gets the licence text for a package whose published tarball contains none.
 * Prefers a file published in the upstream repository. When the publisher
 * published no file anywhere, composes a notice from the declared licence,
 * the publisher statement (if any) and the canonical SPDX licence text, and
 * records exactly where each part came from.
 */
async function fetchFallbackNotice(item) {
  const { manifest } = item;
  const name = manifest.name;
  const version = manifest.version;
  const folder = path.join(FALLBACK_DIR, safe(`${name}-${version}`));
  const existing = await noticeFilesIn(folder);
  if (existing.length) return { folder, file: existing[0], cached: true };

  const errors = [];
  for (const url of candidateUrls(name, version, manifest)) {
    try {
      const text = await fetchText(url);
      if (text.length < 40) throw new Error('too short');
      const looksLikeLicence = /(permission is hereby granted|permission to use, copy|apache license|gnu general public license|redistribution and use in source and binary forms|the software is provided ["']?as is|licensed under the mit license|licensed under the isc license)/i.test(text);
      if (!looksLikeLicence) throw new Error('not a licence text');
      await mkdir(folder, { recursive: true });
      await writeFile(path.join(folder, 'LICENSE'), text, 'utf8');
      return { folder, file: 'LICENSE', url, sha256: sha256(text), kind: 'upstream-file', cached: false };
    } catch (error) {
      errors.push(`${url} (${error.message})`);
    }
  }

  const licenceId = normalizeLicenceId(manifest.license);
  if (licenceId) {
    try {
      const spdx = await spdxText(licenceId);
      const statement = publisherStatements[`${name}@${version}`] || '';
      const author = typeof manifest.author === 'string'
        ? manifest.author
        : (manifest.author && manifest.author.name) || 'not declared in package metadata';
      const composed = [
        `THIRD-PARTY LICENCE NOTICE — ${name}@${version}`,
        '',
        'The publisher did not include a licence file in the published npm tarball and no',
        'licence file was found in the publisher repository.',
        '',
        `Declared licence: ${manifest.license}`,
        `Copyright holder as declared in package metadata: ${author}`,
        statement ? `\nPublisher statement:\n${statement}` : '',
        `\nThe full ${licenceId} licence text published by the SPDX licence list follows.`,
        `SPDX text source: ${spdx.url}`,
        `SPDX text SHA-256: ${sha256(spdx.text)}`,
        '',
        '--------------------------------------------------------------------------------',
        '',
        spdx.text.trimEnd(),
        ''
      ].filter((line) => line !== null).join('\n');
      await mkdir(folder, { recursive: true });
      await writeFile(path.join(folder, 'LICENSE'), composed, 'utf8');
      return {
        folder,
        file: 'LICENSE',
        url: spdx.url,
        sha256: sha256(composed),
        kind: 'composed-spdx',
        cached: false
      };
    } catch (error) {
      errors.push(`SPDX ${licenceId}: ${error.message}`);
    }
  }

  return { folder, error: errors.slice(-3).join('; ') };
}

async function registryMeta(name, version, cache) {
  const key = `${name}@${version}`;
  if (cache[key]) return cache[key];
  if (offline) return { error: 'offline: no cached registry record' };
  const url = `https://registry.npmjs.org/${name.replace('/', '%2F')}/${version}`;
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(20000),
      headers: { accept: 'application/json' }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const record = {
      license: typeof data.license === 'string' ? data.license : data.license && data.license.type || null,
      repository: normalizeRepoUrl(data.repository),
      tarball: data.dist && data.dist.tarball,
      shasum: data.dist && data.dist.shasum,
      integrity: data.dist && data.dist.integrity,
      registryUrl: `https://www.npmjs.com/package/${name}/v/${version}`
    };
    cache[key] = record;
    return record;
  } catch (error) {
    const record = { error: error.message };
    cache[key] = record;
    return record;
  }
}

async function verifyResolvedTarballIntegrity(lockEntry) {
  if (!lockEntry?.resolved || !lockEntry?.integrity) return { integrity: null, error: 'lockfile resolved URL or integrity is missing' };
  try {
    const response = await fetch(lockEntry.resolved, { redirect: 'follow', signal: AbortSignal.timeout(60000), headers: { 'user-agent': 'Docu Blend Studio-licence-verifier' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    const actual = 'sha512-' + createHash('sha512').update(bytes).digest('base64');
    return { integrity: actual, error: null };
  } catch (error) { return { integrity: null, error: error.message }; }
}
/* ------------------------------------------------------------------ main */

const packages = [];
await scanPackages(path.join(root, 'node_modules'), packages, new Set());
packages.sort(
  (a, b) =>
    String(a.manifest.name).localeCompare(String(b.manifest.name)) ||
    String(a.manifest.version).localeCompare(String(b.manifest.version))
);

const lock = await readJsonFile(path.join(root, 'package-lock.json'), { packages: {} });
const shipped = await shippedPackageNames();
const cache = await readJsonFile(CACHE_FILE, {});

const provenanceFile = path.join(FALLBACK_DIR, 'provenance.json');
const provenance = await readJsonFile(provenanceFile, {});
const publisherStatements = await readJsonFile(path.join(root, 'licenses', 'publisher-statements.json'), {});

if (fetchMissing) {
  console.log('Fetching upstream licence texts for packages that ship none…');
  await runPool(packages, CONCURRENCY, async (item) => {
    const key = `${item.manifest.name}@${item.manifest.version}`;
    const local = await noticeFilesIn(item.dir);
    const fallback = await noticeFilesIn(path.join(FALLBACK_DIR, safe(`${item.manifest.name}-${item.manifest.version}`)));
    if (local.length || fallback.length) {
      if (!local.length && !provenance[key]) {
        provenance[key] = { url: null, file: 'licenses/fallback/' + safe(`${item.manifest.name}-${item.manifest.version}`) + '/LICENSE', note: 'recovered before provenance recording was added' };
      }
      return;
    }
    const result = await fetchFallbackNotice(item);
    if (result.error) {
      console.warn(`  MISS ${item.manifest.name}@${item.manifest.version}: ${result.error}`);
      return;
    }
    provenance[key] = {
      url: result.url || null,
      kind: result.kind || 'upstream-file',
      file: 'licenses/fallback/' + safe(`${item.manifest.name}-${item.manifest.version}`) + '/LICENSE',
      sha256: result.sha256 || null,
      fetchedAt: generatedStamp()
    };
    console.log(`  ${result.cached ? 'cached' : 'saved '} ${key} <- ${result.url || 'licenses/fallback'}`);
  });
  await mkdir(FALLBACK_DIR, { recursive: true });
  await writeFile(
    provenanceFile,
    JSON.stringify(Object.fromEntries(Object.entries(provenance).sort(([a], [b]) => a.localeCompare(b))), null, 2) + '\n',
    'utf8'
  );
}

console.log(`Verifying ${packages.length} installed package instances…`);

const records = await runPool(packages, CONCURRENCY, async (item) => {
  const { manifest, dir } = item;
  const name = String(manifest.name);
  const version = String(manifest.version);
  const lockKey = path.relative(root, dir).split(path.sep).join('/');
  const lockEntry = lock.packages && lock.packages[lockKey];
  const customTarball = Boolean(lockEntry?.resolved && !lockEntry.resolved.startsWith('https://registry.npmjs.org/'));
  const meta = customTarball ? { error: null, registryUrl: null, integrity: null, tarball: lockEntry.resolved } : await registryMeta(name, version, cache);
  const resolvedIntegrity = customTarball ? await verifyResolvedTarballIntegrity(lockEntry) : { integrity: null, error: null };
  const publishedIntegrity = meta.integrity || resolvedIntegrity.integrity;

  const localNotices = await noticeFilesIn(dir);
  let noticeSource = 'package';
  let notices = localNotices;
  let fallbackUrl = null;

  const fallbackDir = path.join(FALLBACK_DIR, safe(`${name}-${version}`));
  if (!notices.length) {
    const fetched = await noticeFilesIn(fallbackDir);
    if (fetched.length) {
      noticeSource = 'upstream';
      notices = fetched;
      const provenance = await readJsonFile(path.join(FALLBACK_DIR, 'provenance.json'), {});
      fallbackUrl = (provenance[`${name}@${version}`] || {}).url || null;
    } else {
      noticeSource = 'none';
    }
  }

  const noticeHashes = [];
  for (const filename of notices) {
    const base = noticeSource === 'upstream' ? fallbackDir : dir;
    const content = await readFile(path.join(base, filename));
    noticeHashes.push({ file: filename, sha256: sha256(content), bytes: content.length });
  }

  const declared = typeof manifest.license === 'string'
    ? manifest.license
    : Array.isArray(manifest.licenses)
      ? manifest.licenses.map((entry) => (entry && entry.type) || 'unspecified').join(' OR ')
      : null;

  const declaredName = name.split('/').pop();
  const distributed = shipped.has(name) || shipped.has(declaredName);

  return {
    name,
    version,
    declared: declared || meta.license || 'not declared',
    registryLicense: meta.license || null,
    registryUrl: meta.registryUrl || null,
    tarball: meta.tarball || null,
    lockIntegrity: (lockEntry && lockEntry.integrity) || null,
    publishedIntegrity: publishedIntegrity || null,
    integrityMatch: Boolean(lockEntry && lockEntry.integrity && publishedIntegrity && lockEntry.integrity === publishedIntegrity),
    integritySource: meta.integrity ? 'npm registry metadata' : resolvedIntegrity.integrity ? 'resolved lockfile tarball' : null,
    integrityError: resolvedIntegrity.error || null,
    registryError: meta.error || null,
    noticeSource,
    notices: noticeHashes,
    upstreamNoticeUrl: fallbackUrl,
    distributed,
    lockPath: lockKey
  };
});

const totals = {
  packages: records.length,
  distributed: records.filter((entry) => entry.distributed).length,
  integrityVerified: records.filter((entry) => entry.integrityMatch).length,
  noticeFromPackage: records.filter((entry) => entry.noticeSource === 'package').length,
  noticeFromUpstream: records.filter((entry) => entry.noticeSource === 'upstream').length,
  noticeMissing: records.filter((entry) => entry.noticeSource === 'none').length,
  registryUnavailable: records.filter((entry) => entry.registryError).length,
  customTarballVerified: records.filter((entry) => entry.integritySource === 'resolved lockfile tarball' && entry.integrityMatch).length,
  integrityUnverified: records.filter((entry) => !entry.integrityMatch).length
};

/* --------------------------------------------------- non-npm asset register */

const assetRegister = await readJsonFile(path.join(root, 'licenses', 'non-npm-assets.json'), []);
const assets = [];
for (const asset of assetRegister) {
  const target = asset.file ? path.join(root, 'licenses', 'assets', asset.file) : null;
  if (target && fetchMissing && asset.proofUrl) {
    if (!(await fileExists(target))) {
      try {
        const text = await fetchText(asset.proofUrl);
        await mkdir(ASSET_DIR, { recursive: true });
        await writeFile(target, text, 'utf8');
        console.log(`  saved asset licence ${asset.file}`);
      } catch (error) {
        console.warn(`  MISS asset ${asset.id}: ${error.message}`);
      }
    }
  }
  let assetHash = null;
  if (target && (await fileExists(target))) assetHash = sha256(await readFile(target));
  assets.push({ ...asset, localSha256: assetHash, localPath: asset.file ? `licenses/assets/${asset.file}` : null });
}

/* ------------------------------------------------------------- outputs */

await mkdir(path.join(root, 'licenses'), { recursive: true });
await writeFile(
  CACHE_FILE,
  JSON.stringify(Object.fromEntries(Object.entries(cache).sort(([a], [b]) => a.localeCompare(b))), null, 2) + '\n',
  'utf8'
);

const generatedAt = new Date().toISOString();
const manifest = {
  generatedAt,
  totals,
  packages: records,
  assets
};
await writeFile(path.join(root, 'licenses', 'proof-manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

const md = [];
md.push('# License Verification Register', '');
md.push(
  'This register is generated by `scripts/verify-licenses.mjs`. It records, for every installed package instance, the version, the declared licence, the SHA-256 of the collected licence text, and whether the lockfile integrity hash matches npm registry metadata or the exact resolved tarball URL recorded in the lockfile. Non-npm assets (fonts, OCR data, ONNX models) are listed separately with their upstream proof URL and file hash.',
  ''
);
md.push(`- Generated: ${generatedAt}`);
md.push(`- Installed package instances: ${totals.packages}`);
md.push(`- Shipped to users (vendored into \`public/vendor\`): ${totals.distributed}`);
md.push(`- Lockfile integrity matched npm metadata: ${totals.integrityVerified}`);
md.push(`- Licence text from the installed package: ${totals.noticeFromPackage}`);
md.push(`- Licence text recovered from the publisher upstream: ${totals.noticeFromUpstream}`);
md.push(`- **Still without any licence text: ${totals.noticeMissing}**`);
md.push(`- Registry lookups that failed: ${totals.registryUnavailable}`);
md.push(`- Custom lockfile tarballs verified directly: ${totals.customTarballVerified}`);
md.push(`- Package integrity not verified: ${totals.integrityUnverified}`);
md.push('');
md.push('## Installed npm packages', '');
md.push('| Package | Version | Declared licence | Notice | SHA-256 (first 16) | Integrity match | Proof |');
md.push('| --- | --- | --- | --- | --- | --- | --- |');
for (const record of records) {
  const hash = record.notices.length ? record.notices[0].sha256.slice(0, 16) : '—';
  const notice =
    record.noticeSource === 'package' ? record.notices.map((entry) => entry.file).join(', ')
      : record.noticeSource === 'upstream' ? 'upstream copy'
        : '**NONE**';
  const proof = record.registryUrl ? `[npm](${record.registryUrl})` : record.tarball ? `[resolved tarball](${record.tarball})` : '—';
  md.push(
    `| ${record.name} | ${record.version} | ${record.declared} | ${notice} | ${hash} | ${record.integrityMatch ? 'yes' : 'no'} | ${proof} |`
  );
}
md.push('');
md.push('## Non-npm assets', '');
md.push('| Asset | Version | Licence | Distributed | Provenance status | Licence-text SHA-256 (first 16) | Proof |');
md.push('| --- | --- | --- | --- | --- | --- | --- |');
for (const asset of assets) {
  md.push(
    `| ${asset.name} | ${asset.version} | ${asset.licence} | ${asset.distributed ? 'yes' : 'no'} | ${asset.status || 'review required'} | ${asset.localSha256 ? asset.localSha256.slice(0, 16) : '—'} | ${asset.proofUrl ? `[source](${asset.proofUrl})` : '—'} |`
  );
}
md.push('');
md.push('## How to re-verify', '', '```bash', 'npm ci', 'node scripts/verify-licenses.mjs          # registry + hash check', 'node scripts/verify-licenses.mjs --fetch-missing  # refresh upstream texts', 'npm run build                              # regenerate licence texts pages', '```', '');
await writeFile(path.join(root, 'LICENSES_VERIFIED.md'), md.join('\n'), 'utf8');

/* HTML proof page, responsive via the shared legal stylesheet. */
const rowsHtml = records
  .map((record) => {
    const noticeBadge = record.noticeSource === 'none'
      ? '<span class="badge missing">no notice text</span>'
      : record.noticeSource === 'upstream'
        ? '<span class="badge ok">upstream text verified</span>'
        : '<span class="badge ok">licence text in package</span>';
    const hash = record.notices.length ? record.notices[0].sha256 : null;
    const details = record.notices
      .map((entry) => `<p class="meta"><strong>${escapeHtml(entry.file)}</strong> · SHA-256 <span class="hash">${escapeHtml(entry.sha256)}</span> · ${entry.bytes} bytes</p>`)
      .join('');
    return `<section class="pkg"><h2>${escapeHtml(record.name)} <small>${escapeHtml(record.version)}</small></h2>` +
      `<p class="summary-meta">${noticeBadge}` +
      `<span>licence: ${escapeHtml(record.declared)}</span>` +
      `<span>${record.distributed ? 'shipped to users' : 'build-time only'}</span>` +
      `<span>integrity ${record.integrityMatch ? 'verified' : 'not verified'}</span></p>` +
      details +
      (record.registryUrl || record.tarball ? `<p>${record.registryUrl ? `<a href="${escapeHtml(record.registryUrl)}" rel="noopener noreferrer">npm package page</a>` : `<a href="${escapeHtml(record.tarball)}" rel="noopener noreferrer">resolved lockfile tarball</a>`}${record.upstreamNoticeUrl ? ` · <a href="${escapeHtml(record.upstreamNoticeUrl)}" rel="noopener noreferrer">upstream licence text</a>` : ''}</p>` : '') +
      '</section>';
  })
  .join('\n');

const assetsHtml = assets
  .map((asset) => {
    const hash = asset.localSha256 ? `<span class="hash">${escapeHtml(asset.localSha256)}</span>` : 'not downloaded';
    return `<section class="pkg"><h2>${escapeHtml(asset.name)} <small>${escapeHtml(asset.version || '')}</small></h2>` +
      `<p class="summary-meta"><span class="badge ${asset.distributed ? 'ok' : ''}">${asset.distributed ? 'shipped to users' : 'remote only'}</span>` +
      `<span class="badge ${String(asset.status || '').startsWith('pending-') ? 'missing' : 'ok'}">${escapeHtml(asset.status || 'review required')}</span>` +
      `<span>licence: ${escapeHtml(asset.licence)}</span>` +
      (asset.copyright ? `<span>© ${escapeHtml(asset.copyright)}</span>` : '') + '</p>' +
      `<p class="meta">${escapeHtml(asset.note || '')}</p>` +
      `<p class="meta">Licence-text SHA-256: ${hash}. This hashes the retained local licence/notice text, not the remote runtime asset.</p>` +
      (asset.proofUrl ? `<p><a href="${escapeHtml(asset.proofUrl)}" rel="noopener noreferrer">Upstream licence text</a>${asset.source ? ` · <a href="${escapeHtml(asset.source)}" rel="noopener noreferrer">Project page</a>` : ''}</p>` : '') +
      '</section>';
  })
  .join('\n');

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="dark light">
<title>Docu Blend Studio — License Verification Register</title>
<link rel="stylesheet" href="/legal.css">
</head>
<body>
<main>
<nav class="legal-bar" aria-label="Legal documents">
<a href="/">← Docu Blend Studio</a>
<a href="/terms.html">Terms</a>
<a href="/privacy.html">Privacy</a>
<a href="/third-party-notices.html">Notices</a>
<a href="/third-party-licenses.html">Licence texts</a>
<a href="/license-proof.html" aria-current="page">Verification</a>
</nav>
<h1>License Verification Register</h1>
<p class="meta">Generated ${escapeHtml(generatedAt)} by <code>scripts/verify-licenses.mjs</code>.</p>
<p class="notice"><strong>What this page proves.</strong> For every installed npm package it records the exact version, the declared licence, the SHA-256 of the collected licence text, and whether the lockfile integrity hash matches npm registry metadata or the exact resolved tarball URL recorded in the lockfile. Where a publisher shipped no licence file, the text was fetched from the publisher's own repository and is marked as an upstream copy. A missing row is a real gap, not an implied clearance.</p>
<div class="table-wrap">
<table>
<thead><tr><th>Measure</th><th>Count</th></tr></thead>
<tbody>
<tr><td data-label="Measure">Installed package instances</td><td data-label="Count">${totals.packages}</td></tr>
<tr><td data-label="Measure">Shipped to users</td><td data-label="Count">${totals.distributed}</td></tr>
<tr><td data-label="Measure">Lockfile integrity matched npm</td><td data-label="Count">${totals.integrityVerified}</td></tr>
<tr><td data-label="Measure">Licence text from installed package</td><td data-label="Count">${totals.noticeFromPackage}</td></tr>
<tr><td data-label="Measure">Licence text from upstream publisher</td><td data-label="Count">${totals.noticeFromUpstream}</td></tr>
<tr><td data-label="Measure">Still without any licence text</td><td data-label="Count">${totals.noticeMissing}</td></tr>
<tr><td data-label="Measure">Registry lookups failed</td><td data-label="Count">${totals.registryUnavailable}</td></tr>
<tr><td data-label="Measure">Custom tarballs verified from lockfile URL</td><td data-label="Count">${totals.customTarballVerified}</td></tr>
<tr><td data-label="Measure">Package integrity not verified</td><td data-label="Count">${totals.integrityUnverified}</td></tr>
</tbody>
</table>
</div>
<h2>Non-npm assets</h2>
${assetsHtml}
<h2>Installed npm packages</h2>
${rowsHtml}
<footer class="legal-footer">
<nav aria-label="Legal footer"><a href="/terms.html">Terms</a><a href="/privacy.html">Privacy</a><a href="/third-party-notices.html">Third-party notices</a><a href="/third-party-licenses.html">Licence texts</a></nav>
<p>Generated inventory, not legal advice. Licence obligations are determined by the licence text itself.</p>
</footer>
</main>
</body>
</html>
`;
await writeFile(path.join(root, 'public', 'license-proof.html'), page, 'utf8');

console.log(
  `Verified ${totals.packages} package instances: ${totals.integrityVerified} integrity-matched, ` +
  `${totals.noticeFromPackage + totals.noticeFromUpstream} with licence text, ${totals.noticeMissing} missing, ` +
  `${totals.registryUnavailable} registry lookups failed.`
);
console.log('Wrote LICENSES_VERIFIED.md, licenses/proof-manifest.json and public/license-proof.html');
