import { onRequest as handleTessdata } from "../../functions/api/tessdata/[lang].js";

export default async function tessdata(request) {
  const url = new URL(request.url);
  const prefix = "/api/tessdata/";
  const lang = url.pathname.startsWith(prefix)
    ? url.pathname.slice(prefix.length)
    : "";

  return handleTessdata({
    request,
    env: {},
    params: { lang }
  });
}
