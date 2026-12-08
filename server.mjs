import { createServer } from "node:http";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { createReadStream, existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { onRequest as proxyHandler } from "./functions/api/proxy.js";
import { onRequest as tessdataHandler } from "./functions/api/tessdata/[lang].js";
import { onRequest as backblazeHandler } from "./functions/api/backblaze.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(root, "public");
const indexSource = readFileSync(path.join(publicDir, "index.html"), "utf8");
const inlineScripts = [...indexSource.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
for (let i = 0; i < inlineScripts.length; i++) {
  const attrs = inlineScripts[i][1] || "";
  const source = inlineScripts[i][2] || "";
  if (!source.trim() || /\bsrc\s*=/.test(attrs)) continue;
  try { new vm.Script(source, { filename: "public/index.html:inline-script-" + i }); }
  catch (error) { console.error("[Docu Blend] Inline JavaScript syntax error:", error.stack || error); throw error; }
}

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST || "0.0.0.0";

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".wasm": "application/wasm",
  ".gz": "application/gzip",
  ".onnx": "application/octet-stream"
};

async function sendApiResponse(response, res) {
  res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
  if (response.body) {
    const bytes = Buffer.from(await response.arrayBuffer());
    res.end(bytes);
  } else {
    res.end();
  }
}

async function handleApi(req, res, url) {
  let body;
  if (req.method !== "GET" && req.method !== "HEAD") {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 55 * 1024 * 1024) throw new Error("Request body exceeds the 55 MiB server limit.");
      chunks.push(chunk);
    }
    body = Buffer.concat(chunks);
  }
  const request = new Request(url, {
    method: req.method,
    headers: req.headers,
    ...(body ? { body, duplex: "half" } : {})
  });
  const env = { ASSET_PROXY_ALLOWED_HOSTS: process.env.ASSET_PROXY_ALLOWED_HOSTS || "", ASSET_PROXY_ALLOWED_ORIGINS: process.env.ASSET_PROXY_ALLOWED_ORIGINS || "", TESSDATA_ALLOWED_ORIGINS: process.env.TESSDATA_ALLOWED_ORIGINS || "" };

  if (url.pathname.startsWith("/api/cloud/")) {
    const response = await backblazeHandler({ request, env: process.env, params: {} });
    return sendApiResponse(response, res);
  }

  if (url.pathname === "/api/proxy") {
    const response = await proxyHandler({ request, env, params: {} });
    return sendApiResponse(response, res);
  }

  if (url.pathname === "/api/proxy-image") {
    const response = await proxyHandler({ request, env: { ...env, ASSET_PROXY_IMAGE_ONLY: "1" }, params: {} });
    return sendApiResponse(response, res);
  }

  const match = /^\/api\/tessdata\/([^/]+)$/.exec(url.pathname);
  if (match) {
    const response = await tessdataHandler({
      request,
      env,
      params: { lang: match[1] }
    });
    return sendApiResponse(response, res);
  }

  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Not found");
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

    if (url.pathname === "/health") {
      const ready = existsSync(path.join(publicDir, "index.html"));
      res.writeHead(ready ? 200 : 503, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      });
      return res.end(JSON.stringify({ status: ready ? "ok" : "degraded", service: "docu-blend-studio", staticAssets: ready }));
    }

    if (url.pathname.startsWith("/api/")) {
      return await handleApi(req, res, url);
    }

    let relative = decodeURIComponent(url.pathname);
    if (relative === "/") relative = "/index.html";
    const filePath = path.resolve(publicDir, "." + relative);

    if (!filePath.startsWith(publicDir + path.sep) && filePath !== path.join(publicDir, "index.html")) {
      res.writeHead(403);
      return res.end("Forbidden");
    }

    if (!existsSync(filePath) || !statSync(filePath).isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Not found");
    }

    const headers = {
      "Content-Type": mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()"
    };
    if (req.headers["x-forwarded-proto"] === "https") headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
    res.writeHead(200, headers);
    if (req.method === "HEAD") return res.end();
    createReadStream(filePath).pipe(res);
  } catch (error) {
    console.error("Docu Blend Studio request failed:", error);
    if (!res.headersSent) res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Internal server error");
  }
});

server.listen(port, host, () => {
  const address = server.address();
  const activePort = typeof address === "object" && address ? address.port : port;
  console.log(`Docu Blend Studio is running at http://${host}:${activePort}`);
});
