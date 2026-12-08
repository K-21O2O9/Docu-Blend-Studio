/*
 * Docu Blend Studio same-origin external asset helper.
 * This is plain browser JavaScript because the uploaded Docu Blend Studio app is a single
 * HTML application (not a React/Vite project). Keep this file framework-neutral.
 */
(function (global) {
  'use strict';

  const PROXY_PATH = '/api/proxy';
  const IMAGE_PROXY_PATH = '/api/proxy-image';

  function toProxiedUrl(value) {
    if (typeof value !== 'string') return value;
    const raw = value.trim();
    if (!raw) return raw;
    if (/^(?:data:|blob:|javascript:|mailto:|tel:|about:)/i.test(raw)) return raw;

    let parsed;
    try {
      parsed = new URL(raw, global.location.href);
    } catch (_) {
      return raw;
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return raw;
    if (parsed.origin === global.location.origin) return raw;
    if (parsed.pathname === PROXY_PATH && parsed.origin === global.location.origin) return raw;

    return PROXY_PATH + '?url=' + encodeURIComponent(parsed.href);
  }

  function toProxiedImageUrl(value) {
    if (typeof value !== 'string') return value;
    const raw = value.trim();
    if (!raw || /^(?:data:|blob:|javascript:|mailto:|tel:|about:)/i.test(raw)) return raw;
    let parsed;
    try { parsed = new URL(raw, global.location.href); } catch (_) { return raw; }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return raw;
    if (parsed.origin === global.location.origin) return raw;
    return IMAGE_PROXY_PATH + '?url=' + encodeURIComponent(parsed.href);
  }

  async function urlToBase64(value, options) {
    if (typeof value !== 'string' || !value.trim()) {
      throw new TypeError('A non-empty asset URL is required.');
    }
    if (/^data:/i.test(value)) return value;

    const imageOnly = !!(options && options.imageOnly);
    const response = await fetch(imageOnly ? toProxiedImageUrl(value) : toProxiedUrl(value), {
      method: 'GET',
      credentials: 'omit',
      cache: (options && options.cache) || 'force-cache',
      signal: options && options.signal
    });
    if (!response.ok) {
      throw new Error('Asset request failed with HTTP ' + response.status + '.');
    }

    const blob = await response.blob();
    if (!blob.size) throw new Error('The asset returned an empty response.');

    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(reader.error || new Error('Could not convert asset to a data URL.')); };
      reader.readAsDataURL(blob);
    });
  }

  async function inlineCssFonts(cssUrl, options) {
    const response = await fetch(toProxiedUrl(cssUrl), {
      credentials: 'omit',
      cache: (options && options.cache) || 'force-cache'
    });
    if (!response.ok) throw new Error('Stylesheet request failed with HTTP ' + response.status + '.');

    let cssText = await response.text();
    const cssBase = new URL(cssUrl, global.location.href);
    const urls = [];
    const pattern = /url\(\s*(['"]?)([^)'"\s]+)\1\s*\)/gi;
    let match;
    while ((match = pattern.exec(cssText))) {
      const raw = match[2];
      if (/^(?:data:|blob:|#)/i.test(raw)) continue;
      try {
        const absolute = new URL(raw, cssBase).href;
        if (/^https?:/i.test(absolute)) urls.push({ raw, absolute });
      } catch (_) { /* Leave malformed CSS URLs untouched. */ }
    }

    for (const item of urls) {
      try {
        const dataUrl = await urlToBase64(item.absolute, options);
        cssText = cssText.split(item.raw).join(dataUrl);
      } catch (error) {
        console.warn('Docu Blend Studio could not inline a stylesheet asset:', item.absolute, error);
      }
    }
    return cssText;
  }

  global.Docu Blend StudioAssetProxy = Object.freeze({
    toProxiedUrl,
    urlToBase64,
    inlineCssFonts,
    toProxiedImageUrl,
    proxyPath: PROXY_PATH,
    imageProxyPath: IMAGE_PROXY_PATH
  });
})(window);
