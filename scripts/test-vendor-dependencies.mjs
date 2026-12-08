import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as fabric from 'fabric';
import * as pdfjs from 'pdfjs-dist/build/pdf.mjs';

const require = createRequire(import.meta.url);
const XLSX = require('xlsx');
const mammoth = require('mammoth');

assert.ok(fabric.Canvas, 'Fabric browser/runtime package must expose Canvas');
assert.ok(fabric.FabricObject || fabric.Object, 'Fabric must expose its object base class');
assert.ok(fabric.FabricImage || fabric.Image, 'Fabric must expose its image class');
assert.ok(fabric.util && typeof fabric.util.enlivenObjects === 'function', 'Fabric must expose enlivenObjects');
const [rect] = await fabric.util.enlivenObjects([{ type: 'rect', left: 0, top: 0, width: 10, height: 10 }]);
assert.ok(rect, 'Fabric v7 enlivenObjects must resolve its Promise');
assert.ok(typeof fabric.Canvas.prototype.getScenePoint === 'function', 'Fabric v7 must expose getScenePoint for pointer coordinates');
const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const FabricImage = fabric.FabricImage || fabric.Image;
const image = await FabricImage.fromURL(tinyPng);
assert.ok(image, 'Fabric v7 fromURL must resolve its Promise');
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
  fabric: fabric.version || '7.x',
  pdfjs: pdfjs.version || '4.x',
  xlsx: XLSX.version || '0.20.3',
  mammoth: mammoth.version || '1.13.1',
}));
