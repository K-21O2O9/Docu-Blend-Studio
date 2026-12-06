import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import PptxGenJS from "pptxgenjs";

// 1x1 transparent PNG used as an embedded slide image.
const PNG_DATA = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const pptx = new PptxGenJS();
pptx.defineLayout({ name: "PAGECRAFT_CUSTOM", width: 13.333, height: 7.5 });
pptx.layout = "PAGECRAFT_CUSTOM";

// Slide 1 mirrors the run array makePPTX() builds from the editor markup:
// mixed bold/italic/colour runs, two paragraphs and an explicit line break.
const slide1 = pptx.addSlide();
slide1.background = { color: "FFFFFF" };
slide1.addText([
  { text: "Revenue Overview Q4", options: { fontSize: 24, color: "202020", fontFace: "Arial" } },
  { text: "", options: { breakLine: true } },
  { text: "Bold statement", options: { bold: true, fontSize: 18, color: "202020" } },
  { text: " and ", options: { fontSize: 18, color: "202020" } },
  { text: "italic note", options: { italic: true, fontSize: 18, color: "202020" } },
  { text: "", options: { breakLine: true } },
  { text: "Red 32px line", options: { fontSize: 24, color: "C81E4A" } }
], { x: 0.7, y: 0.6, w: 11, h: 2.2, margin: 0.05, wrap: true, fit: "shrink", valign: "mid", breakLine: false });

// Slide 2 adds a second text box, a shape and an image so object coverage is
// asserted alongside text.
const slide2 = pptx.addSlide();
slide2.addText("Quarterly Revenue", { x: 2, y: 1, w: 6, h: 1, fontSize: 22, color: "202020" });
slide2.addText("second paragraph", { x: 2, y: 3, w: 6, h: 1, fontSize: 22, color: "202020" });
slide2.addShape(pptx.ShapeType.ellipse, { x: 2, y: 4.6, w: 2, h: 1, fill: { color: "FCE7F3" }, line: { color: "BE123C", width: 1.5 } });
slide2.addImage({ data: PNG_DATA, x: 8, y: 4.6, w: 1, h: 1, altText: "Fixture image" });

const bytes = await pptx.write({ outputType: "uint8array", compression: true });
assert.ok(bytes instanceof Uint8Array && bytes.byteLength > 1000, "the writer must return real PPTX bytes");

const zip = await JSZip.loadAsync(bytes);
const slidePaths = Object.keys(zip.files).filter(path => /^ppt\/slides\/slide[^/]+\.xml$/i.test(path)).sort();
assert.equal(slidePaths.length, 2, "both slides must be written");

const slideXml = {};
for (const path of slidePaths) slideXml[path] = await zip.file(path).async("string");

const allText = slidePaths.map(path => [...slideXml[path].matchAll(/<a:t>(.*?)<\/a:t>/g)].map(match => match[1]).join(" ")).join(" ");
for (const expected of ["Revenue Overview Q4", "Bold statement", "italic note", "Red 32px line", "Quarterly Revenue", "second paragraph"]) {
  assert.ok(allText.includes(expected), 'slide XML must contain the text "' + expected + '"');
}

// Formatting must survive as real OOXML run properties, not just plain text.
assert.match(slideXml[slidePaths[0]], /<a:rPr[^>]*b="1"/, "bold runs must carry b=\"1\"");
assert.match(slideXml[slidePaths[0]], /<a:rPr[^>]*i="1"/, "italic runs must carry i=\"1\"");
assert.match(slideXml[slidePaths[0]], /<a:srgbClr val="C81E4A"/, "run colour must be written as a solid sRGB colour");
assert.match(slideXml[slidePaths[0]], /sz="2400"/, "24pt text must be written as sz=\"2400\"");
assert.match(allText, /Bold statement and italic note|Bold statement\s+and\s+italic note/, "adjacent runs must remain in reading order");
assert.match(slideXml[slidePaths[1]], /<p:sp>/, "shapes must be written as OOXML shapes");
assert.match(slideXml[slidePaths[1]], /<p:pic>/, "images must be written as OOXML pictures");
assert.ok(Object.keys(zip.files).some(path => /^ppt\/media\//.test(path) && !zip.files[path].dir), "the embedded image must be stored in package media");

// Source guards: the app must fail an export that loses editor text instead of
// only logging a warning, and the writer must keep its plain-text fallback.
const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
const visualDeltaStart = html.indexOf("async function pptxSlideHasVisualDelta");
assert.ok(visualDeltaStart >= 0, "source-preserving export must detect reconstruction layers from actual slide XML");
const visualDeltaEnd = html.indexOf("async function validatePptxExport", visualDeltaStart);
assert.ok(visualDeltaEnd > visualDeltaStart, "visual reconstruction detector must precede PPTX validation");
const visualDeltaDetector = html.slice(visualDeltaStart, visualDeltaEnd);
assert.match(visualDeltaDetector, /localName!==['\"]cNvPr['\"]/, "reconstruction detection must inspect non-visual shape properties in slide XML");
assert.match(visualDeltaDetector, /PageCraft Edited Elements - Slide/, "reconstruction detection must use the exporter-owned slide marker");
assert.match(visualDeltaDetector, /parent\.localName==='pic'/, "the marker must belong to an actual picture element");
const markerRegexSource = visualDeltaDetector.match(/\\/^PageCraft Edited Elements - Slide (.*?)\\$\\/i/);
assert.ok(markerRegexSource, "the reconstruction marker must include a slide-number pattern");
const markerNamePattern = new RegExp("^PageCraft Edited Elements - Slide " + markerRegexSource[1] + "$", "i");
assert.ok(markerNamePattern.test("PageCraft Edited Elements - Slide 15"), "the actual slide 15 reconstruction marker must be recognised");
assert.ok(!markerNamePattern.test("PageCraft Edited Elements - Slide \\\\d"), "marker detection must not match the literal escape sequence instead of a slide number");
const validatorStart = html.indexOf("async function validatePptxExport");
assert.ok(validatorStart >= 0, "validatePptxExport must exist");
const validator = html.slice(validatorStart, html.indexOf("function validateImageBlob", validatorStart));
assert.match(validator, /pptxSlideNativeText\(zip,slideParts\[i\]\)/, "validation must read text from the written slide XML");
assert.match(validator, /await pptxSlideHasVisualDelta\(zip,slideParts\[i\]\)/, "validation must detect reconstructed slides from the actual slide XML, not importer output");
assert.doesNotMatch(validator, /actualObjects\.some\(o=>\^?\/\^PageCraft Edited Elements/, "validation must not rely on the browser importer's reconstructed-object list to detect visual-delta slides");
assert.match(validator, /throw new Error\('PowerPoint text validation failed/, "missing slide text must abort the export");
assert.doesNotMatch(validator, /was not recovered by the browser importer/, "missing text must no longer be a warning only");
const helperAt = html.indexOf("async function pptxSlideNativeText");
assert.ok(helperAt >= 0 && helperAt < validatorStart, "the slide-text reader must be defined before validation");
assert.match(html, /const fallback=pptxPlainTextForExport\(obj\)/, "the writer must fall back to canonical plain text when runs resolve to nothing");

console.log("PPTX content-fidelity regression checks passed:", JSON.stringify({ slides: slidePaths.length, bytes: bytes.byteLength }));
