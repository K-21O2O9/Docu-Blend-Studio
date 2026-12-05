# PageCraft Security Policy

## Reporting a vulnerability

Please do not publish exploitable vulnerability details in a public issue.

Report suspected vulnerabilities to: **[INSERT A MONITORED SECURITY EMAIL ADDRESS]**.

Include the affected URL, release or commit; a clear description and reproducible steps; potential impact; proof-of-concept only where safe and lawful; and your preferred acknowledgement name, if any.

Do not access, modify, download or disclose another person's data. Do not perform denial-of-service testing, social engineering, destructive testing or tests against systems you do not own or have permission to assess.

## Response process

The operator should acknowledge reports, assess severity, reproduce safely, develop and test a fix, coordinate disclosure with the reporter, and publish a security advisory when appropriate. No response-time guarantee is made until a staffed process exists.

## Deployment checklist

- Restrict asset proxy destinations with ASSET_PROXY_ALLOWED_HOSTS to required domains.
- Add DNS-resolution checks that reject loopback, private, link-local, multicast and reserved IP ranges, including after redirects.
- Apply per-IP and global rate limits to proxy and OCR endpoints.
- Restrict CORS to production origins where feasible; do not rely on CORS as authentication.
- Keep Node.js and all dependencies patched.
- Commit a lockfile and use reproducible builds.
- Review hosting logs, access controls, secrets and retention.
- Use HTTPS and appropriate security headers, including a tested Content Security Policy.
- Monitor abuse, oversized requests and unusual upstream traffic.
- Do not log document contents or sensitive query parameters unnecessarily.
- Maintain a documented incident-response and backup process.

## Scope

This policy applies only to PageCraft systems controlled by the operator. Third-party hosting and upstream services have their own security reporting processes.
