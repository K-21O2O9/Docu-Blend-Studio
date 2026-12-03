import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const checks = [
  'functions/api/proxy.js',
  'functions/api/tessdata/[lang].js',
  'netlify/edge-functions/proxy.js',
  'netlify/edge-functions/tessdata.js',
  'src/utils/assetProxy.js',
  'scripts/copy-vendor-dependencies.mjs',
  'scripts/prepare-public.mjs'
];

for (const file of checks) {
  const result = spawnSync(process.execPath, ['--check', path.join(root, file)], { encoding: 'utf8' });
  if (result.status !== 0) {
    process.stderr.write(result.stderr || result.stdout || `Syntax check failed: ${file}\n`);
    process.exit(result.status || 1);
  }
}

const html = await readFile(path.join(root, 'public/index.html'), 'utf8');
for (const required of ['/api/proxy?url=', '/vendor/pdfjs/pdf.worker.min.js', '/api/tessdata/', 'PageCraftAssetProxy']) {
  if (!html.includes(required)) throw new Error(`The HTML integration is missing ${required}`);
}

const config = await readFile(path.join(root, 'netlify.toml'), 'utf8');
for (const required of ['publish = "public"', 'function = "proxy"', 'function = "tessdata"']) {
  if (!config.includes(required)) throw new Error(`Netlify configuration is missing ${required}`);
}

console.log('PageCraft Netlify syntax and integration checks passed.');
