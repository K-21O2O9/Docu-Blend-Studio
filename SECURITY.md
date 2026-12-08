# Docu Blend Studio Security Policy

## Reporting a vulnerability

Please do not publish exploitable vulnerability details in a public issue. Report suspected vulnerabilities to **k210209.studios@gmail.com**.

Include the affected app/URL, release or commit, concise reproduction steps, potential impact and any safe proof-of-concept. Do not include another person's data, passwords, API keys or private access tokens.

## Safe testing rules

Do not access, modify, download or disclose another person's information. Do not perform denial-of-service testing, social engineering, destructive testing or tests against systems you do not own or have explicit permission to assess. Do not test live user accounts without written authorisation.

## Response process

The operator should acknowledge and triage reports, reproduce safely, assess impact, prepare and test a fix, coordinate disclosure and publish an advisory when appropriate. No response-time guarantee is offered until a staffed process exists.

## Deployment security requirements

- Set `ASSET_PROXY_ALLOWED_HOSTS` to a non-empty list of exact, reviewed hostnames; the proxy now rejects requests when the list is absent.
- Use HTTPS for proxy destinations; proxy redirects are rejected.
- Do not treat a hostname allowlist as a complete DNS-rebinding or SSRF solution. Configure hosting/platform egress controls or an IP-pinning resolver/proxy where possible, and test DNS changes and reserved-address cases.
- Apply per-IP and global rate limits to proxy, OCR, authentication, upload and AI endpoints.
- Review CORS, CSRF protections, authentication, authorisation, CSP and other security headers for the real production origin.
- Keep Node.js and dependencies patched; build from the committed lockfile using `npm ci`.
- Review Render environment variables and secrets; never commit credentials or publish service-role keys.
- Verify Supabase policies/edge functions, Backblaze bucket restrictions and retention/versioning, and account-owned object paths.
- Verify Neon access controls, query ownership checks, backups and deletion procedures.
- Review AI provider configuration and prevent secrets from reaching the browser.
- Avoid logging document contents, prompts, access tokens or sensitive URL query parameters.
- Maintain backups, incident response procedures and a process to meet applicable breach-notification duties.

## Scope

This policy applies to Docu Blend Studio and K2-X components controlled by the project operator. Hosting, authentication, storage, database, model, search and CDN providers operate their own infrastructure and security-reporting processes. This document is not a penetration-test report or security certification.
