import { readdir, readFile, mkdir, writeFile, copyFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const nodeModules = path.join(root, 'node_modules');
const outputDir = path.join(root, 'public', 'third-party-licenses');
const packages = [];
const seen = new Set();
async function scanNodeModules(dir) {
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name === '.bin' || entry.name.startsWith('.')) continue;
    const entryPath = path.join(dir, entry.name);
    if (entry.name.startsWith('@')) { await scanNodeModules(entryPath); continue; }
    try {
      const manifest = JSON.parse(await readFile(path.join(entryPath, 'package.json'), 'utf8'));
      const key = String(manifest.name) + '@' + String(manifest.version) + ':' + entryPath;
      if (!seen.has(key)) { seen.add(key); packages.push({ dir: entryPath, manifest }); }
    } catch { /* Not an npm package directory. */ }
    await scanNodeModules(path.join(entryPath, 'node_modules'));
  }
}
function safeName(value) { return String(value).replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120) || 'package'; }
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]); }
await scanNodeModules(nodeModules);
packages.sort((a, b) => String(a.manifest.name).localeCompare(String(b.manifest.name)) || String(a.manifest.version).localeCompare(String(b.manifest.version)));
await rm(outputDir, { recursive: true, force: true });
await mkdir(outputDir, { recursive: true });
const markdown = ['# PageCraft — Generated Third-Party JavaScript and Asset Licences', '', '> Generated from the exact installed node_modules tree during the build. This records installed packages, declared licence metadata and copies package-provided licence/notice files. Review missing notices and separately licensed assets before release.', '', 'Generated: ' + new Date().toISOString(), 'Installed package instances scanned: ' + packages.length, ''];
const htmlRows = [];
const missing = [];
for (const item of packages) {
  const dir = item.dir, manifest = item.manifest;
  const name = manifest.name || path.basename(dir), version = manifest.version || 'unknown';
  const declared = typeof manifest.license === 'string' ? manifest.license : Array.isArray(manifest.licenses) ? manifest.licenses.map(x => x && x.type || 'unspecified').join(' OR ') : 'Not declared in package.json';
  const candidates = [];
  try { for (const entry of await readdir(dir, { withFileTypes: true })) if (entry.isFile() && /^(licen[cs]e|copying|notice)(?:[._-].*)?$/i.test(entry.name)) candidates.push(entry.name); } catch { /* Report missing notices below. */ }
  const folderName = safeName(name + '-' + version), target = path.join(outputDir, folderName), copied = [];
  if (candidates.length) await mkdir(target, { recursive: true });
  for (const filename of candidates.sort()) {
    try {
      const source = path.join(dir, filename), destination = path.join(target, filename);
      const content = await readFile(source, 'utf8');
      await copyFile(source, destination);
      copied.push({ filename, content, href: '/third-party-licenses/' + encodeURIComponent(folderName) + '/' + encodeURIComponent(filename) });
    } catch { /* Binary or unreadable notices are listed for manual review. */ }
  }
  if (!copied.length) missing.push(name + '@' + version);
  markdown.push('## ' + name + '@' + version, '', '- Declared licence: ' + declared, '- Package homepage: ' + (manifest.homepage || 'Not declared'), '- Licence/notice files copied: ' + (copied.length ? copied.map(x => x.filename).join(', ') : 'NONE FOUND — manual review required'), '');
  for (const notice of copied) markdown.push('### ' + notice.filename, '', '~~~text', notice.content.trimEnd(), '~~~', '');
  htmlRows.push('<section><h2>' + escapeHtml(name) + ' <small>' + escapeHtml(version) + '</small></h2><p><strong>Declared licence:</strong> ' + escapeHtml(declared) + '</p><p><strong>Upstream:</strong> ' + (manifest.homepage ? '<a href="' + escapeHtml(manifest.homepage) + '" rel="noopener noreferrer">' + escapeHtml(manifest.homepage) + '</a>' : 'Not declared') + '</p>' + (copied.length ? copied.map(x => '<details><summary>' + escapeHtml(x.filename) + ' — full notice text</summary><pre>' + escapeHtml(x.content) + '</pre><p><a href="' + x.href + '">Open original copied notice file</a></p></details>').join('') : '<p class="missing">No root-level licence/notice file found. Manual review required; do not infer that the package is unlicensed.</p>') + '</section>');
}
markdown.push('## Packages requiring manual licence-file review', '', ...(missing.length ? missing.map(x => '- ' + x) : ['- None detected by the root-file scan.']), '', '## Scope and limitations', '', '- This inventory covers installed npm packages found under node_modules, including nested/transitive dependencies.', '- It does not automatically identify separately licensed fonts, icons, sample files, models, OCR language packs, WASM assets, CDN-delivered code, or assets bundled inside a package that have their own notices.', '- Package metadata is not a substitute for reviewing the exact copied licence text and applicable obligations.', '- Repeat after every dependency change and retain the generated output with the release artefacts.', '');
const page = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PageCraft — Installed Third-Party Licences</title><style>body{margin:0;background:#0b0b0e;color:#eee;font:15px/1.65 system-ui,sans-serif}main{max-width:1000px;margin:auto;padding:28px 20px 60px}a{color:#f28aa0}section{border:1px solid #34343a;border-radius:12px;padding:16px;margin:14px 0}h1{font-size:2rem}h2{margin:0 0 8px}small{color:#aaa;font-size:.8em}.notice{padding:14px;border:1px solid #9b6a25;border-radius:10px;background:#241b0c;color:#ffe1a6}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#15151a;padding:14px;border-radius:8px;max-height:600px;overflow:auto}summary{cursor:pointer;color:#f28aa0}.missing{color:#ffd18a}</style></head><body><main><p><a href="/">← Back to PageCraft</a> · <a href="/third-party-notices.html">Third-party overview</a></p><h1>Installed Third-Party Licences</h1><p class="notice">Generated from the installed npm dependency tree during the latest build. This includes package-provided licence and notice text where found. Missing notices and separately licensed assets require manual review; this is not a legal certification.</p><p><strong>Generated:</strong> ' + escapeHtml(new Date().toISOString()) + '<br><strong>Installed package instances scanned:</strong> ' + packages.length + '<br><strong>Packages without a detected root licence file:</strong> ' + missing.length + '</p>' + htmlRows.join('') + '<h2>Important scope limits</h2><p>This scan does not automatically clear external fonts, icons, OCR language packs, models, WASM components or CDN-delivered files that carry separate terms. See the repository THIRD_PARTY_NOTICES.md and generated THIRD_PARTY_LICENSES.md.</p></main></body></html>';
await writeFile(path.join(root, 'THIRD_PARTY_LICENSES.md'), markdown.join('\n'), 'utf8');
await writeFile(path.join(root, 'public', 'third-party-licenses.html'), page, 'utf8');
console.log('Generated licence notices for ' + packages.length + ' installed package instances; ' + missing.length + ' need manual licence-file review.');
