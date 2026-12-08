import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
const manifestPath = path.join(root, 'licenses', 'proof-manifest.json');
if (!fs.existsSync(manifestPath)) {
  console.error('Release check failed: licenses/proof-manifest.json is missing. Run npm run licenses:verify first.');
  process.exit(1);
}
const proof = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const lockPackages = Object.entries(lock.packages || {}).filter(([name, item]) => name && item && item.version);
const records = proof.packages || [];
const blockers = [];
const sha256 = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

const lockPackageKeys = new Set(lockPackages.map(([lockPath, item]) => {
  const packageName = lockPath.split('node_modules/').pop();
  return packageName + '@' + item.version;
}));
const recordsOutsideLock = records.filter((record) => !lockPackageKeys.has(record.name + '@' + record.version));
const lockPackagesNotInstalled = [...lockPackageKeys].filter((key) => !records.some((record) => key === record.name + '@' + record.version));
if (recordsOutsideLock.length) blockers.push('Installed package(s) are not present in package-lock.json: ' + recordsOutsideLock.map((x) => x.name + '@' + x.version).join(', '));
if ((proof.totals?.noticeMissing || 0) > 0) blockers.push((proof.totals.noticeMissing) + ' installed package instance(s) have no collected licence text.');
const shippedWithoutNotice = records.filter((record) => record.distributed && (!record.notices || !record.notices.length));
if (shippedWithoutNotice.length) blockers.push('Distributed package(s) lack a collected notice: ' + shippedWithoutNotice.map((x) => x.name + '@' + x.version).join(', '));
const integrityFailures = records.filter((record) => !record.integrityMatch);
if (integrityFailures.length) blockers.push('Package tarball integrity is not verified for: ' + integrityFailures.map((x) => x.name + '@' + x.version).join(', '));
if ((proof.totals?.registryUnavailable || 0) > 0) blockers.push((proof.totals.registryUnavailable) + ' npm registry lookup(s) remain unavailable; review the exact source and integrity evidence.');

const assets = proof.assets || [];
for (const asset of assets) {
  if (!asset.file) continue;
  const file = path.resolve(root, 'licenses/assets', asset.file);
  if (!fs.existsSync(file)) {
    if (asset.distributed) blockers.push('Distributed asset licence text is missing: ' + asset.id);
    continue;
  }
  const actual = sha256(file);
  if (asset.localSha256 && actual !== asset.localSha256) blockers.push('Asset licence hash mismatch: ' + asset.id);
  if (asset.distributed && !asset.localSha256) blockers.push('Distributed asset has no recorded licence-text hash: ' + asset.id);
}

const pendingAssetStatuses = new Set([
  'pending-exact-language-data-and-runtime-hash',
  'pending-immutable-model-revision-and-hash',
  'pending-exact-package-artifact-licence-and-integrity',
  'pending-exact-model-checkpoint-revision-and-hash',
  'pending-exact-cdn-fallback-version-inventory',
  'pending-model-file-sha256',
  'pending-paddle-esm-transitive-integrity',
  'pending-paddle-model-file-hashes'
]);
for (const asset of assets) {
  if (pendingAssetStatuses.has(asset.status)) blockers.push('Runtime asset provenance remains incomplete: ' + asset.id + ' (' + asset.status + ')');
}

console.log('Docu Blend Studio licence release gate');
console.log('Lockfile package entries:', lockPackages.length);
console.log('Installed package instances in proof register:', records.length);
console.log('Lockfile entries not installed on this build platform (often optional platform packages):', lockPackagesNotInstalled.length);
console.log('Collected notice texts missing:', proof.totals?.noticeMissing ?? 'unknown');
console.log('Integrity-verified package instances:', proof.totals?.integrityVerified ?? 'unknown');
console.log('Custom lockfile tarballs verified:', proof.totals?.customTarballVerified ?? 'unknown');
console.log('Package integrity unverified:', proof.totals?.integrityUnverified ?? 'unknown');
console.log('Registry lookups unavailable:', proof.totals?.registryUnavailable ?? 'unknown');
console.log('Registered non-npm assets:', assets.length);

if (blockers.length) {
  console.error('\nBLOCKED — outstanding licence/provenance items:');
  for (const blocker of blockers) console.error('- ' + blocker);
  console.error('\nResolve every item and rerun the verifier before public release. This technical gate is not legal advice or a substitute for human licence review.');
  process.exitCode = 1;
} else {
  console.log('\nAutomated evidence checks passed. Human review of each licence and all jurisdiction-specific obligations is still required.');
}
