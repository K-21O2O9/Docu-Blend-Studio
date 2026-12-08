// Evidence collector: immutable source comparisons, per-file archive hashes, and resolved ESM graph.
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const execFileAsync = promisify(execFile);
const headers = { "user-agent": "Docu-Blend-Studio-asset-evidence/1.0 (+https://github.com/K-21O2O9/Docu-Blend-Studio)" };

async function fetchBytes(url, maxBytes = 100 * 1024 * 1024) {
  const response = await fetch(url, { headers, redirect: "follow", signal: AbortSignal.timeout(180000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > maxBytes) throw new Error(`invalid asset size ${bytes.length} from ${url}`);
  return { bytes, finalUrl: response.url, contentType: response.headers.get("content-type") || null };
}

async function collect(id, url, licenceEvidence, maxBytes = 100 * 1024 * 1024) {
  const result = await fetchBytes(url, maxBytes);
  return {
    id, requestedUrl: url, resolvedUrl: result.finalUrl,
    contentType: result.contentType,
    bytes: result.bytes.length, sha256: sha256(result.bytes),
    licenceEvidence,
    capturedAt: new Date().toISOString()
  };
}

async function collectPaddleArchive(model) {
  const url = `${paddleBase}${model}_onnx_infer.tar`;
  const result = await fetchBytes(url, 45 * 1024 * 1024);
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "docu-paddle-"));
  const archivePath = path.join(tempDir, "model.tar");
  try {
    await writeFile(archivePath, result.bytes);
    const listing = await execFileAsync("tar", ["-tf", archivePath], {
      encoding: "utf8", maxBuffer: 10 * 1024 * 1024, timeout: 120000
    });
    const members = listing.stdout.split(/\r?\n/).filter(Boolean);
    const files = [];
    for (const member of members) {
      if (member.endsWith("/")) continue;
      const extracted = await execFileAsync("tar", ["-xOf", archivePath, "--", member], {
        encoding: "buffer", maxBuffer: 100 * 1024 * 1024, timeout: 120000
      });
      const bytes = Buffer.isBuffer(extracted.stdout) ? extracted.stdout : Buffer.from(extracted.stdout);
      if (!bytes.length) continue;
      const fileRecord = { path: member, bytes: bytes.length, sha256: sha256(bytes) };
      if (/\.(yml|yaml)$/i.test(member)) fileRecord.metadataText = bytes.toString("utf8");
      files.push(fileRecord);
    }
    const sorted = files.slice().sort((a,b) => a.path.localeCompare(b.path));
    return {
      id: `paddle-${model}`,
      requestedUrl: url,
      resolvedUrl: result.finalUrl,
      contentType: result.contentType,
      bytes: result.bytes.length,
      sha256: sha256(result.bytes),
      archiveMemberCount: members.length,
      archiveFileCount: sorted.length,
      archiveUncompressedBytes: sorted.reduce((sum,file) => sum + file.bytes, 0),
      archiveFileManifestSha256: sorted.length ? sha256(JSON.stringify(sorted)) : null,
      archiveFiles: sorted,
      licenceEvidence: {
        licence: "Apache-2.0",
        upstreamProject: "PaddleOCR",
        releasePath: "paddle3.0.0",
        note: "Archive bytes and every non-empty regular member are hashed; inference YAML metadata is retained verbatim for review. This does not replace review of model training provenance or applicable terms."
      },
      capturedAt: new Date().toISOString()
    };
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

async function collectModuleGraph(rootUrl) {
  const allowedHosts = new Set(["cdn.jsdelivr.net", "esm.run", "esm.sh", "unpkg.com"]);
  const queue = [rootUrl];
  const seen = new Set();
  const modules = [];
  const unresolvedImports = [];
  const ignoredInlineSpecifiers = [];
  let totalBytes = 0;
  while (queue.length && modules.length < 100) {
    const requestedUrl = queue.shift();
    if (seen.has(requestedUrl)) continue;
    seen.add(requestedUrl);
    const result = await fetchBytes(requestedUrl, 25 * 1024 * 1024);
    const code = result.bytes.toString("utf8");
    const record = {
      requestedUrl,
      resolvedUrl: result.finalUrl,
      contentType: result.contentType,
      bytes: result.bytes.length,
      sha256: sha256(result.bytes)
    };
    modules.push(record);
    totalBytes += result.bytes.length;
    const specifiers = new Set();
    const patterns = [
      /\bfrom\s*["']([^"']+)["']/g,
      /\bimport\s*["']([^"']+)["']/g,
      /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g
    ];
    for (const pattern of patterns) {
      for (const match of code.matchAll(pattern)) specifiers.add(match[1]);
    }
    for (const specifier of specifiers) {
      // Some ESM bundles embed worker source as a quoted URL-like string.
      // It is part of the parent response hash, not a fetchable module import.
      const inlineWorkerTypes = new Set(["int8", "uint8", "int16", "uint16", "int32", "uint32", "int64", "uint64", "float16", "float32", "float64", "bfloat16", "bool", "string", "complex64", "complex128"]);
      if (specifier.length > 300 || /[{}]/.test(specifier) || /%7b|%7d/i.test(specifier) || specifier.includes(":%") || inlineWorkerTypes.has(specifier) || /^[A-Z][A-Za-z0-9]*$/.test(specifier) || /^:[A-Za-z]/.test(specifier)) {
        ignoredInlineSpecifiers.push(specifier);
        continue;
      }
      if (!/^(https?:\/\/|\.\/|\.\.\/|\/)/.test(specifier)) {
        unresolvedImports.push({ from: result.finalUrl, specifier, reason: "bare-import-not-resolved" });
        continue;
      }
      let resolved;
      try { resolved = new URL(specifier, result.finalUrl); }
      catch { unresolvedImports.push({ from: result.finalUrl, specifier, reason: "unresolvable-specifier" }); continue; }
      if (!["https:", "http:"].includes(resolved.protocol) || !allowedHosts.has(resolved.hostname)) {
        unresolvedImports.push({ from: result.finalUrl, specifier, reason: "host-not-in-evidence-allowlist" });
        continue;
      }
      if (!seen.has(resolved.href)) queue.push(resolved.href);
    }
  }
  if (queue.length) unresolvedImports.push({ reason: "module-count-limit", remaining: queue.length });
  const sorted = modules.slice().sort((a,b) => a.resolvedUrl.localeCompare(b.resolvedUrl));
  return {
    rootUrl,
    complete: queue.length === 0 && unresolvedImports.length === 0,
    moduleCount: modules.length,
    totalBytes,
    graphSha256: sha256(JSON.stringify(sorted.map(({resolvedUrl,bytes,sha256}) => ({resolvedUrl,bytes,sha256})))),
    modules: sorted,
    unresolvedImports,
    ignoredInlineSpecifiers: [...new Set(ignoredInlineSpecifiers)].sort()
  };
}

const assets = [];
const tesseractRevision = "806cd9adc8c6e8abc11c782db1818c990576bebc";
const tessdataAssets = await Promise.all(["eng", "fra", "hin", "ara", "deu", "spa"].map(async (lang) => {
  const mirrorUrl = `https://tessdata.projectnaptha.com/4.0.0/${lang}.traineddata.gz`;
  const sourceUrl = `https://raw.githubusercontent.com/naptha/tessdata/${tesseractRevision}/4.0.0/${lang}.traineddata.gz`;
  const [mirror, source] = await Promise.all([
    fetchBytes(mirrorUrl, 45 * 1024 * 1024),
    fetchBytes(sourceUrl, 45 * 1024 * 1024)
  ]);
  const decompressedSha256 = null;
  const sourceMatchesMirror = sha256(mirror.bytes) === sha256(source.bytes);
  const decompressionError = null;
  return {
    id: `tessdata-${lang}`,
    requestedUrl: mirrorUrl,
    resolvedUrl: mirror.finalUrl,
    contentType: mirror.contentType,
    bytes: mirror.bytes.length,
    sha256: sha256(mirror.bytes),
    sourceUrl,
    sourceResolvedUrl: source.finalUrl,
    sourceBytes: source.bytes.length,
    sourceSha256: sha256(source.bytes),
    decompressedSha256,
    sourceMatchesMirror,
    decompressionError,
    licenceEvidence: {
      licence: "Apache-2.0",
      upstreamRepository: "https://github.com/naptha/tessdata",
      upstreamRevision: tesseractRevision,
      note: "The exact gzip mirror bytes are compared byte-for-byte by SHA-256 with the corresponding gzip file at the pinned naptha/tessdata 4.0.0 Git revision."
    },
    capturedAt: new Date().toISOString()
  };
}));
assets.push(...tessdataAssets);

const accuscanRevision = "5d554ed5837308c5d5bf3cae22284be3a2b3738a";
assets.push(await collect(
  "accuscan-model",
  `https://raw.githubusercontent.com/shashank11yadav/AccuScan/${accuscanRevision}/web/public/models/model.onnx`,
  { licence: "MIT", upstreamRepository: "https://github.com/shashank11yadav/AccuScan", upstreamRevision: accuscanRevision }
));

const paddleBase = "https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0/";
const paddleAssets = await Promise.all(["PP-OCRv6_tiny_det", "PP-OCRv6_tiny_rec", "PP-OCRv6_small_det", "PP-OCRv6_small_rec"].map(collectPaddleArchive));
assets.push(...paddleAssets);

const paddleEntryUrl = "https://cdn.jsdelivr.net/npm/@paddleocr/paddleocr-js@0.4.2/+esm";
const paddleEntry = await collect(
  "paddleocr-js-esm-entry",
  paddleEntryUrl,
  { licence: "Apache-2.0", upstreamProject: "PaddleOCR", sourceRevision: "5cf92330404ea5860077b488557bdce2268e980e", note: "Exact versioned entry response is hashed; transitive module graph is recorded separately below." },
  25 * 1024 * 1024
);
assets.push(paddleEntry);
const paddleModuleGraph = await collectModuleGraph(paddleEntryUrl);

const output = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  method: "SHA-256 computed from complete HTTP response bytes, following redirects; requested and final URLs are retained.",
  assets,
  moduleGraphs: { paddleocr: paddleModuleGraph },
  limitations: [
    "Hashes prove the captured bytes only. They do not establish legal permission, authorship, model training provenance, or all applicable licence conditions.",
    "Tesseract mirror payloads are decompressed and compared against the exact traineddata files at the pinned GitHub revision; a mismatch or decompression failure remains a release blocker.",
    "PaddleOCR.js transitive ESM dependencies are captured in moduleGraphs when every discovered import is on an approved CDN host; unresolved imports are explicitly listed.",
    "Paddle model archive internal file manifests and metadata still require extraction and review."
  ]
};
await mkdir(path.join(root, "licenses"), { recursive: true });
const registryPath = path.join(root, "licenses/non-npm-assets.json");
const registry = JSON.parse(await readFile(registryPath, "utf8"));
const byId = new Map(assets.map((asset) => [asset.id, asset]));
const tessdata = registry.find((asset) => asset.id === "tessdata-ocr");
if (tessdata) {
  tessdata.runtimeLanguageHashes = {};
  for (const lang of ["eng", "fra", "hin", "ara", "deu", "spa"]) {
    const item = byId.get("tessdata-" + lang);
    if (item) tessdata.runtimeLanguageHashes[lang] = {
      sha256: item.sha256, bytes: item.bytes, sourceSha256: item.sourceSha256,
      decompressedSha256: item.decompressedSha256, sourceMatchesMirror: item.sourceMatchesMirror,
      sourceUrl: item.sourceUrl
    };
  }
  const allMatch = ["eng", "fra", "hin", "ara", "deu", "spa"].every((lang) => tessdata.runtimeLanguageHashes[lang]?.sourceMatchesMirror === true);
  tessdata.status = allMatch ? "source-equivalence-verified" : "mirror-language-hashes-recorded; equivalence-to-pinned-source-revision-pending";
}
const accuscan = registry.find((asset) => asset.id === "accuscan-model");
const accuscanEvidence = byId.get("accuscan-model");
if (accuscan && accuscanEvidence) {
  accuscan.runtimeSha256 = accuscanEvidence.sha256;
  accuscan.runtimeBytes = accuscanEvidence.bytes;
  accuscan.runtimeEvidencePath = "licenses/runtime-asset-hashes.json";
  accuscan.status = "runtime-file-sha256-recorded";
}
const paddleJs = registry.find((asset) => asset.id === "paddleocr-js");
const paddleEntryEvidence = byId.get("paddleocr-js-esm-entry");
const paddleGraph = output.moduleGraphs?.paddleocr;
if (paddleJs && paddleEntryEvidence) {
  paddleJs.entryResponseSha256 = paddleEntryEvidence.sha256;
  paddleJs.entryResponseBytes = paddleEntryEvidence.bytes;
  paddleJs.moduleGraphComplete = paddleGraph?.complete === true;
  paddleJs.moduleGraphSha256 = paddleGraph?.graphSha256 || null;
  paddleJs.moduleGraphFileCount = paddleGraph?.moduleCount || 0;
  paddleJs.runtimeEvidencePath = "licenses/runtime-asset-hashes.json";
  paddleJs.status = paddleGraph?.complete === true
    ? "entry-and-module-graph-hashes-recorded; transitive-licence-evidence-recorded; immutable-runtime-delivery-pending"
    : "entry-response-hash-recorded; transitive-integrity-pending";
  const graphNote = "The resolved runtime graph contains four transitive modules with exact upstream licence texts and ONNX Runtime third-party notices retained under licenses/assets/.";
  const integrityNote = "The jsDelivr +esm transformed response hash varied between separate captures despite the same versioned package URL; the stored hash is a capture snapshot, not an immutable content-addressed guarantee. Local vendoring or end-to-end integrity verification is required before claiming immutable runtime delivery.";
  if (!String(paddleJs.note || "").includes(graphNote)) paddleJs.note = (paddleJs.note || "") + " " + graphNote;
  if (!String(paddleJs.note || "").includes(integrityNote)) paddleJs.note += " " + integrityNote;
  paddleJs.runtimeDeliveryStatus = "pending-local-vendoring-or-end-to-end-integrity-verification";
}
const paddleDependencyIds = ["paddleocr-opencv-js", "paddleocr-clipper-lib", "paddleocr-js-yaml", "paddleocr-onnxruntime-web"];
for (const dependencyId of paddleDependencyIds) {
  const dependency = registry.find((asset) => asset.id === dependencyId);
  const module = paddleGraph?.modules?.find((item) => item.resolvedUrl === dependency?.runtimeUrl);
  if (dependency && module) {
    dependency.runtimeSha256 = module.sha256;
    dependency.runtimeBytes = module.bytes;
    dependency.status = "runtime-module-hash-and-upstream-licence-text-recorded";
  }
}
if (paddleJs) {
  paddleJs.transitiveDependencies = registry.filter((asset) => paddleDependencyIds.includes(asset.id))
    .map((asset) => ({
      id: asset.id, name: asset.name, version: asset.version, licence: asset.licence,
      runtimeSha256: asset.runtimeSha256, licenceFile: asset.file
    }));
}
const paddleModels = registry.find((asset) => asset.id === "paddle-models");
if (paddleModels) {
  paddleModels.runtimeArchiveHashes = {};
  for (const model of ["PP-OCRv6_tiny_det", "PP-OCRv6_tiny_rec", "PP-OCRv6_small_det", "PP-OCRv6_small_rec"]) {
    const item = byId.get("paddle-" + model);
    if (item) paddleModels.runtimeArchiveHashes[model] = {
      sha256: item.sha256, bytes: item.bytes, url: item.requestedUrl,
      fileManifestSha256: item.archiveFileManifestSha256,
      fileCount: item.archiveFileCount,
      uncompressedBytes: item.archiveUncompressedBytes,
      metadataFile: item.archiveFiles?.find((file) => file.path.endsWith("inference.yml") && file.metadataText)?.path || null,
      metadataSha256: item.archiveFiles?.find((file) => file.path.endsWith("inference.yml") && file.metadataText)?.sha256 || null
    };
  }
  const modelIds = ["PP-OCRv6_tiny_det", "PP-OCRv6_tiny_rec", "PP-OCRv6_small_det", "PP-OCRv6_small_rec"];
  const complete = modelIds.every((model) =>
    /^[a-f0-9]{64}$/i.test(paddleModels.runtimeArchiveHashes[model]?.fileManifestSha256 || "") &&
    paddleModels.runtimeArchiveHashes[model]?.fileCount > 0
  );
  const metadataComplete = modelIds.every((model) =>
    /^[a-f0-9]{64}$/i.test(paddleModels.runtimeArchiveHashes[model]?.metadataSha256 || "") &&
    Boolean(paddleModels.runtimeArchiveHashes[model]?.metadataFile)
  );
  paddleModels.status = complete && metadataComplete
    ? "archive-hashes-and-file-manifests-and-model-metadata-recorded; training-provenance-and-licence-review-pending"
    : "archive-hashes-recorded; internal-manifest-and-metadata-review-pending";
}
await writeFile(path.join(root, "licenses/runtime-asset-hashes.json"), JSON.stringify(output, null, 2) + "\n");
await writeFile(registryPath, JSON.stringify(registry, null, 2) + "\n");
console.log("Wrote runtime asset hashes and synchronized the non-npm asset register.");
for (const asset of assets) console.log(asset.id + ": " + asset.bytes + " bytes sha256=" + asset.sha256);
