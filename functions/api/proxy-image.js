import { onRequest as proxyRequest } from './proxy.js';

export async function onRequest(context) {
  return proxyRequest({
    ...context,
    env: { ...(context.env || {}), ASSET_PROXY_IMAGE_ONLY: '1' }
  });
}
