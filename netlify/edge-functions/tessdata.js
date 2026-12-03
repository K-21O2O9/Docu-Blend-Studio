const LANG_RE = /^[a-z]{3,6}(?:_[A-Za-z]{2,4})?$/i;
const MAX_BYTES = 45 * 1024 * 1024;

function response(message, status, headers = {}) {
  return new Response(message, {
    status,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
      "X-Content-Type-Options": "nosniff",
      ...headers
    }
  });
}

export default async function tessdata(request) {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000",
    "X-Content-Type-Options": "nosniff"
  };

  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (!["GET", "HEAD"].includes(request.method)) {
    return response("Method not allowed", 405, { ...cors, Allow: "GET, HEAD, OPTIONS" });
  }

  const pathname = new URL(request.url).pathname;
  const prefix = "/api/tessdata/";
  const requestedFile = pathname.startsWith(prefix) ? pathname.slice(prefix.length) : "";
  const match = /^([a-z]{3,6}(?:_[A-Za-z]{2,4})?)\.traineddata\.gz$/i.exec(requestedFile);
  if (!match || !LANG_RE.test(match[1])) return response("Invalid OCR language identifier", 400, cors);

  const lang = match[1];
  const source = `https://tessdata.projectnaptha.com/4.0.0/${encodeURIComponent(lang)}.traineddata.gz`;

  try {
    const upstream = await fetch(source, {
      method: request.method,
      redirect: "error",
      headers: { Accept: "application/gzip,application/octet-stream;q=0.9,*/*;q=0.5" }
    });

    if (!upstream.ok) {
      return response("OCR language data is unavailable", upstream.status, {
        ...cors,
        "Cache-Control": "no-store"
      });
    }

    const size = Number(upstream.headers.get("content-length") || 0);
    if (size > MAX_BYTES) return response("OCR language data exceeds the size limit", 413, cors);

    const headers = new Headers({
      ...cors,
      "Content-Type": "application/gzip"
    });
    if (size) headers.set("Content-Length", String(size));

    if (request.method === "HEAD") return new Response(null, { status: 200, headers });
    if (!upstream.body) return response("OCR language data was empty", 502, cors);

    // Stream the pack instead of buffering it in memory. This is important for
    // large OCR languages and avoids serverless response-size/buffer limits.
    let total = 0;
    const limitedBody = upstream.body.pipeThrough(new TransformStream({
      transform(chunk, controller) {
        total += chunk.byteLength;
        if (total > MAX_BYTES) {
          controller.error(new Error("OCR language data exceeds the size limit"));
          return;
        }
        controller.enqueue(chunk);
      }
    }));

    return new Response(limitedBody, { status: 200, headers });
  } catch (_) {
    return response("OCR language data could not be retrieved", 502, {
      ...cors,
      "Cache-Control": "no-store"
    });
  }
}

export const config = {
  path: "/api/tessdata/*"
};
