const MAX_BYTES = 25 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const REDIRECT_CODES = new Set([301, 302, 303, 307, 308]);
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
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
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
  // Reject all literal IPs (including IPv6), localhost, single-label names,
  // and common private/special-use DNS suffixes.
  if (host.includes(':') || host.startsWith('[') || isIPv4Literal(host)) return false;
  if (!host.includes('.') || !/^[a-z0-9.-]+$/.test(host)) return false;
  if (host.startsWith('.') || host.endsWith('.') || host.includes('..')) return false;
  const blockedSuffixes = ['.localhost', '.local', '.internal', '.home', '.lan', '.test', '.invalid', '.example'];
  if (blockedSuffixes.some(suffix => host === suffix.slice(1) || host.endsWith(suffix))) return false;
  if (host === 'localhost' || host === 'metadata.google.internal') return false;
  return true;
}

function validateTarget(raw, allowlist) {
  let target;
  try { target = new URL(raw); } catch { throw new Error('Invalid target URL.'); }
  if (!['http:', 'https:'].includes(target.protocol)) throw new Error('Only HTTP and HTTPS asset URLs are supported.');
  if (target.username || target.password) throw new Error('URLs containing credentials are blocked.');
  if (target.port && !((target.protocol === 'http:' && target.port === '80') || (target.protocol === 'https:' && target.port === '443'))) {
    throw new Error('Non-standard destination ports are blocked.');
  }
  if (!isSafePublicHostname(target.hostname)) throw new Error('Private, local, or IP-literal hosts are blocked.');

  if (allowlist.length) {
    const host = target.hostname.toLowerCase();
    const allowed = allowlist.some(domain => host === domain || host.endsWith('.' + domain));
    if (!allowed) throw new Error('This asset host is not in ASSET_PROXY_ALLOWED_HOSTS.');
  }
  target.hash = '';
  return target;
}

function allowedContentType(value, url) {
  let mime = String(value || '').split(';')[0].trim().toLowerCase();
  if (!mime || mime === 'application/octet-stream') {
    const ext = url.pathname.split('.').pop()?.toLowerCase();
    const inferred = MIME_BY_EXTENSION[ext];
    if (inferred) mime = inferred.split(';')[0];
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

async function fetchWithValidatedRedirects(initialUrl, maxBytes, allowlist) {
  let target = validateTarget(initialUrl, allowlist);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await fetch(target.href, {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'Accept': 'image/*,font/*,text/css,application/octet-stream,application/wasm,application/gzip;q=0.8,*/*;q=0.5',
        'User-Agent': 'PageCraft-Asset-Proxy/1.0'
      },
      cf: { cacheEverything: true, cacheTtl: 86400 }
    });

    if (REDIRECT_CODES.has(response.status)) {
      const location = response.headers.get('location');
      if (!location) throw new Error('The asset host returned an invalid redirect.');
      if (hop === MAX_REDIRECTS) throw new Error('The asset host redirected too many times.');
      try { target = validateTarget(new URL(location, target).href, allowlist); }
      catch (error) { throw new Error('Blocked redirect: ' + error.message); }
      continue;
    }

    return { response, target };
  }
  throw new Error('The asset host redirected too many times.');
}

export async function onRequest(context) {
  const { request, env } = context;
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'Method not allowed.' }, 405, { ...cors, Allow: 'GET, HEAD, OPTIONS' });

  const incoming = new URL(request.url);
  const rawTarget = incoming.searchParams.get('url');
  if (!rawTarget) return json({ error: 'Missing ?url= parameter.' }, 400, cors);

  const allowlist = String(env?.ASSET_PROXY_ALLOWED_HOSTS || '').split(',')
    .map(value => value.trim().toLowerCase().replace(/^\.+|\.+$/g, ''))
    .filter(Boolean);

  let target;
  try { target = validateTarget(rawTarget, allowlist); }
  catch (error) { return json({ error: error.message }, 403, cors); }

  try {
    // HEAD requests are handled separately; the content body is never downloaded.
    if (request.method === 'HEAD') {
      const response = await fetch(target.href, {
        method: 'HEAD', redirect: 'error',
        headers: { 'Accept': 'image/*,font/*,text/css,application/octet-stream,application/wasm,*/*;q=0.5' },
        cf: { cacheEverything: true, cacheTtl: 86400 }
      });
      if (!response.ok) return json({ error: 'Upstream asset request failed.' }, response.status, cors);
      const mime = allowedContentType(response.headers.get('content-type'), target);
      if (!mime) return json({ error: 'The upstream resource is not an allowed asset type.' }, 415, cors);
      if (env?.ASSET_PROXY_IMAGE_ONLY && !mime.startsWith('image/')) return json({ error: 'This endpoint only accepts image assets.' }, 415, cors);
      const headers = new Headers({ ...cors, 'Content-Type': mime, 'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800', 'X-Content-Type-Options': 'nosniff' });
      const length = response.headers.get('content-length');
      if (length) headers.set('Content-Length', length);
      return new Response(null, { status: 200, headers });
    }

    const { response: upstream, target: finalTarget } = await fetchWithValidatedRedirects(target.href, MAX_BYTES, allowlist);
    if (!upstream.ok) return json({ error: 'Upstream asset request failed.', status: upstream.status }, upstream.status, cors);

    const mime = allowedContentType(upstream.headers.get('content-type'), finalTarget);
    if (!mime) return json({ error: 'The upstream resource is not an allowed asset type.' }, 415, cors);
    if (env?.ASSET_PROXY_IMAGE_ONLY && !mime.startsWith('image/')) return json({ error: 'This endpoint only accepts image assets.' }, 415, cors);

    let bytes;
    try { bytes = await readLimited(upstream, MAX_BYTES); }
    catch (error) {
      const status = /size limit/i.test(error.message) ? 413 : 502;
      return json({ error: error.message || 'Could not read upstream asset.' }, status, cors);
    }
    if (!bytes.byteLength) return json({ error: 'The upstream asset was empty.' }, 502, cors);

    const headers = new Headers({
      ...cors,
      'Content-Type': mime,
      'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'cross-origin'
    });
    const etag = upstream.headers.get('etag');
    const modified = upstream.headers.get('last-modified');
    if (etag) headers.set('ETag', etag);
    if (modified) headers.set('Last-Modified', modified);
    return new Response(bytes, { status: 200, headers });
  } catch (error) {
    // Do not expose upstream URLs, credentials, or runtime internals in public errors.
    return json({ error: 'The asset could not be fetched. The host may be unavailable or may block automated requests.' }, 502, cors);
  }
}
