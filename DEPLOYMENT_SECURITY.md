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
- Confirm the Backblaze bucket is private. The latest live B2 health response showed the configured application key has broad account-level capabilities beyond file CRUD, including bucket/key management and governance bypass. **Replace it with a bucket-restricted key** scoped only to `Docu-Blend-Studio-Database` and only the file-operation capabilities the code requires (`listBuckets`, `listFiles`, `readFiles`, `writeFiles`, `deleteFiles`); do not grant bucket/key management or governance-bypass permissions; set Render `B2_KEY_ID`, `B2_APPLICATION_KEY`, and `B2_BUCKET_ID=67e85abad9265641af200813`; run the health/self-test again; then set `B2_REQUIRE_BUCKET_SCOPED_KEY=true` and verify the health response reports `key_scope=bucket` with no elevated-capability warnings before revoking the old key.
- Supabase's hourly expiry job previously timed out at the 5-second pg_net default. Its timeout is now 120 seconds; a manual normal cleanup test returned HTTP 200 with zero failures, and the B2 upload/private-download/version-delete self-test succeeded. Verify the next scheduled run also returns HTTP 200.
- Verify Supabase Auth and every metadata table's RLS policies; verify scheduled expiry cleanup and test object deletion.
- Keep all secrets in private deployment environment variables; never add them to source control.
- Check that production legal pages match the repository and that external provider/data-flow statements remain accurate.

Do not publish a release as “security certified” based on these changes. Arrange independent production testing.
