import { readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicRoot = path.join(root, 'public');
const maxAssetBytes = 25 * 1024 * 1024;
const removed = [];
const oversized = [];

async function auditDirectory(directory) {
  const entries = await readdir(directory, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      await auditDirectory(fullPath);
      continue;
    }

    if (entry.name.endsWith('.asyncify.wasm')) {
      await rm(fullPath, { force: true });
      removed.push(path.relative(root, fullPath));
      continue;
    }

    const info = await stat(fullPath);
    if (info.size > maxAssetBytes) {
      oversized.push({
        file: path.relative(root, fullPath),
        sizeMiB: (info.size / (1024 * 1024)).toFixed(2)
      });
    }
  }
}

await auditDirectory(publicRoot);

if (oversized.length) {
  const details = oversized
    .map((item) => `- ${item.file}: ${item.sizeMiB} MiB`)
    .join('\\n');
  throw new Error(
    `Cloudflare asset audit failed: files exceed 25 MiB.\\n${details}`
  );
}

if (removed.length) {
  console.log('Removed unused ONNX Asyncify assets:');
  for (const file of removed) console.log(`- ${file}`);
} else {
  console.log('No unused ONNX Asyncify assets found.');
}

console.log('Cloudflare asset audit passed: every public asset is at most 25 MiB.');
