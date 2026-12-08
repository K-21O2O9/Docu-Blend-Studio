import assert from "node:assert/strict";
import { onRequest } from "../functions/api/proxy.js";

const originalFetch = globalThis.fetch;
let calls = 0;

function request(url, { origin } = {}) {
  return new Request("https://studio.example" + url, {
    method: "GET",
    ...(origin ? { headers: { Origin: origin } } : {}),
  });
}

try {
  // No allowlist must fail closed without making an outbound request.
  calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new Error("Outbound fetch should not be reached.");
  };
  const disabled = await onRequest({
    request: request("/api/proxy?url=" + encodeURIComponent("https://cdn.example.com/a.png")),
    env: {},
  });
  assert.equal(disabled.status, 503);
  assert.equal(calls, 0);

  // An exact allowlisted host can return a valid asset.
  calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response(Uint8Array.from([0x89, 0x50, 0x4e, 0x47]), {
      status: 200,
      headers: { "Content-Type": "image/png", "Content-Length": "4" },
    });
  };
  const allowed = await onRequest({
    request: request("/api/proxy?url=" + encodeURIComponent("https://cdn.example.com/a.png")),
    env: { ASSET_PROXY_ALLOWED_HOSTS: "cdn.example.com" },
  });
  assert.equal(allowed.status, 200);
  assert.equal((await allowed.arrayBuffer()).byteLength, 4);
  assert.equal(calls, 1);
  assert.equal(allowed.headers.get("Access-Control-Allow-Origin"), null);

  // A sibling subdomain is not implicitly trusted.
  calls = 0;
  const sibling = await onRequest({
    request: request("/api/proxy?url=" + encodeURIComponent("https://evil.cdn.example.com/a.png")),
    env: { ASSET_PROXY_ALLOWED_HOSTS: "cdn.example.com" },
  });
  assert.equal(sibling.status, 403);
  assert.equal(calls, 0);

  // Plain HTTP is never accepted, even for an allowlisted host.
  calls = 0;
  const plainHttp = await onRequest({
    request: request("/api/proxy?url=" + encodeURIComponent("http://cdn.example.com/a.png")),
    env: { ASSET_PROXY_ALLOWED_HOSTS: "cdn.example.com" },
  });
  assert.equal(plainHttp.status, 403);
  assert.equal(calls, 0);

  // IP literals are rejected even if a caller tries to allow the host.
  const privateIp = await onRequest({
    request: request("/api/proxy?url=" + encodeURIComponent("http://127.0.0.1/private.png")),
    env: { ASSET_PROXY_ALLOWED_HOSTS: "127.0.0.1" },
  });
  assert.equal(privateIp.status, 403);

  // Redirects are revalidated; an allowlisted host cannot redirect to localhost.
  calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response(null, {
      status: 302,
      headers: { Location: "http://127.0.0.1/internal.png" },
    });
  };
  const redirect = await onRequest({
    request: request("/api/proxy?url=" + encodeURIComponent("https://cdn.example.com/a.png")),
    env: { ASSET_PROXY_ALLOWED_HOSTS: "cdn.example.com" },
  });
  assert.equal(redirect.status, 403);
  assert.equal(calls, 1);

  // Foreign origins are rejected unless explicitly configured.
  calls = 0;
  const foreignOrigin = await onRequest({
    request: request("/api/proxy?url=" + encodeURIComponent("https://cdn.example.com/a.png"), {
      origin: "https://attacker.example",
    }),
    env: { ASSET_PROXY_ALLOWED_HOSTS: "cdn.example.com" },
  });
  assert.equal(foreignOrigin.status, 403);
  assert.equal(calls, 0);

  // Exact origin allowlist returns only that origin, never wildcard CORS.
  globalThis.fetch = async () => new Response(Uint8Array.from([1, 2, 3]), {
    status: 200,
    headers: { "Content-Type": "image/png", "Content-Length": "3" },
  });
  const permittedOrigin = await onRequest({
    request: request("/api/proxy?url=" + encodeURIComponent("https://cdn.example.com/a.png"), {
      origin: "https://app.example",
    }),
    env: {
      ASSET_PROXY_ALLOWED_HOSTS: "cdn.example.com",
      ASSET_PROXY_ALLOWED_ORIGINS: "https://app.example",
    },
  });
  assert.equal(permittedOrigin.status, 200);
  assert.equal(permittedOrigin.headers.get("Access-Control-Allow-Origin"), "https://app.example");
  assert.notEqual(permittedOrigin.headers.get("Access-Control-Allow-Origin"), "*");

  console.log("Asset proxy security tests passed.");
} finally {
  globalThis.fetch = originalFetch;
}
