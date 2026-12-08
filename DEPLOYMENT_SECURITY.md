# Deployment security configuration — Docu Blend Studio

## Required asset proxy environment variable

The asset proxy now fails closed when `ASSET_PROXY_ALLOWED_HOSTS` is missing. Configure the Render/edge runtime with the exact hostnames the deployed features need, separated by commas:

```text
fonts.googleapis.com,fonts.gstatic.com,cdn.jsdelivr.net,unpkg.com,cdnjs.cloudflare.com,raw.githubusercontent.com,paddle-model-ecology.bj.bcebos.com,huggingface.co
```

This is a starting list derived from external hosts referenced in the current application source, not an instruction to allow every host blindly. Remove unused entries, verify each host and add another only when a feature requires it. Matching is exact; wildcard subdomains are intentionally rejected. External images from a user-supplied domain will not be proxied unless that exact domain has been reviewed and allowlisted.

`ASSET_PROXY_ALLOWED_ORIGINS` and `TESSDATA_ALLOWED_ORIGINS` are optional and must contain exact origins (including scheme and port) only if a separate trusted web origin truly needs to call the proxy or OCR endpoint. Normal application requests are same-origin and do not need CORS. Do not set either to `*`. The local Node server passes these environment values through to the handlers.

## Additional production tasks

- Add edge/provider WAF and rate limits for asset proxy and OCR routes; serverless in-memory counters are not a reliable global limit.
- Use an egress gateway that resolves DNS and blocks private, loopback, link-local, multicast and reserved address ranges if unrestricted user-supplied URL fetching is required. The current hostname allowlist reduces exposure but does not pin DNS answers to the socket.
- Confirm the Backblaze bucket is private, the B2 application key is restricted to that bucket, and the key has only the required capabilities.
- Verify Supabase Auth and every metadata table's RLS policies; verify the scheduled expiry cleanup and test object deletion.
- Keep all secrets in private deployment environment variables; never add them to source control.
- Check that production legal pages match the repository and that external provider/data-flow statements remain accurate.

Do not publish a release as “security certified” based on these changes. Arrange independent production testing.


## OCR language data endpoint

The Tesseract language-data endpoint is fixed to the upstream `tessdata.projectnaptha.com` host, has a 45 MiB stream-size cap and a request timeout. Same-origin use requires no CORS setting. Set `TESSDATA_ALLOWED_ORIGINS` only if a separately hosted trusted frontend must request OCR data; use exact origins separated by commas, never `*`.
