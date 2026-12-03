import { onRequest as handleAssetProxy } from "../../functions/api/proxy.js";

export default async function proxy(request) {
  const allowedHosts = Netlify.env.get("ASSET_PROXY_ALLOWED_HOSTS") || "";
  return handleAssetProxy({
    request,
    env: { ASSET_PROXY_ALLOWED_HOSTS: allowedHosts },
    params: {}
  });
}
