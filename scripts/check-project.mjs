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
  "src/utils/documentIntegrity.js",
  "public/src/utils/documentIntegrity.js",
  "scripts/test-document-integrity.mjs",
  "scripts/test-pptx-native-text.mjs",
  "scripts/test-pptx-assets.mjs",
  "scripts/test-pptx-resource-guard.mjs",
  "scripts/test-server-integration.mjs",
  "scripts/copy-vendor-dependencies.mjs",
  "scripts/prepare-public.mjs",
  "scripts/collect-third-party-licenses.mjs",
  "scripts/verify-licenses.mjs"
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
const visibleDownloadManagerChecks = [
  "let pageCraftActiveDownloadUrl=null;",
  "const url=URL.createObjectURL(downloadPayload);",
  "panel.append(close);",
  "link.href=url;",
  "link.download=safeName;",
  "link.textContent='Download '+safeName",
  "openLink.target='_blank';",
  "openLink.textContent='Open / Save copy';",
  "link.setAttribute('type',downloadPayload.type||'application/octet-stream');",
  "panel.hidden=false;",
  "z-index:2147483647!important",
  "visibility:visible!important",
  "panel.focus({preventScroll:true})",
  "link.addEventListener('click'",
  "Download requested · '+safeName"
];
for (const token of visibleDownloadManagerChecks) {
  if (!html.includes(token)) throw new Error("The single visible Save As Download Manager is missing " + token);
}
if (html.includes("PageCraftTaskProgress.offerDownload") || html.includes("PageCraftTaskProgress.clearDownload")) {
  throw new Error("Save As must not create a second competing download panel or link owner.");
}
if (!html.includes("original PDF data is missing from this editing session")) {
  throw new Error("PDF export must explain missing source data instead of silently returning.");
}
const downloadBlobStart = html.indexOf("async function downloadBlob");
const downloadBlobEnd = html.indexOf("async function verifyDownloadPayload", downloadBlobStart);
const downloadBlobSource = html.slice(downloadBlobStart, downloadBlobEnd);
if (downloadBlobStart < 0 || downloadBlobEnd < 0 ||
    !downloadBlobSource.includes("link.addEventListener('click'") ||
    !downloadBlobSource.includes("Download requested · '+safeName") ||
    !downloadBlobSource.includes("Tap Download to save the edited file.") ||
    !downloadBlobSource.includes("link.download=safeName;") ||
    downloadBlobSource.includes("link.click();") ||
    !downloadBlobSource.includes("document.body.appendChild(panel)")) {
  throw new Error("Save As must attach a visible user-activated Download link for the verified Blob and must not rely on an asynchronous synthetic click.");
}
if (!html.includes("Share / Save to Files") || !html.includes("navigator.canShare({files:[shareFile]})")) {
  throw new Error("The supported mobile share/save fallback is missing.");
}
if (!html.includes("verifyDownloadPayload") || !html.includes("PDFDocument.load(await verifiedBlob.arrayBuffer())") || !html.includes("byte for byte") || !html.includes("Integrity.blobsEqual(blob,verifiedBlob)")) {
  throw new Error("Export payload verification and PDF reparsing are missing.");
}
const progressPanelChecks = [
  "const PageCraftTaskProgress = (() => {",
  "function finish(message)",
  "function hide(){",
  "if(panel)panel.hidden=true;",
  "return Object.freeze({start,update,finish,fail,hide});"
];
for (const token of progressPanelChecks) {
  if (!html.includes(token)) throw new Error("The export/OCR progress panel is missing " + token);
}
const pptxRecoveryChecks = [
  "const isPptxBlob=String(blob.type||'').split(';')[0].toLowerCase()",
  "if(!isPptxBlob)",
  "const approved=confirm('Docu Blend Studio could not complete the source-preserving PowerPoint export:",
  "const rebuilt=await makePPTX(c.slides||[],c.slideSettings||{})",
  "mergePptxSlidesPreservingSource(c.pptxBuffer,rebuilt)",
  "A standalone compatibility deck was generated.",
  "warnings.push('Slide '+(i+1)+': the browser importer recovered "
];
for (const token of pptxRecoveryChecks) {
  if (!html.includes(token)) throw new Error("PowerPoint export recovery guard is missing " + token);
}
if (!html.includes("inspectPptxZipBytes(new Uint8Array(buffer),'PowerPoint export')") ||
    !html.includes("PowerPoint package is missing presentation relationships.") ||
    !html.includes("PowerPoint validation failed: '+sourcePart+' references missing part ")) {
  throw new Error("PPTX ZIP integrity, required package parts and internal relationship validation must remain mandatory.");
}

const nonEmptyExportChecks = [
  "const generatedBytes=await blob.arrayBuffer();",
  "generatedBytes.byteLength!==blob.size",
  "could not be read back completely. The download was cancelled.",
  "new Blob([generatedBytes],{type:blob.type||MIME[c.ext]||'application/octet-stream'})",
  "const downloadPayload=blob.slice(0,blob.size,blob.type||'application/octet-stream')",
  "URL.createObjectURL(downloadPayload)",
  "The PDF generator returned no document bytes",
  "const pdfReadback=await outputBlob.arrayBuffer()"
];
for (const token of nonEmptyExportChecks) {
  if (!html.includes(token)) throw new Error("Non-empty export byte-attachment guard is missing " + token);
}
if (!html.includes("Download Manager") || !html.includes("Download '+safeName") ||
    !html.includes("Open / Save copy") ||
    !html.includes("panel.replaceChildren(managerHeading,managerTrack,message,link,openLink)") ||
    !html.includes("if(!panel.isConnected||!link.isConnected||!openLink.isConnected||link.href!==url||link.download!==safeName)")) {
  throw new Error("The visible Download Manager, primary Download button, and cross-browser Open / Save fallback are missing.");
}
if (!html.includes("const local=typeof rawProgress==='number'&&Number.isFinite(rawProgress)?rawProgress:null") ||
    !html.includes("PageCraftTaskProgress.update(status,typeof p==='number'&&Number.isFinite(p)?p:null)")) {
  throw new Error("OCR progress must only show percentages reported by the OCR engine.");
}


if ((html.match(/const targetHandle=null;/g)||[]).length!==2 || !html.includes("const deliveryState=delivery.method==='file-system'?'Saved and verified: ':'Download button ready: ';")) {
  throw new Error("Every multi-format Save As must use the visible Download Manager button and must not reference an undeclared file handle.");
}
if (!html.includes("bind('pc-pptx-add-image','click',()=>$('pc-pptx-image-file').click())") ||
    !html.includes("bind('pc-pptx-image-file','change',e=>{if(e.target.files?.[0])insertPptxImage(e.target.files[0]);e.target.value='';}") ||
    !html.includes("function insertPptxImage(file)") ||
    !html.includes("reader.readAsDataURL(file)") ||
    !html.includes("pptxMarkChanged();renderSlides();renderSlideProperties();scheduleSave();")) {
  throw new Error("PowerPoint image insertion must open the picker, embed selected image bytes, update the slide model and persist the edit.");
}

const saveAsDeliveryChecks = [
  "Save As always uses the verified Download Manager",
  "Save As always delivers through the verified Download Manager",
  "MultiFormatEngine.deliverExport(outputBlob,outputName,targetHandle,(stage,p)=>",
  "deliverExport(blob,name,targetHandle,(stage,p)=>",
  "userActionRequired:true",
  "Download requested · '+safeName"
];
for (const token of saveAsDeliveryChecks) {
  if (!html.includes(token)) throw new Error("Verified Save As delivery is missing " + token);
}
const supportedSaveAsFormats = [
  "pdf","docx","odt","rtf","txt","md","xlsx","xls","xlsm","csv","tsv","ods",
  "pptx","odp","html","htm","css","xml","json","png","jpg","jpeg","webp","bmp","svg","tif","tiff"
];
const extensionStart = html.indexOf("const EXTENSIONS = [");
const extensionEnd = html.indexOf("];", extensionStart);
if (extensionStart < 0 || extensionEnd < 0) throw new Error("The supported format registry is missing.");
const registeredFormats = new Set([...html.slice(extensionStart, extensionEnd + 2).matchAll(/'([a-z0-9]+)'/g)].map(match => match[1]));
for (const extension of supportedSaveAsFormats) {
  if (!registeredFormats.has(extension)) throw new Error("Save As does not register the " + extension.toUpperCase() + " format.");
}
const multiFormatExportStart = html.indexOf("async function exportCurrent(options={})");
const multiFormatExportEnd = html.indexOf("async function restoreSession", multiFormatExportStart);
const multiFormatExport = html.slice(multiFormatExportStart, multiFormatExportEnd);
if (multiFormatExportStart < 0 || multiFormatExportEnd < 0 ||
    !multiFormatExport.includes("deliverExport(blob,name,targetHandle") ||
    !multiFormatExport.includes("await ExportReliabilityEngine.validateArtifact(blob,outputExtension)")) {
  throw new Error("Every non-PDF format must pass through the shared verified Save As delivery path.");
}
const pdfExportStart = html.indexOf("async exportPDF(options = {})");
const pdfExportEnd = html.indexOf("      renderMissingPdfTextEdits(", pdfExportStart);
const pdfExport = html.slice(pdfExportStart, pdfExportEnd);
if (pdfExportStart < 0 || pdfExportEnd < 0 || !pdfExport.includes("MultiFormatEngine.deliverExport(outputBlob,outputName,targetHandle") || !pdfExport.includes("MultiFormatEngine.setStatus(")) {
const multiFormatApiStart = html.indexOf("return {init,importFile,exportCurrent");
const multiFormatApiEnd = html.indexOf("};", multiFormatApiStart);
if (multiFormatApiStart < 0 || multiFormatApiEnd < 0 || !html.slice(multiFormatApiStart, multiFormatApiEnd).includes("deliverExport,setStatus")) {
  throw new Error("The PDF export cannot access the shared multi-format delivery and status helpers.");
}
  throw new Error("PDF must pass through the same verified Download Manager as every other format.");
}
if (html.includes("Download started:")) {
  throw new Error("The UI must not claim a browser download has started before the user taps the download link.");
}
if (!html.includes("confidence>=86") || !html.includes("await disposePaddleEngine()")) {
  throw new Error("The second-model OCR cross-check and low-memory model release are missing.");
}

const progressUiChecks = [
  "const PageCraftTaskProgress = (() => {",
  "track.setAttribute('role','progressbar')",
  "PageCraftTaskProgress.start('Download Manager'",
  "async function verifyDownloadPayload(blob,name,onProgress)",
  "const expectedSize=blob.size,parts=[],chunkSize=4*1024*1024",
  "supportsSavePicker()",
  "activeWorkerLogger=typeof logger==='function'?logger:null;",
  "logger:dynamicLogger",
  "PageCraftTaskProgress.start('OCR Progress','Preparing PDF page '",
  "const combined=Number.isFinite(p)?((page-1+Math.max(0,Math.min(1,p)))/pageCount):null;",
  "PageCraftTaskProgress.start('OCR Progress','Preparing image for text recognition…')",
  "PageCraftTaskProgress.finish('Image OCR complete · '+result.total+' text lines detected')"
];
for (const token of progressUiChecks) {
  if (!html.includes(token)) throw new Error("Download/OCR progress regression guard is missing " + token);
}
if (!html.includes("const mobile=/Android|iPhone|iPad|iPod/i.test(ua)||touchMac;") ||
    !html.includes("progress:null")) {
  throw new Error("Mobile exports must avoid unsupported save-picker writes and unsupported OCR percentages must remain indeterminate.");
}

const paddleStart = html.indexOf("paddleBest={lines,score:scoreOcrResult(lines)");
const tesseractStart = html.indexOf("let best=null;", paddleStart);
if (paddleStart < 0 || tesseractStart < 0 ||
    html.slice(paddleStart, tesseractStart).includes("return paddleBest;") ||
    !html.slice(paddleStart, tesseractStart).includes("cross-checking OCR with a second model")) {
  throw new Error("PaddleOCR must be independently cross-checked with Tesseract.js before returning a result.");
}
for (const removedSaveControl of ['id="pc-save-file"','id="uf-save"','id="btn-drawer-export"']) {
  if (html.includes(removedSaveControl)) throw new Error("A duplicate Save/Export control remains: " + removedSaveControl);
}
if (!html.includes('id="pc-save-as"') || html.includes("exportCurrent({save:true}")) {
  throw new Error("All formats must use the single Save As flow.");
}

if (html.includes("if(options.saveAs && PageCraftFileIO.supportsSavePicker())") ||
    html.includes("await PageCraftFileIO.chooseSave(outputName,'pdf')") ||
    html.includes("await PageCraftFileIO.chooseSave(saveName,actualOutputExt)")) {
  throw new Error("Save As must consistently show the verified Download Manager button instead of bypassing it with a native picker.");
}
const pptxImageChecks = [
  "function insertPptxImage(file)",
  "mimeByExtension={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',svg:'image/svg+xml',webp:'image/webp'}",
  "bind('pc-pptx-image-file','change'",
  "dataUrl.startsWith('data:image/')",
  "selected.dataUrl=dataUrl",
  "pptxMarkChanged();renderSlides();renderSlideProperties();scheduleSave();",
  "Choose a PNG, JPG, GIF, SVG or WebP image."
];
for (const token of pptxImageChecks) {
  if (!html.includes(token)) throw new Error("PowerPoint image insertion or persistence is missing " + token);
}


if (!html.includes("const deltaImage=actualImages.find(o=>/^Docu Blend Studio Edited Elements - Slide /i.test(String(o.name||'')))") ||
    !html.includes("Docu Blend Studio visual edit layer by name") ||
    !html.includes("if(!hasVisualDelta){")) {
  throw new Error("PPTX round-trip validation must identify composed visual edit layers while keeping importer-only mismatches non-fatal.");
}
for (const token of ["await writable.write({type:'write',position:offset,data:bytes})","const expectedSize=blob.size,chunkSize=1024*1024","outputBlob.size!==outputBytes.byteLength"]) {
  if (!html.includes(token)) throw new Error("Export byte-integrity protection is missing " + token);
}
for (const token of ["tool!=='view'&&tool!=='text-select'","span.dataset.pcPdfOcr='true'","ToolController.setActiveTool('text-select')","PADDLE_MODEL_CACHE","PADDLE_MODEL_BASE='https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0/'","textDetectionModelAsset:{url:detUrl}"]) {
  if (!html.includes(token)) throw new Error("Selectable PDF OCR or version-pinned OCR model loading is missing " + token);
}
if (html.includes("https://huggingface.co/PaddlePaddle/") || html.includes("resolve/main/")) {
  throw new Error("Paddle OCR model loading must not use mutable Hugging Face main-branch fallbacks.");
}
if (!html.includes("savedFile.size!==expectedSize")) {
  throw new Error("File System Access exports must verify the committed byte count.");
}
if (!html.includes("generatePptxBlobFromZip") || !html.includes("outputType:'uint8array'") || !html.includes("mimeType:MIME.pptx")) {
  throw new Error("PowerPoint exports must generate awaited, MIME-typed byte arrays before creating a Blob.");
}
if (!html.includes("ZIP end-of-central-directory record is missing") || !html.includes("PowerPoint export byte mismatch")) {
  throw new Error("PowerPoint ZIP byte-integrity verification is missing.");
}
for (const required of ["/api/proxy?url=", "/vendor/pdfjs/pdf.min.mjs", "/vendor/pdfjs/pdf.worker.min.mjs", "/api/tessdata/", "PageCraftAssetProxy", "/src/utils/documentIntegrity.js", "renderMissingPdfTextEdits", "modifiedPageNumbers", "recognitionQueue", "saveTargetHandle"]) {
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

const reliabilityChecks = [
  "for (const pageNumber of modifiedSet)",
  "lastValidationWarning",
  "lastValidationError",
  "PDF export failed: ",
  "PADDLE_MODULE_URL",
  "paddleModulePromise=null;throw error",
  "const prefix=lowMemory?'PP-OCRv6_tiny':'PP-OCRv6_small'",
  "textDetectionModelAsset:{url:detUrl}",
  "cross-checking OCR with a second model",
  "paddleBest.score>=best.score",
  "Tesseract.js fallback",
  "function insertPptxImage(file)",
  "field('Width (%)','w'",
  "field('Height (%)','h'",
  "objectImageDataUrl(obj,{required:true",
  "pptxAddDeltaPicture",
  "textMeasure.measureText",
  "pcSlideTextClip"
];
for (const token of reliabilityChecks) {
  if (!html.includes(token)) throw new Error("Document export/recognition regression guard is missing " + token);
}
if (html.includes("for (let pageNumber = 1; pageNumber <= verificationDoc.numPages; pageNumber++)")) {
  throw new Error("PDF export verification must not rasterize every unchanged page.");
}
if (html.includes('alert("Export failed. Your work is saved locally.");')) {
  throw new Error("PDF export errors must show the actual failure instead of a generic alert.");
}
const proxySource = await readFile(path.join(root, "functions/api/proxy.js"), "utf8");
const serverSource = await readFile(path.join(root, "server.mjs"), "utf8");
const assetSource = await readFile(path.join(root, "src/utils/assetProxy.js"), "utf8");
if (!proxySource.includes("ASSET_PROXY_IMAGE_ONLY") || !serverSource.includes("/api/proxy-image") || !assetSource.includes("toProxiedImageUrl")) {
  throw new Error("The same-origin image-only proxy is not fully wired.");
}

// Export regression guards.
// A document with two adjacent blocks is the normal case; the DOCX/ODT round-trip
// validators must compare recovered words, not line-break representation.
if (!html.includes("function comparableDocumentText") ||
    !html.includes("expected=comparableDocumentText(plainTextFromMarkup(c.content||''))") ||
    !html.includes("actual=comparableDocumentText(recovered)")) {
  throw new Error("DOCX/ODT export round-trip validation must compare recovered words without line-break artefacts.");
}
// An untouched BMP/TIFF import is stored as decoded bytes; it must be re-encoded
// before being delivered with a PNG name and MIME type.
if (!html.includes("originalMatchesOutput") ||
    !html.includes("!changed&&Math.abs(q-.92)<.001&&originalMatchesOutput")) {
  throw new Error("Image export must not relabel non-PNG source bytes as PNG.");
}
// DOCX headings must keep their outline level; styles.xml already defines Heading1-6.
if (!html.includes("ppr=heading+jc") || !html.includes("'<w:pStyle w:val=\"Heading'")) {
  throw new Error("DOCX export must map h1-h6 to Word Heading styles.");
}
// JSZip defaults blob output to application/zip; writers must declare their real MIME type.
for (const token of ["mimeType:MIME.docx", "mimeType:MIME.odt", "mimeType:MIME.odp"]) {
  if (!html.includes(token)) throw new Error("Office/OpenDocument export is missing its declared MIME type: " + token);
}

// Legal pages must stay responsive: one shared stylesheet, no inline <style>,
// a device-width viewport, and the legal document link boxes on every page.
const legalPages = ["terms.html", "privacy.html", "third-party-notices.html", "third-party-licenses.html", "license-proof.html"];
for (const page of legalPages) {
  const source = await readFile(path.join(root, "public", page), "utf8");
  if (!source.includes('<link rel="stylesheet" href="/legal.css">')) {
    throw new Error(`Legal page ${page} must load the shared stylesheet /legal.css.`);
  }
  if (!source.includes("width=device-width")) {
    throw new Error(`Legal page ${page} must declare a device-width viewport.`);
  }
  if (/<style[\s>]/i.test(source)) {
    throw new Error(`Legal page ${page} must not carry inline styles that bypass the responsive sheet.`);
  }
  if (!source.includes('class="legal-cards"') && page !== "third-party-licenses.html" && page !== "license-proof.html") {
    throw new Error(`Legal page ${page} must keep the legal document link boxes.`);
  }
  if (!source.includes('class="legal-bar"')) {
    throw new Error(`Legal page ${page} must keep the legal navigation bar.`);
  }
}
const legalStylesheet = await readFile(path.join(root, "public", "legal.css"), "utf8");
for (const token of ["minmax(min(100%,", "@media (max-width: 40rem)", "overflow-wrap: anywhere", "@media print"]) {
  if (!legalStylesheet.includes(token)) {
    throw new Error("public/legal.css lost a responsive rule: " + token);
  }
}
if (/min-width:\s*(\d{3,})px/.test(legalStylesheet)) {
  throw new Error("public/legal.css must not use fixed pixel min-widths that break narrow screens.");
}

// The licence registers must stay machine-checkable and point at https sources.
const assetRegister = JSON.parse(await readFile(path.join(root, "licenses", "non-npm-assets.json"), "utf8"));
if (!Array.isArray(assetRegister) || assetRegister.length < 10) {
  throw new Error("licenses/non-npm-assets.json must register the fonts, OCR data and models.");
}
for (const asset of assetRegister) {
  if (!asset.id || !asset.licence || !asset.name) throw new Error("Asset register entry is missing id/name/licence: " + JSON.stringify(asset));
  if (asset.proofUrl && !String(asset.proofUrl).startsWith("https://")) {
    throw new Error("Asset proof URL must be https: " + asset.id);
  }
}
const provenance = JSON.parse(await readFile(path.join(root, "licenses", "fallback", "provenance.json"), "utf8"));
for (const [key, entry] of Object.entries(provenance)) {
  if (!entry || !entry.kind || !entry.file) throw new Error("Licence provenance record is incomplete: " + key);
}
const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
if (!pkg.scripts || !pkg.scripts["licenses:verify"]) {
  throw new Error("package.json must keep the licenses:verify script.");
}

// Opening or creating a document must not be blocked when the previous document's
// autosave fails (private windows, blocked IndexedDB or a full quota).
const importStart = html.indexOf("async function importFile(file,fileHandle=null)");
const createStart = html.indexOf("async function createBlank(ext,options={})");
for (const [label, start] of [["importFile", importStart], ["createBlank", createStart]]) {
  if (start < 0) throw new Error(label + " must exist so opening documents stays guarded.");
  const next = html.indexOf("\n      async function", start + 20);
  const body = html.slice(start, next > start ? next : start + 4000);
  if (!body.includes("try{await saveSession();}catch(error){console.warn('Previous session could not be saved")) {
    throw new Error(label + " must catch a failed autosave instead of aborting the open action.");
  }
}
if (!html.includes("if(failedState)failedState.textContent='Export failed — no file was saved'")) {
  throw new Error("A failed export must clear the stale Download ready label.");
}

// Cell styling must actually be packaged: the pinned SheetJS community build writes no
// styles, so the exporter has to inject them and must fall back safely.
if (!html.includes("async function writeXlsxStyles(bytes,workbook)")) {
  throw new Error("The spreadsheet style packager is missing.");
}
if (!html.includes("if(bookType==='xlsx'||bookType==='xlsm')payload=await writeXlsxStyles(output,c.workbook)")) {
  throw new Error("XLSX/XLSM export must run the style packager.");
}
if (!html.includes("return bytes;") || !html.includes("Spreadsheet cell styles could not be packaged")) {
  throw new Error("The spreadsheet style packager must fall back to the untouched workbook.");
}
// PowerPoint paragraph-structure edits must stay native instead of forcing a rebuild.
if (!html.includes("function pptxRebuildNativeParagraphs(txBody,paragraphs,nextTexts,specs)")) {
  throw new Error("Native paragraph rebuilding is required for paragraph-count edits.");
}
if (!html.includes("return pptxRebuildNativeParagraphs(txBody,paragraphs,nextParagraphs,pptxMarkupRunSpecs(currentObject))")) {
  throw new Error("A paragraph-count change must rebuild the text body natively.");
}
if (!html.includes("function pptxMarkupRunSpecs(obj)")) {
  throw new Error("Rebuilt paragraphs must carry the editor's inline run formatting.");
}
// Imported workbook formatting must be read from the package, not silently dropped.
if (!html.includes("async function importXlsxCellStyles(bytes,workbook)")) {
  throw new Error("Imported spreadsheet cell styles must be read.");
}
if (!html.includes("if(ext==='xlsx'||ext==='xlsm')await importXlsxCellStyles(buffer,c.workbook)")) {
  throw new Error("XLSX/XLSM import must restore cell styles.");
}
// A reconstructed overlay that rendered no text must abort the export.
if (!html.includes("await pptxVerifyOverlayInk(png,render.width,render.height,deltaObjects,i+1)")) {
  throw new Error("Reconstructed PowerPoint layers must be checked for visible text.");
}
const overlayCheckAt = html.indexOf("await pptxVerifyOverlayInk(png");
const deltaPictureAt = html.indexOf("await pptxAddDeltaPicture(zip,slideDoc,slidePart,png,i+1,oldW,oldH)");
if (overlayCheckAt < 0 || deltaPictureAt < 0 || overlayCheckAt > deltaPictureAt) {
  throw new Error("The overlay text check must run before the layer is attached.");
}
// Editor text must have one canonical source across writer, renderer and validator.
const plainTextStart = html.indexOf("function pptxPlainTextForExport(obj)");
const plainTextEnd = html.indexOf("async function slideToSvg", plainTextStart);
const plainTextBody = html.slice(plainTextStart, plainTextEnd);
if (plainTextStart < 0 || plainTextEnd < 0 || !plainTextBody.includes("resolvePptxTextHtml(obj?.textHtml||'')")) {
  throw new Error("pptxPlainTextForExport must read the rich markup first.");
}
if (plainTextBody.indexOf("resolvePptxTextHtml") > plainTextBody.indexOf("obj?.text??''")) {
  throw new Error("Plain text must not be preferred over the rich markup the writer uses.");
}
// Text validation must read runs paragraph-by-paragraph: PowerPoint splits one word
// across runs, so joining every run with a space invents word breaks and fails valid
// slides. It must also accept text that the package stores outside the slide part
// (layout/master inherited text boxes) instead of reporting that text as lost.
const nativeTextAt = html.indexOf("async function pptxSlideNativeText");
const nativeTextBody = html.slice(html.indexOf("function pptxTextFromDocument"), nativeTextAt);
if (!html.includes("function pptxTextFromDocument(doc)")) {
  throw new Error("Native PowerPoint text must be read per paragraph, not run-by-run.");
}
const pptxValidatorAt = html.indexOf("async function validatePptxExport");
const pptxValidator = html.slice(pptxValidatorAt, html.indexOf("function validateImageBlob", pptxValidatorAt));
if (pptxValidatorAt < 0 || /localName==='t'\)\.map\(node=>node\.textContent\|\|''\)\.join\(' '\)/.test(pptxValidator)) {
  throw new Error("Runs must not be joined with inserted spaces when validating text.");
}
if (!nativeTextBody.includes("parent&&parent.localName!=='p'")) {
  throw new Error("Run text must be grouped inside its paragraph before comparison.");
}
if (!html.includes("function comparablePptxText(value)")) {
  throw new Error("PowerPoint text comparison must ignore whitespace and typographic splits.");
}
if (!html.includes("if(originPart&&originPart!==slideParts[i]&&zip.file(originPart))")) {
  throw new Error("Validation must check the package part a text box was imported from.");
}
const originPartAt = html.indexOf("if(originPart&&originPart!==slideParts[i]&&zip.file(originPart))");
const textFailureAt = html.indexOf("PowerPoint text validation failed");
if (originPartAt < 0 || textFailureAt < 0 || originPartAt > textFailureAt) {
  throw new Error("Inherited layout/master text must be checked before an export is failed.");
}
if (!html.includes("const partTextCache=new Map(),slideParts=[]")) {
  throw new Error("Package part text must be cached across the validation pass.");
}

console.log("Docu Blend Studio source checks passed.");
