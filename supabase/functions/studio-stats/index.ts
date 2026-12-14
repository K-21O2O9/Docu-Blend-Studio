import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";

const ALLOWED_ORIGINS = new Set([
  "https://k2-x.onrender.com",
  "https://studio.k210209-studios.online",
  "https://ai.k210209-studios.online",
  "https://docu-blend-studio.onrender.com",
  "http://localhost:3000",
  "http://127.0.0.1:3000"
]);
const STORAGE_CAPACITY_BYTES = 1_000_000_000; // Supabase Free plan: 1 GB file storage.
const headers = (origin: string) => ({
  "Content-Type": "application/json",
  "Cache-Control": "no-store, max-age=0",
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Vary": "Origin"
});
const json = (body: unknown, status: number, origin: string) =>
  new Response(JSON.stringify(body), { status, headers: headers(origin) });

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin") || "";
  if (!ALLOWED_ORIGINS.has(origin)) {
    return new Response(JSON.stringify({ error: "Origin not allowed" }), {
      status: 403,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
    });
  }
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: headers(origin) });
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return json({ error: "Statistics service is not configured" }, 503, origin);

  const token = (request.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1] || "";
  if (!token) return json({ error: "Authentication required" }, 401, origin);

  try {
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data: identity, error: identityError } = await admin.auth.getUser(token);
    if (identityError || !identity.user) return json({ error: "A valid Studio account is required" }, 401, origin);

    // Count registered Studio identities without returning any account details.
    let totalUsers = 0;
    for (let page = 1; page <= 1000; page += 1) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      const users = data.users || [];
      totalUsers += users.length;
      if (users.length < 1000) break;
    }

    // studio_files is the authoritative reservation ledger for both Studio apps.
    // It is updated alongside every managed upload/delete and contains no public file data.
    let storageUsedBytes = 0;
    for (let offset = 0; offset < 1_000_000; offset += 1000) {
      const { data, error } = await admin.from("studio_files")
        .select("size_bytes")
        .range(offset, offset + 999);
      if (error) throw error;
      const rows = data || [];
      storageUsedBytes += rows.reduce((sum: number, row: { size_bytes: number }) =>
        sum + Number(row.size_bytes || 0), 0);
      if (rows.length < 1000) break;
    }

    return json({
      total_users: totalUsers,
      total_storage_bytes: STORAGE_CAPACITY_BYTES,
      storage_used_bytes: storageUsedBytes,
      storage_remaining_bytes: Math.max(0, STORAGE_CAPACITY_BYTES - storageUsedBytes),
      updated_at: new Date().toISOString()
    }, 200, origin);
  } catch (error) {
    return json({
      error: error instanceof Error ? error.message : "Unable to load Studio statistics"
    }, 500, origin);
  }
});
