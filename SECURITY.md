# Docu Blend Studio Security Policy

## Reporting

Please do not publish exploitable vulnerability details in a public issue. Report suspected vulnerabilities to **k210209.studios@gmail.com**. Include the affected URL, release or commit, a concise description, safe reproduction steps and potential impact.

Do not access, modify, download or disclose another person's data. Do not perform denial-of-service testing, social engineering, destructive testing or tests against systems you do not own or have permission to assess.

## Scope

This policy covers only systems controlled by the Docu Blend Studio operator. Render, Supabase, Backblaze, CDN, model and other upstream providers operate their own infrastructure and vulnerability programmes.

## Current security controls visible in source

- Cloud-library calls authenticate a Studio account through Supabase Auth.
- Cloud object paths are checked against the authenticated account ID before upload, download or deletion.
- Backblaze credentials are read from server environment variables rather than shipped to the browser.
- Asset proxy requests are restricted to HTTP/HTTPS, standard ports, exact configured hostnames, checked redirect destinations, allowed MIME types and a 25 MiB response limit.
- Asset proxying is disabled until an explicit host allowlist is configured.
- The server emits basic security headers for static content.

These are source-level observations, not proof that live secrets, buckets, policies, database rules, TLS, backup settings or deployment variables are secure.

## Required production controls

1. Set `ASSET_PROXY_ALLOWED_HOSTS` to the exact asset hostnames required. Do not leave it unset and do not use wildcards.
2. Restrict proxy CORS origins; same-origin requests are the normal application path.
3. Add provider-level rate limits/WAF rules for proxy, OCR and account endpoints. In-memory counters are not a reliable rate limiter in a distributed/serverless deployment.
4. Use an egress service capable of DNS resolution checks and private/reserved-address blocking if the threat model requires protection from DNS rebinding. The current edge fetch implementation does not pin DNS answers to sockets.
5. Verify the Backblaze bucket is private, the application key is bucket-restricted and has only required capabilities, and cleanup jobs work.
6. Verify Supabase Auth, metadata-table RLS, storage and Edge Function permissions in the live project. Do not assume code-level path checks replace server-side policy controls.
7. Protect Neon, Render and Cloudflare credentials. Never commit secrets, service-role keys, access keys or database connection strings.
8. Configure tested HTTPS, security headers and a Content Security Policy compatible with the real application. Do not deploy an untested CSP that breaks document tools.
9. Review provider logs, retention, backup access and international processing locations.
10. Test account deletion, file expiry, revision deletion and restoration against production-like data.
11. Maintain an incident register, backup/restore procedure and breach-response process. Obtain legal advice about notification duties and deadlines.
12. Run dependency, source, model and asset checks on the exact release artefacts.

## Response process

The operator should acknowledge reports, assess severity, reproduce safely, fix and test the issue, and coordinate disclosure. No response-time guarantee is made until a staffed security process exists.
