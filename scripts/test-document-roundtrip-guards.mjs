import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
const match = html.match(/function stableWorkbookEditSignature\(book\)\s*\{[\s\S]*?\n      \}/);
assert.ok(match, "the workbook source-preservation signature must exist");
const context = {};
vm.runInNewContext(match[0] + "\nglobalThis.signature = stableWorkbookEditSignature;", context);
const signature = context.signature;

const original = {
  SheetNames: ["Sheet1"],
  Sheets: { Sheet1: { "!ref": "A1:B2", A1: { t: "s", v: "Title", s: 2 }, B1: { t: "n", v: 42 }, A2: { t: "n", v: 7, f: "SUM(B1:B1)" } } }
};
const baseline = signature(original);
assert.equal(signature(JSON.parse(JSON.stringify(original))), baseline, "unchanged workbook content must have a stable signature");

const changedValue = structuredClone(original);
changedValue.Sheets.Sheet1.B1.v = 43;
assert.notEqual(signature(changedValue), baseline, "cell edits must invalidate the original-file preservation path");

const changedFormula = structuredClone(original);
changedFormula.Sheets.Sheet1.A2.f = "B1*2";
assert.notEqual(signature(changedFormula), baseline, "formula edits must invalidate the original-file preservation path");

const addedCell = structuredClone(original);
addedCell.Sheets.Sheet1.C3 = { t: "s", v: "Added" };
assert.notEqual(signature(addedCell), baseline, "new cells must invalidate the original-file preservation path");

const renamedSheet = structuredClone(original);
renamedSheet.SheetNames[0] = "Renamed";
renamedSheet.Sheets.Renamed = renamedSheet.Sheets.Sheet1;
delete renamedSheet.Sheets.Sheet1;
assert.notEqual(signature(renamedSheet), baseline, "sheet renames must invalidate the original-file preservation path");

console.log("Non-PowerPoint source-preservation regression tests passed.");
