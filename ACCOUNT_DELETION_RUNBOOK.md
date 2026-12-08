# Cross-app account deletion runbook

**Status (8 December 2026):** K2-X's admin-only Neon cleanup endpoint is deployed on Render, Docu Blend Studio's matching `studio-admin` Edge Function v11 is deployed to Supabase, and the updated Docu Blend account UI is deployed on Render. The full workflow has not yet been tested end-to-end with a disposable account. Do not claim verified account-wide deletion until that test succeeds.

## Required deployment order

1. Confirm the K2-X Render service is live on the merged commit and exposes the admin-only route DELETE /api/admin/users/:id/data.
2. Confirm Supabase `studio-admin` is ACTIVE at version 11. It calls K2-X before deleting the shared Supabase Auth identity.
3. Confirm the Docu Blend Studio account UI is live on the merged commit.
4. Verify Render's `DATABASE_URL` uses the restricted `k2x_runtime` role, not a role with BYPASSRLS.
5. Test the complete workflow with a disposable account in a non-production environment before using the admin Delete action on a real account. Production end-to-end deletion remains unverified.

## Automated admin deletion order

The admin UI performs these steps:

1. The authenticated Docu Blend server removes the target account's Backblaze B2 object versions.
2. Supabase studio-admin verifies the target account and refuses deletion of the primary K210209 Studios administrator account or the acting administrator.
3. Supabase studio-admin calls K2-X using the acting administrator's verified bearer token. K2-X checks that the caller is an administrator, then deletes the target owner's document jobs and documents under the target owner's RLS context. Document revisions cascade with their parent documents.
4. Supabase removes any legacy objects from the private studio-shared Storage bucket.
5. Supabase removes the target's studio_files, studio_folders, studio_storage_limits, studio_terms_acceptances and studio_admins allow-list rows.
6. Supabase deletes the Auth identity and writes an administrator audit event.

The K2-X endpoint is idempotent: repeating a successful cleanup should return zero for rows already removed.

## Partial-failure behaviour

- If Backblaze cleanup fails, the account deletion request is not sent to Supabase.
- If K2-X is unavailable or returns an error, Supabase does not delete the Auth identity. The preceding Backblaze cleanup may already have removed the files, so the operator should retry the deletion after K2-X is healthy.
- If a later Supabase metadata/Auth step fails, some earlier data may already be removed. Inspect the admin audit record and per-table counts, then retry or use the manual procedure below.
- Do not tell a user the account is fully deleted until the K2-X, Backblaze, Supabase metadata and Auth steps have succeeded. Provider logs and backups may retain copies for their documented retention periods.

## Manual fallback for K2-X

Use a privileged Neon administrative connection only after verifying the requester and target account UUID. Do not use the K2-X runtime role for manual cross-account deletion. Run the following in a transaction, replacing the placeholder with the verified UUID:

    BEGIN;
    DELETE FROM public.k2_document_jobs WHERE owner_id = '<verified-user-uuid>';
    DELETE FROM public.k2_documents WHERE owner_id = '<verified-user-uuid>';
    COMMIT;

Deleting the document rows cascades to k2_document_revisions. Verify that counts for the target owner are zero in k2_document_jobs and k2_documents. Never paste database URLs, passwords or tokens into chat or commit them.

## Retention and audit

- The studio_admin_audit security log is intentionally retained for accountability and may still contain the target account UUID and administrator email. Establish and document a retention period and lawful basis before public launch.
- Provider backups, access logs and diagnostic logs may not be immediately erasable. Explain any retention limitation in response to a verified deletion request.
- This workflow does not replace a legal assessment of retention, data-subject rights or international transfers.
