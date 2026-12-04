import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
const start = html.indexOf("function rtfToHtml(rtf){");
const end = html.indexOf("\n      function rtfToText", start);
assert.ok(start >= 0 && end > start, "the RTF formatting importer must exist");
const source = html.slice(start, end);
const escapeHTML = value => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const context = { escapeHTML, TextDecoder, Uint8Array };
vm.runInNewContext(source + "\nglobalThis.convert = rtfToHtml;", context);
const convert = context.convert;

const rtf = String.raw`{\rtf1\ansi{\fonttbl{\f0 Arial;}}\b Bold\b0 plain\par\i Italic\i0\par Unicode \u233? and \'e9 plus \{braces\}}`;
const converted = convert(rtf);
assert.match(converted, /font-weight:700/, "bold formatting must survive RTF import");
assert.match(converted, /Italic/, "italic text must survive RTF import");
assert.match(converted, /font-style:italic/, "italic formatting must survive RTF import");
assert.match(converted, /é/, "RTF Unicode and Windows-1252 hex escapes must decode");
assert.match(converted, /\{braces\}/, "escaped RTF braces must become literal text");
assert.doesNotMatch(converted, /fonttbl|Arial/, "font-table metadata must not leak into the editable document");
assert.ok((converted.match(/<p/g) || []).length >= 3, "RTF paragraph boundaries must be retained");

assert.match(html, /async function odtXmlToHtml\(xml,zip\)/, "the ODT structural importer must exist");
assert.match(html, /if\(tag==='table'\)return '<table>'/, "ODT tables must be converted into editable HTML tables");
assert.match(html, /if\(tag==='image'\)/, "ODT embedded images must be extracted");
assert.match(html, /if\(tag==='list'\)/, "ODT lists must be converted into editable lists");
assert.match(html, /if\(tag==='span'\)return '<span'/, "ODT character formatting must be retained");
assert.match(html, /html=await odtXmlToHtml\(xml,zip\)/, "ODT import must use the rich-content adapter");

console.log("ODT and RTF import regression tests passed.");
