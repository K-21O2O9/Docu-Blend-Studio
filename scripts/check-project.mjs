import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const checks = [
  "server.mjs",
  "functions/api/proxy.js",
  "functions/api/proxy-image.js",
  "functions/api/tessdata/[lang].js",
  "src/utils/assetProxy.js",
  "public/src/utils/assetProxy.js",
  "scripts/test-pptx-native-text.mjs",
  "scripts/test-pptx-assets.mjs",
  "scripts/test-pptx-resource-guard.mjs",
  "scripts/test-server-integration.mjs",
  "scripts/copy-vendor-dependencies.mjs",
  "scripts/prepare-public.mjs"
];

for (const file of checks) {
  const result = spawnSync(process.execPath, ["--check", path.join(root, file)], { encoding: "utf8" });
  if (result.status !== 0) {
    process.stderr.write(result.stderr || result.stdout || `Syntax check failed: ${file}\n`);
    process.exit(result.status || 1);
  }
}

const html = await readFile(path.join(root, "public/index.html"), "utf8");

const inlineScripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter(([, attrs, body]) => !/\bsrc\s*=/.test(attrs) && body.trim());
for (const [index, [, , source]] of inlineScripts.entries()) {
  const result = spawnSync(process.execPath, ["--check"], { input: source, encoding: "utf8" });
  if (result.status !== 0) {
    process.stderr.write(result.stderr || result.stdout || "Inline application script " + (index + 1) + " failed syntax validation.\n");
    process.exit(result.status || 1);
  }
}

if (html.includes('id="pc-engine-report"')) {
  throw new Error("The internal format-engine diagnostic panel must not appear in the user interface.");
}
if (!html.includes("pc-download-fallback") || !html.includes("If the download did not start")) {
  throw new Error("The verified, user-clickable download fallback is missing.");
}
if (!html.includes("savedFile.size!==expectedSize")) {
  throw new Error("File System Access exports must verify the committed byte count.");
}
if (!html.includes("odtXmlToHtml(xml,zip)") || !html.includes("rtfToHtml(bytesToText(buffer))")) {
  throw new Error("ODT rich-content and RTF formatting import adapters are not connected.");
}
if (!html.includes("stableWorkbookEditSignature") || !html.includes("originalEditorContent===c.content") || !html.includes("originalWorkbookSignature===stableWorkbookEditSignature(c.workbook)")) {
  throw new Error("Unchanged DOCX/ODT/RTF and workbook exports must preserve the exact original source bytes.");
}
if (!html.includes("generatePptxBlobFromZip") || !html.includes("outputType:'uint8array'") || !html.includes("mimeType:MIME.pptx")) {
  throw new Error("PowerPoint exports must generate awaited, MIME-typed byte arrays before creating a Blob.");
}
if (!html.includes("ZIP end-of-central-directory record is missing") || !html.includes("PowerPoint export byte mismatch")) {
  throw new Error("PowerPoint ZIP byte-integrity verification is missing.");
}
for (const required of ["/api/proxy?url=", "/vendor/pdfjs/pdf.worker.min.js", "/api/tessdata/", "PageCraftAssetProxy"]) {
  if (!html.includes(required)) throw new Error(`The HTML integration is missing ${required}`);
}


const assetChecks = [
  "materializeExternalPptxImages",
  "extractPptxMediaAssets",
  "PageCraftPptxFonts",
  "inlineCssFonts",
  "mediaRelId",
  "inspectCanvasSvgResources",
  "resolvePptxTextHtml"
];
for (const token of assetChecks) {
  if (!html.includes(token)) throw new Error("PowerPoint automatic resource pipeline is missing " + token);
}
if (!html.includes("Carlito") || !html.includes("Arimo") || !html.includes("Caladea") || !html.includes("Cousine")) {
  throw new Error("Metric-compatible PowerPoint font fallback mappings are incomplete.");
}
const proxySource = await readFile(path.join(root, "functions/api/proxy.js"), "utf8");
const serverSource = await readFile(path.join(root, "server.mjs"), "utf8");
const assetSource = await readFile(path.join(root, "src/utils/assetProxy.js"), "utf8");
if (!proxySource.includes("ASSET_PROXY_IMAGE_ONLY") || !serverSource.includes("/api/proxy-image") || !assetSource.includes("toProxiedImageUrl")) {
  throw new Error("The same-origin image-only proxy is not fully wired.");
}

console.log("PageCraft source checks passed.");
