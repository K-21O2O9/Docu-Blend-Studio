import { onRequest as handleAssetProxy } from "../functions/api/proxy.js";
import { onRequest as handleTessdata } from "../functions/api/tessdata/[lang].js";

/**
 * PageCraft Cloudflare Worker.
 *
 * Static files are served by Workers Static Assets. Only /api/* is routed
 * through this Worker so the existing Pages Function handlers remain intact.
 */
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (pathname === "/api/proxy") {
      return handleAssetProxy({ request, env, params: {} });
    }

    const tessdataMatch = /^\/api\/tessdata\/([^/]+)$/.exec(pathname);
    if (tessdataMatch) {
      return handleTessdata({
        request,
        env,
        params: { lang: tessdataMatch[1] }
      });
    }

    // API paths that do not match a known endpoint must not fall through
    // to the SPA HTML document.
    if (pathname.startsWith("/api/")) {
      return new Response("Not found", {
        status: 404,
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }

    return env.ASSETS.fetch(request);
  }
};
