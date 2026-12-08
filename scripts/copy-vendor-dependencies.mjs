
import { cp, copyFile, mkdir, access, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const exists = async (p) => {
  try {
    await access(path.join(root, p));
    return true;
  } catch {
    return false;
  }
};

const ensureDir = async (p) =>
  mkdir(path.join(root, p), { recursive: true });

const copy = async (from, to) => {
  const src = path.join(root, from);

  if (!(await exists(from))) {
    throw new Error(`Missing dependency file: ${from}. Run npm install first.`);
  }

  await ensureDir(path.dirname(to));
  await copyFile(src, path.join(root, to));
};

const copyDir = async (from, to) => {
  if (!(await exists(from))) {
    throw new Error(`Missing dependency directory: ${from}.`);
  }

  // Remove the previous output first: otherwise a file excluded by `filter`
  // can survive from an earlier build or from a tracked public/vendor folder.
  await rm(path.join(root, to), { recursive: true, force: true });
  await ensureDir(to);
  await cp(path.join(root, from), path.join(root, to), {
    recursive: true,
    force: true,
    // Docu Blend Studio uses ort.min.js with the WASM execution provider only.
    // Asyncify is the larger WebGPU/WebNN runtime variant and is not selected
    // by this app; omitting it keeps every deployed asset below Workers limits.
    filter: (source) => !source.endsWith('.asyncify.wasm')
  });
};

const files = [
  ['node_modules/pdfjs-dist/build/pdf.min.mjs', 'public/vendor/pdfjs/pdf.min.mjs'],
  ['node_modules/pdfjs-dist/build/pdf.worker.min.mjs', 'public/vendor/pdfjs/pdf.worker.min.mjs'],
  ['node_modules/fabric/dist/index.min.js', 'public/vendor/fabric/fabric.min.js'],
  ['node_modules/pdf-lib/dist/pdf-lib.min.js', 'public/vendor/pdf-lib/pdf-lib.min.js'],
  ['node_modules/downloadjs/download.min.js', 'public/vendor/downloadjs/download.min.js'],
  ['node_modules/jszip/dist/jszip.min.js', 'public/vendor/jszip/jszip.min.js'],
  ['node_modules/xlsx/dist/xlsx.full.min.js', 'public/vendor/xlsx/xlsx.full.min.js'],
  ['node_modules/mammoth/mammoth.browser.min.js', 'public/vendor/mammoth/mammoth.browser.min.js'],
  ['node_modules/pptxgenjs/dist/pptxgen.bundle.js', 'public/vendor/pptxgenjs/pptxgen.bundle.js'],

  // UTIF 3.1.0 publishes UTIF.js, not UTIF.min.js.
  ['node_modules/utif/UTIF.js', 'public/vendor/utif/UTIF.min.js'],

  ['node_modules/tesseract.js/dist/tesseract.min.js', 'public/vendor/tesseract/tesseract.min.js'],
  ['node_modules/tesseract.js/dist/worker.min.js', 'public/vendor/tesseract/worker.min.js']
];

for (const [from, to] of files) {
  await copy(from, to);
}

await copyDir('node_modules/tesseract.js-core', 'public/vendor/tesseract-core');
await copyDir('node_modules/onnxruntime-web/dist', 'public/vendor/onnxruntime');
await copyDir('node_modules/@fortawesome/fontawesome-free/css', 'public/vendor/fontawesome/css');
await copyDir('node_modules/@fortawesome/fontawesome-free/webfonts', 'public/vendor/fontawesome/webfonts');

await ensureDir('public/src/utils');
await copy('src/utils/assetProxy.js', 'public/src/utils/assetProxy.js');

console.log('Docu Blend Studio browser dependencies copied to public/vendor.');
