import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = await readFile(path.join(root, "public/index.html"), "utf8");

const fontResolver = html.match(/function canvasSafeFontFamily\(value\)\s*\{([\s\S]*?)\n\s*\}/)?.[1] || "";
assert.ok(fontResolver, "SVG export must have an explicit local-font resolver");
assert.match(fontResolver, /Arial, Helvetica, sans-serif/, "normal text must use a local system font stack");
assert.match(fontResolver, /monospace/, "monospaced text must use a local system font");
assert.match(fontResolver, /Georgia, serif/, "serif text must use a local system font");

const rasterizerStart = html.indexOf("async function svgToPngBlob(");
assert.notEqual(rasterizerStart, -1, "SVG rasterizer must exist");
const rasterizerEnd = html.indexOf("\n      async function exportPptxSlideImages", rasterizerStart);
assert.notEqual(rasterizerEnd, -1, "SVG rasterizer boundary must exist");
const rasterizer = html.slice(rasterizerStart, rasterizerEnd);
assert.match(rasterizer, /sanitizeCanvasSvgResources\(svg\)/, "SVG rasterization must sanitize resources at the final boundary");
assert.match(rasterizer, /inspectCanvasSvgResources\(safeSvg\)/, "SVG rasterization must reject unresolved external resources");
assert.doesNotMatch(rasterizer, /injectPptxFontsIntoSvg/, "remote font-face CSS must not be injected into SVG image documents");
assert.match(rasterizer, /PowerPoint export could not rasterize/, "canvas security failures must provide an actionable diagnostic");
assert.match(html, /function inspectCanvasSvgResources\(/, "independent SVG resource inspection must be present");
assert.match(html, /Remaining references:/, "diagnostics must list any unresolved resource references");

console.log("PPTX SVG resource-isolation regression checks passed.");
