import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const child = spawn(process.execPath, [path.join(root, "server.mjs")], {
  cwd: root,
  env: { ...process.env, PORT: "0", HOST: "127.0.0.1", ASSET_PROXY_ALLOWED_HOSTS: "cdn.jsdelivr.net,fonts.googleapis.com,fonts.gstatic.com" },
  stdio: ["ignore", "pipe", "pipe"]
});

let output = "";
let port = 0;
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Docu Blend Studio server did not start within 12 seconds.\n" + output)), 12000);
    child.once("error", error => { clearTimeout(timer); reject(error); });
    child.stdout.on("data", chunk => {
      output += chunk.toString();
      const match = output.match(/Docu Blend Studio is running at http:\/\/127\.0\.0\.1:(\d+)/);
      if (match && !port) { port = Number(match[1]); clearTimeout(timer); resolve(); }
    });
    child.stderr.on("data", chunk => { output += chunk.toString(); });
    child.once("exit", code => {
      if (!port) { clearTimeout(timer); reject(new Error("Docu Blend Studio server exited before becoming ready (" + code + ").\n" + output)); }
    });
  });

  const base = "http://127.0.0.1:" + port;
  const health = await fetch(base + "/health");
  assert.equal(health.status, 200, "Render health endpoint must return HTTP 200");
  const healthBody = await health.json();
  assert.equal(healthBody.status, "ok");
  assert.equal(healthBody.staticAssets, true);

  const app = await fetch(base + "/");
  assert.equal(app.status, 200, "the app entry point must be served");
  assert.match(await app.text(), /Docu Blend Studio/i, "the current product name must be present in the app entry page");

  const helper = await fetch(base + "/src/utils/assetProxy.js");
  assert.equal(helper.status, 200, "the browser asset helper must be served from the same origin");
  assert.match(await helper.text(), /PageCraftAssetProxy/);

  const missingTarget = await fetch(base + "/api/proxy");
  assert.equal(missingTarget.status, 400, "the proxy route must be connected to the API handler");

  const privateTarget = await fetch(base + "/api/proxy-image?url=" + encodeURIComponent("http://127.0.0.1/private.png"));
  assert.equal(privateTarget.status, 403, "the image proxy must reject local-network targets");

  console.log("Docu Blend Studio server integration checks passed:", JSON.stringify({ port, health: health.status, app: app.status, helper: helper.status, proxy: missingTarget.status, blockedImage: privateTarget.status }));
} finally {
  child.kill("SIGTERM");
}
