import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";

const ALLOWED_ORIGINS = new Set([
  "https://k2-x.onrender.com",
  "https://studio.k210209-studios.online",
  "https://ai.k210209-studios.online",
  "https://docu-blend-studio.onrender.com",
  "http://localhost:3000",
  "http://127.0.0.1:3000"
]);
const JSON_HEADERS = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const respond = (body: unknown, status = 200, cors: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...cors } });
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin") || "";
  if (!ALLOWED_ORIGINS.has(origin)) return respond({ error: "Origin not allowed" }, 403);
  const cors = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Vary": "Origin"
  };
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (!["GET", "POST", "PATCH", "DELETE"].includes(request.method)) {
    return respond({ error: "Method not allowed" }, 405, cors);
  }
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return respond({ error: "Admin service is not configured" }, 503, cors);
  const token = (request.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1] || "";
  if (!token) return respond({ error: "Authentication required" }, 401, cors);

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: identity, error: identityError } = await admin.auth.getUser(token);
  if (identityError || !identity.user?.email || !identity.user.email_confirmed_at) {
    return respond({ error: "A verified administrator account is required" }, 403, cors);
  }
  const actorEmail = identity.user.email.toLowerCase();
  const url = new URL(request.url);
  const pathParts = url.pathname.split("/").filter(Boolean);
  const functionIndex = pathParts.lastIndexOf("studio-admin");
  const segments = functionIndex >= 0
    ? pathParts.slice(functionIndex + 1)
    : pathParts.filter(part => part !== "functions" && part !== "v1");
  const resource = segments[0] || "";

  if (request.method === "GET" && resource === "authz") {
    const { data: allow, error: allowError } = await admin.from("studio_admins")
      .select("enabled").eq("email", identity.user.email.toLowerCase()).maybeSingle();
    if (allowError) return respond({ error: "Could not verify account permissions" }, 500, cors);
    return respond({ user_id: identity.user.id, is_admin: Boolean(allow?.enabled) }, 200, cors);
  }

  // Aggregate-only storage overview is available to any verified account.
  // No email, username, account ID, or per-user usage is returned.
  if (request.method === "GET" && resource === "stats") {
    let totalUsers = 0;
    for (let page = 1; page <= 1000; page += 1) {
      const { data: authPage, error: authError } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (authError) return respond({ error: "Could not load account statistics" }, 500, cors);
      const batch = authPage.users || [];
      totalUsers += batch.length;
      if (batch.length < 1000) break;
    }
    const { data: limits, error: limitsError } = await admin.from("studio_storage_limits").select("user_id,quota_bytes");
    if (limitsError) return respond({ error: "Could not load storage allowances" }, 500, cors);
    let totalUsed = 0;
    for (let offset = 0; offset < 50000; offset += 1000) {
      const { data, error } = await admin.from("studio_files").select("size_bytes").range(offset, offset + 999);
      if (error) return respond({ error: "Could not load storage usage" }, 500, cors);
      totalUsed += (data || []).reduce((sum, file) => sum + Number(file.size_bytes || 0), 0);
      if (!data || data.length < 1000) break;
    }
    const configuredQuota = (limits || []).reduce((sum, row) => sum + Number(row.quota_bytes || 0), 0);
    const totalQuota = configuredQuota + Math.max(0, totalUsers - (limits || []).length) * 52428800;
    return respond({
      total_users: totalUsers,
      total_storage_bytes: totalQuota,
      storage_used_bytes: totalUsed,
      storage_remaining_bytes: Math.max(0, totalQuota - totalUsed),
      updated_at: new Date().toISOString()
    }, 200, cors);
  }

  const { data: allow, error: allowError } = await admin.from("studio_admins")
    .select("enabled").eq("email", actorEmail).maybeSingle();
  if (allowError || !allow?.enabled) return respond({ error: "Administrator access denied" }, 403, cors);

  const targetId = segments[1] || "";
  const audit = async (action: string, target: string | null, details: Record<string, unknown> = {}) => {
    await admin.from("studio_admin_audit").insert({ actor_email: actorEmail, action, target_user_id: target, details });
  };
  const readJson = async () => { try { return await request.json(); } catch { throw new Error("A valid JSON body is required"); } };

  try {
    if (request.method === "GET" && resource === "users") {
      const page = Math.max(1, Math.min(1000, Number(url.searchParams.get("page") || 1)));
      const perPage = Math.max(1, Math.min(100, Number(url.searchParams.get("per_page") || 50)));
      const search = (url.searchParams.get("search") || "").trim().toLowerCase();
      let pageUsers: any[] = [];
      let matchingTotal: number | null = null;
      if (search) {
        for (let scanPage = 1; scanPage <= 100; scanPage += 1) {
          const { data, error } = await admin.auth.admin.listUsers({ page: scanPage, perPage: 100 });
          if (error) throw error;
          const batch = data.users || [];
          pageUsers.push(...batch.filter(user => (user.email || "").toLowerCase().includes(search)));
          if (batch.length < 100) break;
        }
        matchingTotal = pageUsers.length;
        pageUsers = pageUsers.slice((page - 1) * perPage, page * perPage);
      } else {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
        if (error) throw error;
        pageUsers = data.users || [];
        matchingTotal = data.total ?? null;
      }
      const { data: limits, error: limitsError } = await admin.from("studio_storage_limits").select("user_id,quota_bytes");
      if (limitsError) throw limitsError;
      const files: { user_id: string; size_bytes: number }[] = [];
      for (let offset = 0; offset < 50000; offset += 1000) {
        const { data, error } = await admin.from("studio_files").select("user_id,size_bytes").range(offset, offset + 999);
        if (error) throw error;
        files.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      const usage = new Map<string, number>();
      for (const file of files) usage.set(file.user_id, (usage.get(file.user_id) || 0) + Number(file.size_bytes || 0));
      const quotas = new Map((limits || []).map((limit: { user_id: string; quota_bytes: number }) => [limit.user_id, Number(limit.quota_bytes)]));
      return respond({
        users: pageUsers.map(user => ({
          id: user.id, email: user.email, created_at: user.created_at,
          last_sign_in_at: user.last_sign_in_at, email_confirmed_at: user.email_confirmed_at,
          banned_until: user.banned_until || null,
          storage_used_bytes: usage.get(user.id) || 0,
          quota_bytes: quotas.get(user.id) || 52428800
        })),
        page, per_page: perPage, total: matchingTotal
      }, 200, cors);
    }
    if (request.method === "POST" && resource === "users" && targetId && uuidPattern.test(targetId) && ["ban", "unban"].includes(segments[2] || "")) {
      if (targetId === identity.user.id) return respond({ error: "You cannot suspend your own administrator account" }, 400, cors);
      const action = segments[2];
      const { data, error } = await admin.auth.admin.updateUserById(targetId, { ban_duration: action === "ban" ? "876000h" : "none" });
      if (error) throw error;
      await audit(action, targetId);
      return respond({ success: true, user: { id: data.user.id, banned_until: data.user.banned_until || null } }, 200, cors);
    }
    if (request.method === "PATCH" && resource === "users" && targetId && uuidPattern.test(targetId) && segments[2] === "quota") {
      const body = await readJson();
      const quota = Number(body.quota_bytes);
      if (!Number.isSafeInteger(quota) || quota < 1 || quota > 9007199254740991) {
        return respond({ error: "Quota must be a positive whole number of bytes within the supported integer range" }, 400, cors);
      }
      let usedBytes = 0;
      for (let offset = 0; offset < 50000; offset += 1000) {
        const { data: usageRows, error: usageError } = await admin.from("studio_files")
          .select("size_bytes").eq("user_id", targetId).range(offset, offset + 999);
        if (usageError) throw usageError;
        usedBytes += (usageRows || []).reduce((total: number, row: { size_bytes: number }) => total + Number(row.size_bytes || 0), 0);
        if (!usageRows || usageRows.length < 1000) break;
      }
      if (quota < usedBytes) {
        return respond({
          error: "The new allowance cannot be lower than this account's current usage (" + usedBytes + " bytes).",
          storage_used_bytes: usedBytes,
          minimum_quota_bytes: usedBytes
        }, 409, cors);
      }
      const { error } = await admin.from("studio_storage_limits").upsert({ user_id: targetId, quota_bytes: quota, updated_at: new Date().toISOString() });
      if (error) {
        if (error.code === "23514") return respond({ error: error.message }, 409, cors);
        throw error;
      }
      await audit("quota_updated", targetId, { quota_bytes: quota, storage_used_bytes: usedBytes });
      return respond({ success: true, quota_bytes: quota, storage_used_bytes: usedBytes }, 200, cors);
    }
    if (request.method === "DELETE" && resource === "users" && targetId && uuidPattern.test(targetId)) {
      if (targetId === identity.user.id) return respond({ error: "You cannot delete your own administrator account" }, 400, cors);

      const { data: targetData, error: targetLookupError } = await admin.auth.admin.getUserById(targetId);
      if (targetLookupError || !targetData.user) return respond({ error: "The target account was not found" }, 404, cors);
      const targetEmail = String(targetData.user.email || "").trim().toLowerCase();
      if (targetEmail === "k210209.studios@gmail.com") {
        return respond({ error: "The primary K210209 Studios administrator account cannot be deleted from this interface" }, 403, cors);
      }

      // K2-X stores document content separately in Neon. Require that cleanup to
      // succeed before deleting the shared Studio identity.
      const k2xResponse = await fetch("https://k2-x.onrender.com/api/admin/users/" + encodeURIComponent(targetId) + "/data", {
        method: "DELETE",
        headers: { Authorization: "Bearer " + token, Accept: "application/json" },
        signal: AbortSignal.timeout(30000),
        cache: "no-store"
      });
      const k2xResult = await k2xResponse.json().catch(() => ({}));
      if (!k2xResponse.ok || k2xResult.success !== true) {
        throw new Error("K2-X data cleanup failed; the Studio account was not deleted. Retry after K2-X is available.");
      }

      const rows: { id: string; object_path: string }[] = [];
      for (let offset = 0; offset < 100000; offset += 1000) {
        const { data, error } = await admin.from("studio_files")
          .select("id,object_path").eq("user_id", targetId).range(offset, offset + 999);
        if (error) throw error;
        rows.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      const paths = rows.map(row => row.object_path);

      // The account UI first removes private Backblaze B2 objects through the
      // authenticated Docu Blend server. Keep legacy Supabase Storage cleanup too.
      for (let offset = 0; offset < paths.length; offset += 100) {
        const { error } = await admin.storage.from("studio-shared").remove(paths.slice(offset, offset + 100));
        if (error) throw new Error("Legacy Storage cleanup failed; account was not deleted: " + error.message);
      }

      const ids = (rows || []).map(row => row.id);
      for (let offset = 0; offset < ids.length; offset += 100) {
        const { error } = await admin.from("studio_files").delete().in("id", ids.slice(offset, offset + 100));
        if (error) throw error;
      }

      const [folderDelete, quotaDelete, termsDelete, adminAllowlistDelete] = await Promise.all([
        admin.from("studio_folders").delete().eq("user_id", targetId).select("id"),
        admin.from("studio_storage_limits").delete().eq("user_id", targetId).select("user_id"),
        admin.from("studio_terms_acceptances").delete().eq("user_id", targetId).select("terms_version"),
        targetEmail ? admin.from("studio_admins").delete().eq("email", targetEmail).select("email") : Promise.resolve({ data: [], error: null })
      ]);
      for (const result of [folderDelete, quotaDelete, termsDelete, adminAllowlistDelete]) {
        if (result.error) throw result.error;
      }

      const { error: deleteError } = await admin.auth.admin.deleteUser(targetId);
      if (deleteError) throw deleteError;
      await audit("user_deleted", targetId, {
        removed_files: paths.length,
        removed_folders: folderDelete.data?.length || 0,
        removed_storage_limits: quotaDelete.data?.length || 0,
        removed_terms_acceptances: termsDelete.data?.length || 0,
        removed_admin_allowlist: adminAllowlistDelete.data?.length || 0,
        removed_k2x_documents: Number(k2xResult.documents_deleted || 0),
        removed_k2x_revisions: Number(k2xResult.revisions_deleted || 0),
        removed_k2x_jobs: Number(k2xResult.jobs_deleted || 0)
      });
      return respond({
        success: true,
        removed_files: paths.length,
        removed_k2x_documents: Number(k2xResult.documents_deleted || 0),
        removed_k2x_revisions: Number(k2xResult.revisions_deleted || 0),
        removed_k2x_jobs: Number(k2xResult.jobs_deleted || 0),
        removed_folders: folderDelete.data?.length || 0,
        removed_storage_limits: quotaDelete.data?.length || 0,
        removed_terms_acceptances: termsDelete.data?.length || 0
      }, 200, cors);
    }
    if (request.method === "GET" && resource === "audit") {
      const { data, error } = await admin.from("studio_admin_audit").select("id,actor_email,action,target_user_id,details,created_at")
        .order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return respond({ events: data || [] }, 200, cors);
    }
    return respond({ error: "Route not found" }, 404, cors);
  } catch (error) {
    return respond({ error: error instanceof Error ? error.message : "Admin request failed" }, 500, cors);
  }
});
