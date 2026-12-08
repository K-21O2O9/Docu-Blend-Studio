const MAX_BYTES = 25 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 15000;
const REDIRECT_CODES = new Set([301, 302, 303, 307, 308]);
const ALLOWED_MIME = [
  /^image\\//i,
  /^font\\//i,
  /^text\\/css(?:;|$)/i,
  /^application\\/(?:font-woff|x-font-ttf|vnd\\.ms-fontobject|octet-stream|wasm|gzip|x-gzip)(?:;|$)/i
];
const MIME_BY_EXTENSION = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml', ico: 'image/x-icon',
  css: 'text/css; charset=utf-8', woff: 'font/woff', woff2: 'font/woff2',
  ttf: 'font/ttf', otf: 'font/otf', eot: 'application/vnd.ms-fontobject',
  wasm: 'application/wasm', onnx: 'application/octet-stream', gz: 'application/gzip'
};

function proxyError(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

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

function configuredHosts(env) {
  const raw = String(env?.ASSET_PROXY_ALLOWED_HOSTS || '');
  const hosts = raw.split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
  if (!hosts.length) {
    throw proxyError('Asset proxy is disabled until ASSET_PROXY_ALLOWED_HOSTS is configured.', 503);
  }
  const valid = hosts.every(host =>
    host.length <= 253 &&
    /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(host) &&
    !host.includes('..') &&
    !host.includes('*') &&
    !host.startsWith('.') &&
    !host.endsWith('.')
  );
  if (!valid) throw proxyError('ASSET_PROXY_ALLOWED_HOSTS must contain exact hostnames only (no schemes, paths or wildcards).', 503);
  return [...new Set(hosts)];
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  const ownOrigin = new URL(request.url).origin;
  if (!origin || origin === ownOrigin) return {};
  const allowed = String(env?.ASSET_PROXY_ALLOWED_ORIGINS || '')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean);
  if (!allowed.includes(origin)) throw proxyError('Cross-origin asset proxy requests are not permitted.', 403);
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}

function isIPv4Literal(host) {
  return /^(?:\\d{1,3}\\.){3}\\d{1,3}$/.test(host);
}

function isSafePublicHostname(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/\\.$/, '');
  if (!host || host.length > 253) return false;
  if (host.includes(':') || host.startsWith('[') || isIPv4Literal(host)) return false;
  if (!host.includes('.') || !/^[a-z0-9.-]+$/.test(host)) return false;
  if (host.startsWith('.') || host.endsWith('.') || host.includes('..')) return false;
  const blockedSuffixes = ['.localhost', '.local', '.internal', '.home', '.lan', '.test', '.invalid', '.example'];
  if (blockedSuffixes.some(suffix => host === suffix.slice(1) || host.endsWith(suffix))) return false;
  return host !== 'localhost' && host !== 'metadata.google.internal';
}

function validateTarget(raw, allowlist) {
  let target;
  try { target = new URL(raw); }
  catch { throw proxyError('Invalid target URL.'); }

  if (!['http:', 'https:'].includes(target.protocol)) throw proxyError('Only HTTP and HTTPS asset URLs are supported.', 403);
  if (target.username || target.password) throw proxyError('URLs containing credentials are blocked.', 403);
  if (target.port && !((target.protocol === 'http:' && target.port === '80') || (target.protocol === 'https:' && target.port === '443'))) {
    throw proxyError('Non-standard destination ports are blocked.', 403);
  }
  if (!isSafePublicHostname(target.hostname)) throw proxyError('Private, local, or IP-literal hosts are blocked.', 403);

  const host = target.hostname.toLowerCase().replace(/\\.$/, '');
  // Exact matching deliberately avoids trusting arbitrary user-controlled subdomains.
  if (!allowlist.includes(host)) throw proxyError('This exact asset hostname is not in ASSET_PROXY_ALLOWED_HOSTS.', 403);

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
  if (declared > maxBytes) throw proxyError('Asset exceeds the proxy size limit.', 413);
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
        throw proxyError('Asset exceeds the proxy size limit.', 413);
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

async function upstreamFetch(url, options = {}) {
  return fetch(url, {
    ...options,
    signal: options.signal || AbortSignal.timeout(FETCH_TIMEOUT_MS)
  });
}

async function fetchWithValidatedRedirects(initialUrl, maxBytes, allowlist) {
  let target = validateTarget(initialUrl, allowlist);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await upstreamFetch(target.href, {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'Accept': 'image/*,font/*,text/css,application/octet-stream,application/wasm,application/gzip;q=0.8,*/*;q=0.5',
        'User-Agent': 'Docu-Blend-Studio-Asset-Proxy/1.0'
      },
      cf: { cacheEverything: true, cacheTtl: 86400 }
    });

    if (REDIRECT_CODES.has(response.status)) {
      const location = response.headers.get('location');
      if (!location) throw proxyError('The asset host returned an invalid redirect.', 502);
      if (hop === MAX_REDIRECTS) throw proxyError('The asset host redirected too many times.', 502);
      target = validateTarget(new URL(location, target).href, allowlist);
      continue;
    }

    return { response, target };
  }
  throw proxyError('The asset host redirected too many times.', 502);
}

export async function onRequest(context) {
  const { request, env } = context;
  let cors;
  let allowlist;
  try {
    cors = corsHeaders(request, env);
    allowlist = configuredHosts(env);
  } catch (error) {
    return json({ error: error.message }, error.status || 503);
  }

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...cors, 'Allow': 'GET, HEAD, OPTIONS' } });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return json({ error: 'Method not allowed.' }, 405, { ...cors, Allow: 'GET, HEAD, OPTIONS' });
  }

  const incoming = new URL(request.url);
  const rawTarget = incoming.searchParams.get('url');
  if (!rawTarget) return json({ error: 'Missing ?url= parameter.' }, 400, cors);

  let target;
  try { target = validateTarget(rawTarget, allowlist); }
  catch (error) { return json({ error: error.message }, error.status || 403, cors); }

  try {
    if (request.method === 'HEAD') {
      const response = await upstreamFetch(target.href, {
        method: 'HEAD',
        redirect: 'error',
        headers: { 'Accept': 'image/*,font/*,text/css,application/octet-stream,application/wasm,*/*;q=0.5' }
      });
      if (!response.ok) return json({ error: 'Upstream asset request failed.' }, response.status, cors);
      const mime = allowedContentType(response.headers.get('content-type'), target);
      if (!mime) return json({ error: 'The upstream resource is not an allowed asset type.' }, 415, cors);
      if (env?.ASSET_PROXY_IMAGE_ONLY && !mime.startsWith('image/')) return json({ error: 'This endpoint only accepts image assets.' }, 415, cors);
      const headers = new Headers({
        ...cors,
        'Content-Type': mime,
        'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer'
      });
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
      return json({ error: error.message || 'Could not read upstream asset.' }, error.status || 502, cors);
    }
    if (!bytes.byteLength) return json({ error: 'The upstream asset was empty.' }, 502, cors);

    const headers = new Headers({
      ...cors,
      'Content-Type': mime,
      'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer'
    });
    return new Response(bytes, { status: 200, headers });
  } catch (error) {
    const status = error.status || (error.name === 'TimeoutError' ? 504 : 502);
    return json({ error: error.message || 'Could not retrieve the asset.' }, status, cors);
  }
}
