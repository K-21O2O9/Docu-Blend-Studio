const MAX_BYTES = 25 * 1024 * 1024;
const ALLOWED_MIME = [
  /^image\//i,
  /^font\//i,
  /^text\/css(?:;|$)/i,
  /^application\/(?:font-woff|x-font-ttf|vnd\.ms-fontobject|octet-stream|wasm|gzip|x-gzip)(?:;|$)/i
];
const MIME_BY_EXTENSION = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml', ico: 'image/x-icon',
  css: 'text/css; charset=utf-8', woff: 'font/woff', woff2: 'font/woff2',
  ttf: 'font/ttf', otf: 'font/otf', eot: 'application/vnd.ms-fontobject',
  wasm: 'application/wasm', onnx: 'application/octet-stream', gz: 'application/gzip'
};

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      ...extra
    }
  });
}

function isIPv4Literal(host) {
  return /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host);
}

function isSafePublicHostname(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
  if (!host || host.length > 253) return false;
  if (host.includes(':') || host.startsWith('[') || isIPv4Literal(host)) return false;
  if (!host.includes('.') || !/^[a-z0-9.-]+$/.test(host)) return false;
  if (host.startsWith('.') || host.endsWith('.') || host.includes('..')) return false;
  const blockedSuffixes = ['.localhost', '.local', '.internal', '.home', '.lan', '.test', '.invalid', '.example'];
  if (blockedSuffixes.some(suffix => host === suffix.slice(1) || host.endsWith(suffix))) return false;
  if (host === 'localhost' || host === 'metadata.google.internal') return false;
  return true;
}

function parseAllowlist(value) {
  return String(value || '').split(',')
    .map(item => item.trim().toLowerCase().replace(/\.$/, ''))
    .filter(Boolean);
}

function validateTarget(raw, allowlist) {
  let target;
  try { target = new URL(raw); } catch { throw new Error('Invalid target URL.'); }
  if (target.protocol !== 'https:') throw new Error('Only HTTPS asset URLs are supported.');
  if (target.username || target.password) throw new Error('URLs containing credentials are blocked.');
  if (target.port && target.port !== '443') throw new Error('Non-standard destination ports are blocked.');
  if (!isSafePublicHostname(target.hostname)) throw new Error('Private, local, or IP-literal hosts are blocked.');

  // Exact host matching avoids accidentally trusting every subdomain of a broad parent domain.
  const host = target.hostname.toLowerCase().replace(/\.$/, '');
  if (!allowlist.includes(host)) throw new Error('This exact asset host is not in ASSET_PROXY_ALLOWED_HOSTS.');
  target.hash = '';
  return target;
}

function allowedContentType(value, url) {
  let mime = String(value || '').split(';')[0].trim().toLowerCase();
  if (!mime || mime === 'application/octet-stream') {
    const ext = url.pathname.split('.').pop()?.toLowerCase();
    const inferred = MIME_BY_EXTENSION[ext];
    if (!inferred) return null;
    mime = inferred.split(';')[0];
  }
  return ALLOWED_MIME.some(pattern => pattern.test(mime)) ? mime : null;
}

async function readLimited(response, maxBytes) {
  const declared = Number(response.headers.get('content-length') || 0);
  if (declared > maxBytes) throw new Error('Asset exceeds the proxy size limit.');
  if (!response.body) return new Uint8Array();

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > maxBytes) {
        await reader.cancel('Asset size limit exceeded.');
        throw new Error('Asset exceeds the proxy size limit.');
      }
      chunks.push(part.value);
    }
  } finally {
    try { reader.releaseLock(); } catch (_) {}
  }

  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.byteLength; }
  return output;
}

async function fetchUpstream(target, method) {
  // Redirects are deliberately rejected. Following them safely would require
  // validating the destination again and controlling DNS resolution at each hop.
  return fetch(target.href, {
    method,
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: {
      'Accept': 'image/*,font/*,text/css,application/octet-stream,application/wasm,application/gzip;q=0.8',
      'User-Agent': 'Docu-Blend-Studio-Asset-Proxy/1.0'
    },
    cf: { cacheEverything: true, cacheTtl: 86400 }
  });
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return json({ error: 'Method not allowed.' }, 405, { Allow: 'GET, HEAD' });
  }

  const allowlist = parseAllowlist(env?.ASSET_PROXY_ALLOWED_HOSTS);
  if (!allowlist.length) {
    return json({ error: 'Asset proxy is disabled until ASSET_PROXY_ALLOWED_HOSTS is configured.' }, 503);
  }

  const incoming = new URL(request.url);
  const rawTarget = incoming.searchParams.get('url');
  if (!rawTarget) return json({ error: 'Missing ?url= parameter.' }, 400);

  let target;
  try { target = validateTarget(rawTarget, allowlist); }
  catch (error) { return json({ error: error.message }, 403); }

  try {
    const upstream = await fetchUpstream(target, request.method);
    if (!upstream.ok) {
      return json({ error: 'Upstream asset request failed.' }, upstream.status);
    }

    const mime = allowedContentType(upstream.headers.get('content-type'), target);
    if (!mime) return json({ error: 'The upstream resource is not an allowed asset type.' }, 415);
    if (env?.ASSET_PROXY_IMAGE_ONLY && !mime.startsWith('image/')) {
      return json({ error: 'This endpoint only accepts image assets.' }, 415);
    }

    const headers = new Headers({
      'Content-Type': mime,
      'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Referrer-Policy': 'no-referrer'
    });
    const length = upstream.headers.get('content-length');
    if (length) headers.set('Content-Length', length);
    const etag = upstream.headers.get('etag');
    const modified = upstream.headers.get('last-modified');
    if (etag) headers.set('ETag', etag);
    if (modified) headers.set('Last-Modified', modified);

    if (request.method === 'HEAD') return new Response(null, { status: 200, headers });

    const bytes = await readLimited(upstream, MAX_BYTES);
    if (!bytes.byteLength) return json({ error: 'The upstream asset was empty.' }, 502);
    headers.set('Content-Length', String(bytes.byteLength));
    return new Response(bytes, { status: 200, headers });
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    return json({
      error: timedOut
        ? 'The asset request timed out.'
        : 'The asset could not be fetched. The host may be unavailable or may have returned a redirect.'
    }, 502);
  }
}
