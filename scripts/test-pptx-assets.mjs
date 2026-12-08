import assert from "node:assert/strict";
import { onRequest } from "../functions/api/proxy-image.js";

const originalFetch = globalThis.fetch;
try {
  globalThis.fetch = async () => new Response(Uint8Array.from([0x89, 0x50, 0x4e, 0x47]), {
    status: 200,
    headers: { "Content-Type": "image/png", "Content-Length": "4" }
  });
  const imageResponse = await onRequest({
    request: new Request("https://docu-blend-studio.test/api/proxy-image?url=" + encodeURIComponent("https://cdn.example.com/image.png")),
    env: { ASSET_PROXY_ALLOWED_HOSTS: "cdn.example.com" }
  });
  assert.equal(imageResponse.status, 200, "image-only proxy should allow a public image");
  assert.match(imageResponse.headers.get("content-type") || "", /^image\/png/i);
  assert.equal((await imageResponse.arrayBuffer()).byteLength, 4);

  globalThis.fetch = async () => new Response(Uint8Array.from([0, 1, 2]), {
    status: 200,
    headers: { "Content-Type": "font/woff2", "Content-Length": "3" }
  });
  const fontResponse = await onRequest({
    request: new Request("https://docu-blend-studio.test/api/proxy-image?url=" + encodeURIComponent("https://cdn.example.com/font.woff2")),
    env: { ASSET_PROXY_ALLOWED_HOSTS: "cdn.example.com" }
  });
  assert.equal(fontResponse.status, 415, "image-only proxy must reject font files");

  const privateResponse = await onRequest({
    request: new Request("https://docu-blend-studio.test/api/proxy-image?url=" + encodeURIComponent("http://127.0.0.1/private.png")),
    env: { ASSET_PROXY_ALLOWED_HOSTS: "cdn.example.com" }
  });
  assert.equal(privateResponse.status, 403, "image-only proxy must reject private-network targets");

  console.log("PPTX linked-image proxy tests passed.");
} finally {
  globalThis.fetch = originalFetch;
}
