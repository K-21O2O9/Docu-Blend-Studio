import assert from 'node:assert/strict';
import { existsSync, statSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as pdfjs from 'pdfjs-dist/build/pdf.mjs';

const require = createRequire(import.meta.url);
const XLSX = require('xlsx');
const mammoth = require('mammoth');

// Fabric 7 is a browser-first ESM bundle. Importing it in plain Node without a
// DOM intentionally fails; validate the exact vendored browser bundle here and
// exercise its runtime APIs in the browser application instead.
const fabricAsset = readFileSync('public/vendor/fabric/fabric.min.js', 'utf8');
assert.ok(fabricAsset.length > 1000, 'Fabric browser bundle must be present and non-empty');
assert.match(fabricAsset, /fromURL/, 'Fabric bundle must include image URL loading');
assert.match(fabricAsset, /getScenePoint/, 'Fabric bundle must include v7 pointer coordinate API');
assert.match(fabricAsset, /enlivenObjects/, 'Fabric bundle must include object enlivening');
assert.ok(pdfjs && typeof pdfjs.getDocument === 'function', 'PDF.js module must expose getDocument');
assert.ok(pdfjs.GlobalWorkerOptions, 'PDF.js module must expose GlobalWorkerOptions');
assert.ok(XLSX && typeof XLSX.read === 'function' && typeof XLSX.write === 'function', 'SheetJS must expose read/write');
assert.ok(mammoth && typeof mammoth.extractRawText === 'function', 'Mammoth must expose extractRawText');

for (const path of [
  'public/vendor/fabric/fabric.min.js',
  'public/vendor/pdfjs/pdf.min.mjs',
  'public/vendor/pdfjs/pdf.worker.min.mjs',
  'public/vendor/xlsx/xlsx.full.min.js',
  'public/vendor/mammoth/mammoth.browser.min.js',
]) {
  assert.ok(existsSync(path), 'vendored browser asset must exist: ' + path);
  assert.ok(statSync(path).size > 1000, 'vendored browser asset must not be empty: ' + path);
}

console.log('Patched document-library API and vendor asset checks passed.', JSON.stringify({
  fabric: '7.4.0 (browser bundle)',
  pdfjs: pdfjs.version || '4.x',
  xlsx: XLSX.version || '0.20.3',
  mammoth: mammoth.version || '1.13.1',
}));
