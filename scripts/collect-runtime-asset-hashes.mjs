import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const headers = { "user-agent": "Docu-Blend-Studio-asset-evidence/1.0 (+https://github.com/K-21O2O9/Docu-Blend-Studio)" };

async function collect(id, url, licenceEvidence, maxBytes = 100 * 1024 * 1024) {
  const response = await fetch(url, { headers, redirect: "follow", signal: AbortSignal.timeout(180000) });
  if (!response.ok) throw new Error(`${id}: HTTP ${response.status} from ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > maxBytes) throw new Error(`${id}: invalid asset size ${bytes.length}`);
  return {
    id, requestedUrl: url, resolvedUrl: response.url,
    contentType: response.headers.get("content-type") || null,
    bytes: bytes.length, sha256: sha256(bytes),
    licenceEvidence,
    capturedAt: new Date().toISOString()
  };
}

const assets = [];
const tesseractRevision = "87416418657359cb625c412a48b6e1d6d41c29bd";
const tessdataAssets = await Promise.all(["eng", "fra", "hin", "ara", "deu", "spa"].map((lang) => collect(
  `tessdata-${lang}`,
  `https://tessdata.projectnaptha.com/4.0.0/${lang}.traineddata.gz`,
  { licence: "Apache-2.0", upstreamRepository: "https://github.com/tesseract-ocr/tessdata_fast", upstreamRevision: tesseractRevision, note: "Hash is of the live projectnaptha 4.0.0 mirror response; it does not independently prove that the mirror bytes equal the pinned GitHub revision." },
  45 * 1024 * 1024
)));
assets.push(...tessdataAssets);

const accuscanRevision = "5d554ed5837308c5d5bf3cae22284be3a2b3738a";
assets.push(await collect(
  "accuscan-model",
  `https://raw.githubusercontent.com/shashank11yadav/AccuScan/${accuscanRevision}/web/public/models/model.onnx`,
  { licence: "MIT", upstreamRepository: "https://github.com/shashank11yadav/AccuScan", upstreamRevision: accuscanRevision }
));

const paddleBase = "https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0/";
const paddleAssets = await Promise.all(["PP-OCRv6_tiny_det", "PP-OCRv6_tiny_rec", "PP-OCRv6_small_det", "PP-OCRv6_small_rec"].map((model) => collect(
  `paddle-${model}`,
  `${paddleBase}${model}_onnx_infer.tar`,
  { licence: "Apache-2.0", upstreamProject: "PaddleOCR", releasePath: "paddle3.0.0", note: "Archive hash establishes the exact bytes fetched from this versioned endpoint, not the archive's internal per-file inventory or training provenance." },
  45 * 1024 * 1024
)));
assets.push(...paddleAssets);

assets.push(await collect(
  "paddleocr-js-esm-entry",
  "https://cdn.jsdelivr.net/npm/@paddleocr/paddleocr-js@0.4.2/+esm",
  { licence: "Apache-2.0", upstreamProject: "PaddleOCR", sourceRevision: "5cf92330404ea5860077b488557bdce2268e980e", note: "Entry response only. Transitive import graph and every dependency response are not covered by this hash." },
  25 * 1024 * 1024
));

const output = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  method: "SHA-256 computed from complete HTTP response bytes, following redirects; requested and final URLs are retained.",
  assets,
  limitations: [
    "Hashes prove the captured bytes only. They do not establish legal permission, authorship, model training provenance, or all applicable licence conditions.",
    "Tesseract mirror hashes are not proof of equivalence to the separately pinned GitHub source revision until compared against the source files.",
    "PaddleOCR.js transitive ESM dependencies are not included in the entry-response hash.",
    "Paddle model archive internal file manifests and metadata still require extraction and review."
  ]
};
await mkdir(path.join(root, "licenses"), { recursive: true });
await writeFile(path.join(root, "licenses/runtime-asset-hashes.json"), JSON.stringify(output, null, 2) + "\n");
console.log(`Wrote ${assets.length} runtime asset hashes to licenses/runtime-asset-hashes.json`);
for (const asset of assets) console.log(`${asset.id}: ${asset.bytes} bytes sha256=${asset.sha256}`);
