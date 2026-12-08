import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";

const B2_INTERNAL_DELETE_URL = "https://docu-blend-studio.onrender.com/api/cloud/internal-object";
const B2_INTERNAL_HEALTH_URL = "https://docu-blend-studio.onrender.com/api/cloud/internal-health";
const B2_INTERNAL_SELF_TEST_URL = "https://docu-blend-studio.onrender.com/api/cloud/internal-self-test";
const JSON_HEADERS = { "Content-Type": "application/json", "Cache-Control": "no-store" };

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: JSON_HEADERS });
  }
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: "Expiry cleanup is not configured" }), { status: 503, headers: JSON_HEADERS });
  }
  const suppliedToken = request.headers.get("x-studio-cleanup-token") || "";
  if (!suppliedToken) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: JSON_HEADERS });

  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(suppliedToken));
  const suppliedHash = Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, "0")).join("");
  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: credential, error: credentialError } = await admin.from("studio_cleanup_auth")
    .select("token_hash").eq("id", "primary").maybeSingle();
  if (credentialError || !credential?.token_hash || suppliedHash !== credential.token_hash) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: JSON_HEADERS });
  }

  const body = await request.json().catch(() => ({}));
  if (body?.self_test === true) {
    const testResponse = await fetch(B2_INTERNAL_SELF_TEST_URL, {
      method: "POST",
      headers: { "X-Cleanup-Secret": suppliedToken },
      signal: AbortSignal.timeout(90000),
      cache: "no-store"
    });
    const testResult = await testResponse.json().catch(() => ({}));
    return new Response(JSON.stringify(testResult), { status: testResponse.ok ? 200 : 502, headers: JSON_HEADERS });
  }

  // Validate the live B2 application key, bucket binding and required permissions
  // before touching metadata. This also makes an empty cleanup run a real health test.
  const healthResponse = await fetch(B2_INTERNAL_HEALTH_URL, {
    method: "GET",
    headers: { "X-Cleanup-Secret": suppliedToken },
    signal: AbortSignal.timeout(30000),
    cache: "no-store"
  });
  const health = await healthResponse.json().catch(() => ({}));
  if (!healthResponse.ok || health.ok !== true || health.list_permission !== true) {
    return new Response(JSON.stringify({ error: "Backblaze health check failed", detail: health.error || healthResponse.status }), { status: 502, headers: JSON_HEADERS });
  }

  const checkedAt = new Date().toISOString();
  const { data: expired, error: listError } = await admin.from("studio_files")
    .select("id,user_id,object_path,expires_at")
    .lte("expires_at", checkedAt)
    .order("expires_at", { ascending: true })
    .limit(100);
  if (listError) {
    return new Response(JSON.stringify({ error: "Could not list expired file records" }), { status: 500, headers: JSON_HEADERS });
  }
  if (!expired?.length) {
    return new Response(JSON.stringify({ ok: true, deleted: 0, metadata_deleted: 0, failed: 0, b2: health, checked_at: checkedAt }), { status: 200, headers: JSON_HEADERS });
  }

  let deleted = 0;
  let metadataDeleted = 0;
  let failed = 0;
  for (const file of expired) {
    try {
      const target = B2_INTERNAL_DELETE_URL + "?path=" + encodeURIComponent(file.object_path);
      const response = await fetch(target, {
        method: "DELETE",
        headers: { "X-Cleanup-Secret": suppliedToken },
        signal: AbortSignal.timeout(60000),
        cache: "no-store"
      });
      if (!response.ok) {
        failed++;
        console.error("[studio-expire-files] B2 deletion failed", file.id, response.status);
        continue;
      }
      deleted++;
      const { data: removedRows, error: deleteError } = await admin.from("studio_files")
        .delete().eq("id", file.id).eq("user_id", file.user_id).select("id");
      if (deleteError || !removedRows?.length) {
        failed++;
        console.error("[studio-expire-files] Metadata cleanup failed", file.id, deleteError?.message || "No row deleted");
        continue;
      }
      metadataDeleted += removedRows.length;
    } catch (error) {
      failed++;
      console.error("[studio-expire-files] Cleanup item failed", file.id, error instanceof Error ? error.message : "Unknown error");
    }
  }
  return new Response(JSON.stringify({
    ok: failed === 0,
    deleted,
    metadata_deleted: metadataDeleted,
    failed,
    b2: health,
    checked_at: checkedAt
  }), { status: failed ? 502 : 200, headers: JSON_HEADERS });
});
