import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [edge, client, config] = await Promise.all([
  readFile(new URL('../supabase/functions/studio-admin/index.ts', import.meta.url), 'utf8'),
  readFile(new URL('../public/account-client.js', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/config.toml', import.meta.url), 'utf8'),
]);

const k2xCall = edge.indexOf('https://k2-x.onrender.com/api/admin/users/');
const authDelete = edge.indexOf('admin.auth.admin.deleteUser(targetId)');
assert.ok(k2xCall >= 0 && authDelete > k2xCall, 'K2-X cleanup must complete before deleting the Studio Auth identity');
assert.match(edge, /Authorization: "Bearer " \+ token/);
assert.match(edge, /studio_files/);
assert.match(edge, /studio_folders/);
assert.match(edge, /studio_storage_limits/);
assert.match(edge, /studio_terms_acceptances/);
assert.match(edge, /studio_admins/);
assert.match(edge, /k210209\.studios@gmail\.com/);
assert.match(client, /api\/cloud\/admin-user\?user_id=/);
assert.match(client, /removed_k2x_documents/);
assert.match(config, /\[functions\.studio-admin\]\s+verify_jwt = false/);
assert.match(config, /\[functions\.studio-expire-files\]\s+verify_jwt = false/);

console.log('PASS Studio account deletion coordinates B2, Neon and Supabase cleanup before Auth deletion.');
