import assert from "node:assert/strict";
import { onRequest } from "../functions/api/proxy-image.js";

const originalFetch = globalThis.fetch;
try {
  const allowlist = { ASSET_PROXY_ALLOWED_HOSTS: "cdn.example.com" };
  globalThis.fetch = async () => new Response(Uint8Array.from([0x89, 0x50, 0x4e, 0x47]), {
    status: 200,
    headers: { "Content-Type": "image/png", "Content-Length": "4" }
  });

  const imageResponse = await onRequest({
    request: new Request("https://docublend.test/api/proxy-image?url=" + encodeURIComponent("https://cdn.example.com/image.png")),
    env: allowlist
  });
  assert.equal(imageResponse.status, 200, "an explicitly allowlisted public HTTPS image should be accepted");
  assert.match(imageResponse.headers.get("content-type") || "", /^image\/png/i);
  assert.equal((await imageResponse.arrayBuffer()).byteLength, 4);
  assert.equal(imageResponse.headers.get("access-control-allow-origin"), null, "wildcard CORS must not be sent");

  const disabledResponse = await onRequest({
    request: new Request("https://docublend.test/api/proxy-image?url=" + encodeURIComponent("https://cdn.example.com/image.png")),
    env: {}
  });
  assert.equal(disabledResponse.status, 503, "the proxy must fail closed when no allowlist is configured");

  const httpResponse = await onRequest({
    request: new Request("https://docublend.test/api/proxy-image?url=" + encodeURIComponent("http://cdn.example.com/image.png")),
    env: allowlist
  });
  assert.equal(httpResponse.status, 403, "plain HTTP destinations must be rejected");

  const subdomainResponse = await onRequest({
    request: new Request("https://docublend.test/api/proxy-image?url=" + encodeURIComponent("https://evil.cdn.example.com/image.png")),
    env: allowlist
  });
  assert.equal(subdomainResponse.status, 403, "subdomains must not inherit an exact hostname allowlist entry");

  globalThis.fetch = async () => new Response(Uint8Array.from([0, 1, 2]), {
    status: 200,
    headers: { "Content-Type": "font/woff2", "Content-Length": "3" }
  });
  const fontResponse = await onRequest({
    request: new Request("https://docublend.test/api/proxy-image?url=" + encodeURIComponent("https://cdn.example.com/font.woff2")),
    env: allowlist
  });
  assert.equal(fontResponse.status, 415, "image-only proxy must reject font files");

  const privateResponse = await onRequest({
    request: new Request("https://docublend.test/api/proxy-image?url=" + encodeURIComponent("https://127.0.0.1/private.png")),
    env: allowlist
  });
  assert.equal(privateResponse.status, 403, "IP-literal targets must be rejected");

  console.log("Asset proxy security tests passed.");
} finally {
  globalThis.fetch = originalFetch;
}
