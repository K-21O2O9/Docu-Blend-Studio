import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const indexPath = path.join(projectRoot, "public", "index.html");
const html = readFileSync(indexPath, "utf8");
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
const failures = [];
let checked = 0;

for (let index = 0; index < scripts.length; index += 1) {
  const attributes = scripts[index][1] || "";
  const source = scripts[index][2] || "";
  if (!source.trim() || /\bsrc\s*=/.test(attributes)) continue;

  try {
    new vm.Script(source, { filename: "public/index.html:inline-script-" + index });
    checked += 1;
  } catch (error) {
    failures.push({ index, message: error.message, stack: error.stack });
  }
}

if (checked === 0) {
  throw new Error("No inline JavaScript was checked in public/index.html.");
}

if (failures.length) {
  for (const failure of failures) {
    console.error("[Docu Blend] Inline script " + failure.index + " is invalid:\\n" + (failure.stack || failure.message));
  }
  process.exitCode = 1;
} else {
  console.log("[Docu Blend] Validated " + checked + " inline JavaScript blocks.");
}
