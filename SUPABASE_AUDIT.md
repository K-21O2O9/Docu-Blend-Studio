# Supabase production security audit — 8 December 2026

**Project:** Docu Blend Studio (Supabase project status reported as ACTIVE_HEALTHY)  
**Region reported by Supabase:** ap-southeast-1  
**Scope:** Read-only inspection of project metadata, public-table RLS/policies, storage bucket/object policies, grants, triggers, Edge Function metadata/source and Supabase security advisors. One narrow grant/Terms-trigger hardening change was then applied and verified.

This is not a penetration test, full privacy audit, or certification. No secret values are included in this report.

## Verified protections

- All seven inspected public Studio tables had RLS enabled: studio_files, studio_folders, studio_storage_limits, studio_admins, studio_admin_audit, studio_cleanup_auth and studio_terms_acceptances.
- File, folder, quota and Terms acceptance policies scope normal user access to auth.uid().
- Direct client access to administrator allow-list, audit and cleanup credential tables is denied by RLS policies.
- The studio-shared Supabase Storage bucket is private. The audit found zero objects in it. Source code stores cloud-file contents in Backblaze B2 and uses Supabase for identity and metadata.
- Storage object policies restrict operations to the authenticated owner and a matching studio_files reservation.
- Administrator Edge Function code manually validates a Bearer token with Supabase Auth and checks the administrator allow-list. The Edge Function gateway's verify_jwt=false flag is therefore paired with explicit in-function identity verification; do not remove that check.
- Expiry cleanup uses a hashed cleanup credential and calls the Backblaze server's internal cleanup endpoints.

## Changes applied and verified

### studio_files database grants

The initial audit found broad table-level privileges for the anon role, including TRUNCATE, REFERENCES and TRIGGER, despite RLS policies. These were removed. Grants were reset to the intended minimum:

- anon: no SELECT, INSERT, DELETE or TRUNCATE access.
- authenticated: SELECT, INSERT and DELETE.
- authenticated: column-level UPDATE only for folder_id.
- authenticated: no TRUNCATE, and no ability to change file_name through UPDATE.

Post-change privilege checks confirmed these results. RLS remains enabled and existing owner-scoped policies remain in place.

### Signup Terms acceptance

The database signup trigger previously accepted only Terms version 2026-12-08-v1, while the revised application uses 2026-12-08-v2. The trigger was updated to record either version when the signup attestation is explicitly present. This preserves older clients while allowing new signups to record v2. The function remains SECURITY DEFINER with an empty search_path, uses fully qualified table/function references, and is not directly executable by anon or authenticated.

The matching SQL is committed as supabase/migrations/20261208155514_harden_studio_file_grants_and_terms_v2.sql.

## Outstanding issue

Supabase's security advisor reports **Leaked Password Protection Disabled**. Current Supabase documentation says this feature is available on the Pro plan and above. If this project is on the Free plan, the setting may not be available without upgrading; do not upgrade without deciding whether the recurring cost is justified. If the project is eligible, enable it in Supabase Dashboard under Authentication → Settings → Password Security, then re-run the security advisor. This feature checks new passwords against known compromised-password lists. The available project connector can inspect the finding but cannot change this Auth setting. In the meantime, require long unique passwords, protect the administrator account with MFA where available, and never reuse passwords.

## Migration-history drift

The live schema contained the folders/Terms acceptance objects from migration 20261208101500_studio_folders_and_terms_acceptance.sql, but that original version was absent from the remote migration-history listing. To reconcile safely, the idempotent migration was re-applied with the v2-compatible Terms trigger and recorded as 20261208161753_reconcile_studio_folders_terms_v2; that exact migration is now committed in the repository. The grant/trigger hardening is recorded as 20261208155514_harden_studio_file_grants_and_terms_v2. The original 20261208101500 version remains absent, but its current schema/policy state is represented by the new reconciliation migration. Keep migration files and remote history aligned on future changes.

## Edge Function source reconciliation

The deployed source was inspected and synchronized into this branch:

- `studio-admin` is live at version 10. Its `authz` route, aggregate-only `stats` route, administrator allow-list, user management and legacy Supabase Storage cleanup are now represented in `supabase/functions/studio-admin/index.ts`. The account UI removes Backblaze B2 objects through the authenticated Docu Blend server before it calls the admin deletion endpoint; the Edge Function retains legacy Supabase Storage cleanup as a separate compatibility step.
- `studio-stats` is live at version 1 and its deployed source matches `supabase/functions/studio-stats/index.ts` byte-for-byte.
- `studio-expire-files` is live at version 6. Its complete deployed source is now committed as `supabase/functions/studio-expire-files/index.ts`.
- `supabase/config.toml` records `verify_jwt = false` for these functions. This is intentional because each function performs its own authentication: verified Supabase bearer identity for admin/stats and a Vault-backed hashed cleanup token for expiry. Do not remove the in-function checks.

## Cross-app account deletion — deployed, end-to-end test pending

The previously live studio-admin v10 removed Backblaze/legacy Storage objects, file metadata and the Supabase Auth identity, but did not remove K2-X Neon documents, revisions or jobs, nor the user's folder/quota/Terms metadata. This could leave account-linked data after an administrator deletes a Studio account. On 8 December 2026, K2-X's cleanup route was deployed to Render, Supabase studio-admin was deployed as ACTIVE v11 with the cross-app cleanup call, and the updated account UI was deployed to Render.

The release branch now stages a coordinated flow:

- K2-X adds an admin-only endpoint that deletes the target owner's jobs and documents under the transaction-local RLS owner context; revisions cascade.
- Supabase studio-admin calls that endpoint using the acting administrator's verified bearer token before deleting the shared Auth identity.
- Supabase cleanup also removes the target's folders, quota row, Terms acceptance and admin allow-list row. The primary administrator account is protected.
- The account UI reports removed K2-X documents/revisions and warns if B2 cleanup succeeded but the later cross-service deletion failed.

**Deployment order was followed:** K2-X first, then Supabase studio-admin v11, then the Docu Blend account UI. The code is deployed, but no disposable-account end-to-end test has yet been completed. The production account-delete button must not be treated as proven complete until that test succeeds and the live Render DATABASE_URL is confirmed to use the restricted Neon role. See ACCOUNT_DELETION_RUNBOOK.md.

## Scheduled expiry cleanup — timeout corrected

The active `studio-expire-files` cron job runs hourly and reads its bearer secret from Supabase Vault. Recent `pg_net` response records showed repeated 5-second HTTP timeouts (13:00–16:00 UTC), despite the cron job itself recording a successful dispatch. One earlier run returned HTTP 200 and a successful Backblaze health check. The default `net.http_post` timeout was therefore too short for the function's B2 health and cleanup work.

A migration was applied and committed as `supabase/migrations/20261208163930_extend_studio_expiry_http_timeout.sql`. It preserves the existing job and schedule, but sets `timeout_milliseconds := 120000`. The live `cron.job` row was verified to contain the new 120-second timeout and remain active. Verify the next scheduled response returns HTTP 200; this has not yet been observed after the timeout change.

## Backblaze key scope finding

The successful live B2 health response reported capabilities beyond the minimum needed for file operations, including account/bucket/key management and governance-bypass capabilities (`deleteBuckets`, `writeKeys`, `bypassGovernance`). This indicates the configured application key is over-privileged for the service. Replace it in Render with a bucket-restricted key scoped to `Docu-Blend-Studio-Database` and only the file-operation capabilities the code requires (`listBuckets`, `listFiles`, `readFiles`, `writeFiles`, `deleteFiles`); do not grant bucket/key management or governance-bypass permissions; verify health and the upload/private-download/version-delete self-test with the new key, then revoke the old key. The actual key value is not included here.

## Verified after timeout change

- The active hourly cron job remains enabled and now uses a 120-second `net.http_post` timeout.
- A manual normal cleanup invocation returned HTTP 200 with `ok=true`, `deleted=0`, `metadata_deleted=0`, `failed=0`; there were zero expired file records at the time of the test.
- The explicit Backblaze self-test returned HTTP 200 with upload, private download, version deletion and test-object removal all true.
- The next scheduled hourly run still needs verification; prior runs had repeatedly timed out at 5 seconds.

## Not verified

- Render service environment variable values, Backblaze bucket privacy and region, and successful operation after rotating to the restricted key.
- Long-term scheduled expiry reliability and cleanup of every B2 file version across multiple batches.
- Supabase Auth password settings beyond the advisor finding, MFA configuration and email/SMTP delivery.
- Provider retention, backup deletion and international-transfer safeguards.
- End-to-end two-account tests against production.

Never paste service-role keys, Backblaze application keys, cleanup secrets or database connection strings into chat or commit them to GitHub.
