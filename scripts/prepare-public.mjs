import { mkdir, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
await mkdir(path.join(root, 'public/vendor'), { recursive: true });
await mkdir(path.join(root, 'public/src/utils'), { recursive: true });
await copyFile(path.join(root, 'src/utils/assetProxy.js'), path.join(root, 'public/src/utils/assetProxy.js'));
await copyFile(path.join(root, 'src/utils/documentIntegrity.js'), path.join(root, 'public/src/utils/documentIntegrity.js'));
console.log('Static output folders prepared.');
