const LANG_RE = /^[a-z]{3,6}(?:_[A-Za-z]{2,4})?$/;
const MAX_BYTES = 45 * 1024 * 1024;

export async function onRequest(context) {
  const { request, params } = context;
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000',
    'X-Content-Type-Options': 'nosniff'
  };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405, headers: { ...cors, Allow: 'GET, HEAD, OPTIONS' } });

  // Tesseract requests `${lang}.traineddata.gz`; Pages captures that whole final segment.
  const requestedFile = String(params?.lang || '');
  const match = /^([a-z]{3,6}(?:_[A-Za-z]{2,4})?)\.traineddata\.gz$/i.exec(requestedFile);
  if (!match || !LANG_RE.test(match[1])) return new Response('Invalid OCR language identifier', { status: 400, headers: cors });
  const lang = match[1];

  const source = `https://tessdata.projectnaptha.com/4.0.0/${encodeURIComponent(lang)}.traineddata.gz`;
  try {
    const upstream = await fetch(source, {
      method: request.method,
      redirect: 'error',
      headers: { Accept: 'application/gzip,application/octet-stream;q=0.9,*/*;q=0.5' },
      cf: { cacheEverything: true, cacheTtl: 604800 }
    });
    if (!upstream.ok) return new Response('OCR language data is unavailable', { status: upstream.status, headers: { ...cors, 'Cache-Control': 'no-store' } });

    const size = Number(upstream.headers.get('content-length') || 0);
    if (size > MAX_BYTES) return new Response('OCR language data exceeds the size limit', { status: 413, headers: cors });

    if (request.method === 'HEAD') return new Response(null, { status: 200, headers: { ...cors, 'Content-Type': 'application/gzip', ...(size ? { 'Content-Length': String(size) } : {}) } });

    if (!upstream.body) return new Response('OCR language data was empty', { status: 502, headers: cors });
    const reader = upstream.body.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel('Size limit exceeded');
        return new Response('OCR language data exceeds the size limit', { status: 413, headers: cors });
      }
      chunks.push(part.value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return new Response(bytes, { status: 200, headers: { ...cors, 'Content-Type': 'application/gzip', 'Content-Length': String(bytes.byteLength) } });
  } catch (_) {
    return new Response('OCR language data could not be retrieved', { status: 502, headers: { ...cors, 'Cache-Control': 'no-store' } });
  }
    }
