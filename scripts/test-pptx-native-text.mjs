import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
const candidate = html.slice(html.indexOf("function pptxCanApplyNativeTextEdit"), html.indexOf("async function applyPptxEditsToOriginal"));
assert.ok(candidate.includes("delete copy.text;delete copy.textHtml"), "text-only edits must compare all non-text visual properties");
assert.ok(!candidate.includes("pptxTextMarkupStyleFingerprint"), "contenteditable wrapper normalization must not force the PNG overlay fallback");
assert.ok(candidate.includes("function pptxSplitTextPreservingRunBoundaries"), "replacement must preserve rich-text run boundaries");
assert.ok(candidate.includes("function pptxPatchNativeTextShape"), "native OOXML text patcher must exist");
assert.ok(candidate.includes("const editedParagraphs=editedText.split('\\n')"), "paragraph boundaries must be validated before patching");
assert.ok(candidate.includes("entry.textNode.textContent=entry.value"), "edited words must replace the original XML text nodes");
assert.ok(candidate.includes("All paragraphs/runs are validated before the first mutation"), "patching must validate the whole shape before changing XML");
const save = html.slice(html.indexOf("async function applyPptxEditsToOriginal"), html.indexOf("async function makeODP"));
const nativeCall = save.indexOf("pptxPatchNativeTextShape(slideDoc,shapeId,oldObjects[0],currentObjects[0],i+1)");
const hideCall = save.indexOf("pptxHideShapeById(slideDoc,shapeId,i+1)");
assert.ok(nativeCall >= 0 && hideCall > nativeCall, "native replacement must be attempted before the overlay fallback");
assert.ok(save.slice(nativeCall, hideCall).includes("changedCount++;continue"), "successful native replacement must skip overlay creation");
console.log("Native PowerPoint text replacement regression checks passed.");
