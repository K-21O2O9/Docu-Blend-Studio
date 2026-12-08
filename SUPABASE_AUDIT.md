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

## Edge Function deployment drift

The live studio-admin Edge Function is version 10. Its deployed source differs from the repository source in the account-deletion cleanup section: the live function also attempts legacy Supabase Storage object removal, while the repository version assumes Backblaze objects have already been removed by the authenticated /api/cloud/admin-user route. The bucket currently contains zero objects, and the current account UI removes Backblaze objects before calling the admin function. Preserve cleanup of any legacy Supabase Storage objects when reconciling and deploying function source. Verify the deployed function version and source after deployment.

## Not verified

- Render service environment variable values, Backblaze key scope, bucket privacy and region.
- Whether the scheduled expiry job runs reliably and deletes all B2 file versions.
- Supabase Auth password settings beyond the advisor finding, MFA configuration and email/SMTP delivery.
- Provider retention, backup deletion and international-transfer safeguards.
- End-to-end two-account tests against production.

Never paste service-role keys, Backblaze application keys, cleanup secrets or database connection strings into chat or commit them to GitHub.
