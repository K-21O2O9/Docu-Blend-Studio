import { randomUUID } from "node:crypto";
const SUPABASE_URL = (process.env.SUPABASE_URL || "https://qfkbvwtpbjqodaqlhixu.supabase.co").replace(/\/+$/, "");
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || "sb_publishable_vkfzBl6G_SCY62baatQ1ig_qb1IDnXF";
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const TOTAL_STORAGE_BYTES = 9 * 1024 * 1024 * 1024; // 9 GiB Studio shared-storage allowance
let authCache = null;
let usageCache = null;

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }
});
const errorMessage = data => data?.message || data?.error_description || data?.code || "Backblaze request failed";

async function authenticate(request, env) {
  const url = new URL(request.url);
  if ((url.pathname === "/api/cloud/internal-object" && request.method === "DELETE") || (url.pathname === "/api/cloud/internal-health" && request.method === "GET") || (url.pathname === "/api/cloud/internal-self-test" && request.method === "POST")) {
    const expected = String(env.B2_CLEANUP_SECRET || "");
    const supplied = String(request.headers.get("X-Cleanup-Secret") || "");
    if (expected && supplied.length === expected.length && Buffer.from(supplied).equals(Buffer.from(expected))) {
      return { id: "scheduled-cleanup", email: "scheduled-cleanup@internal" };
    }
    throw Object.assign(new Error("Cleanup authorization failed."), { status: 403 });
  }
  if (url.pathname === "/api/cloud/cleanup" && request.method === "POST") {
    const expected = String(env.B2_CLEANUP_SECRET || "");
    const supplied = String(request.headers.get("X-Cleanup-Secret") || "");
    if (expected && supplied.length === expected.length && Buffer.from(supplied).equals(Buffer.from(expected))) {
      return { id: "scheduled-cleanup", email: "scheduled-cleanup@internal" };
    }
    throw Object.assign(new Error("Cleanup authorization failed."), { status: 403 });
  }
  const token = (request.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw Object.assign(new Error("Sign in is required."), { status: 401 });
  const response = await fetch(SUPABASE_URL + "/auth/v1/user", {
    headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + token }, cache: "no-store"
  });
  const user = await response.json().catch(() => ({}));
  if (!response.ok || !user.id) throw Object.assign(new Error("Your Studio session is invalid or expired. Please sign in again."), { status: 401 });
  return user;
}

function config(env) {
  const keyId = env.B2_KEY_ID, applicationKey = env.B2_APPLICATION_KEY;
  const bucketId = env.B2_BUCKET_ID || "67e85abad9265641af200813";
  const bucketName = String(env.B2_BUCKET_NAME || "").trim();
  if (!keyId || !applicationKey || !bucketId) {
    throw Object.assign(new Error("Backblaze is not fully configured. Check B2_KEY_ID, B2_APPLICATION_KEY, B2_BUCKET_ID and B2_BUCKET_NAME in Render."), { status: 503 });
  }
  return { keyId, applicationKey, bucketId, bucketName };
}

async function authorize(env) {
  const c = config(env);
  if (authCache && authCache.expiresAt > Date.now() + 60000) return { ...authCache };
  const basic = Buffer.from(c.keyId + ":" + c.applicationKey).toString("base64");
  const response = await fetch("https://api.backblazeb2.com/b2api/v2/b2_authorize_account", {
    headers: { Authorization: "Basic " + basic }, cache: "no-store"
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(errorMessage(data)), { status: response.status });
  if (data.allowed?.bucketId && data.allowed.bucketId !== c.bucketId) {
    throw Object.assign(new Error("The Backblaze application key is restricted to a different bucket. Check B2_BUCKET_ID."), { status: 403 });
  }
  const capabilities = new Set(data.allowed?.capabilities || []);
  const required = ["listBuckets", "listFiles", "readFiles", "writeFiles", "deleteFiles"];
  const missing = required.filter(capability => !capabilities.has(capability));
  if (missing.length) {
    throw Object.assign(new Error("Backblaze application key is missing required capabilities: " + missing.join(", ") + ". Create a bucket-restricted key with listBuckets, listFiles, readFiles, writeFiles and deleteFiles."), { status: 403 });
  }
  const elevatedCapabilities = [...capabilities].filter(capability =>
    /^(writeKeys|deleteKeys|writeBuckets|deleteBuckets|bypassGovernance|writeBucket|deleteBucket|writeFileRetention|writeFileLegalHold|shareFiles)/i.test(capability)
  );
  const securityWarnings = [];
  if (!data.allowed?.bucketId) securityWarnings.push("The configured Backblaze key is account-wide; restrict it to the configured bucket.");
  if (elevatedCapabilities.length) securityWarnings.push("The configured Backblaze key has elevated capabilities: " + elevatedCapabilities.join(", "));
  if (String(env.B2_REQUIRE_BUCKET_SCOPED_KEY || "").toLowerCase() === "true" && data.allowed?.bucketId !== c.bucketId) {
    throw Object.assign(new Error("B2_REQUIRE_BUCKET_SCOPED_KEY is enabled, but the application key is not restricted to the configured bucket."), { status: 403 });
  }
  const baseAuth = { apiUrl: data.apiUrl, downloadUrl: data.downloadUrl, authorizationToken: data.authorizationToken };
  const bucketList = await b2Post(baseAuth, "b2_list_buckets", { accountId: data.accountId, bucketId: c.bucketId });
  const bucket = (bucketList.buckets || []).find(item => item.bucketId === c.bucketId);
  if (!bucket?.bucketName) {
    throw Object.assign(new Error("Backblaze could not confirm the configured bucket name. Check the key's listBuckets/readBuckets permissions and bucket ID."), { status: 502 });
  }
  if (c.bucketName && c.bucketName !== bucket.bucketName) {
    console.warn("[B2] B2_BUCKET_NAME did not match Backblaze's bucket record; using the verified bucket name.");
  }
  authCache = {
    ...baseAuth,
    capabilities: data.allowed?.capabilities || [],
    securityWarnings,
    keyScope: data.allowed?.bucketId === c.bucketId ? "bucket" : "account",
    expiresAt: Date.now() + 20 * 60 * 60 * 1000,
    config: { ...c, bucketName: bucket.bucketName }
  };
  return authCache;
}

async function b2Post(auth, action, payload) {
  const response = await fetch(auth.apiUrl + "/b2api/v2/" + action, {
    method: "POST", headers: { Authorization: auth.authorizationToken, "Content-Type": "application/json" },
    body: JSON.stringify(payload), cache: "no-store"
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(errorMessage(data)), { status: response.status });
  return data;
}

function safePath(value, userId) {
  const path = String(value || "");
  if (!path || path.length > 1024 || path.startsWith("/") || path.includes("\\") ||
      path.split("/").some(part => !part || part === "." || part === "..") ||
      !path.startsWith(userId + "/")) {
    throw Object.assign(new Error("Invalid file path or access denied."), { status: 403 });
  }
  return path;
}

async function upload(auth, path, request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_FILE_BYTES) throw Object.assign(new Error("Files are limited to 50 MiB."), { status: 413 });
  const data = await b2Post(auth, "b2_get_upload_url", { bucketId: auth.config.bucketId });
  const bytes = Buffer.from(await request.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_FILE_BYTES) throw Object.assign(new Error("The file is empty or exceeds 50 MiB."), { status: 413 });
  const mime = request.headers.get("Content-Type") || "application/octet-stream";
  const response = await fetch(data.uploadUrl, {
    method: "POST",
    headers: {
      Authorization: data.authorizationToken,
      "X-Bz-File-Name": encodeURIComponent(path),
      "Content-Type": mime,
      "X-Bz-Content-Sha1": "do_not_verify",
      "X-Bz-Info-src_last_modified_millis": String(Date.now())
    },
    body: bytes
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(errorMessage(result)), { status: response.status });
  usageCache = null;
  return { fileId: result.fileId, fileName: result.fileName, size: bytes.length };
}

async function findFile(auth, path) {
  const result = await b2Post(auth, "b2_list_file_names", { bucketId: auth.config.bucketId, prefix: path, maxFileCount: 100 });
  return (result.files || []).find(file => file.fileName === path) || null;
}

async function listFileVersions(auth, path) {
  let startFileId;
  const removed = [];
  // Always read the first page after a delete; the cursor can move when versions disappear.
  while (true) {
    const result = await b2Post(auth, "b2_list_file_versions", {
      bucketId: auth.config.bucketId,
      startFileName: path,
      ...(startFileId ? { startFileId } : {}),
      maxFileCount: 1000
    });
    const matches = (result.files || []).filter(file => file.fileName === path);
    if (!matches.length) break;
    for (const file of matches) {
      await b2Post(auth, "b2_delete_file_version", { fileId: file.fileId, fileName: file.fileName });
      removed.push(file.fileId);
    }
    // If more versions of this name exist, query again from the beginning.
    if (matches.length < 1000 && !(result.nextFileName === path && result.nextFileId)) break;
    startFileId = undefined;
  }
  return removed;
}

async function removeFile(auth, path) {
  await listFileVersions(auth, path);
  const remaining = await b2Post(auth, "b2_list_file_versions", {
    bucketId: auth.config.bucketId, startFileName: path, maxFileCount: 1000
  });
  if ((remaining.files || []).some(file => file.fileName === path)) {
    throw Object.assign(new Error("Backblaze still reports file versions after deletion; metadata was retained for safety."), { status: 502 });
  }
  usageCache = null;
}

async function listBucketUsage(auth) {
  // Backblaze B2 v2 returns contentLength (not size) for uploaded objects.
  // List versions rather than only current names so hidden/older uploaded
  // versions are included in the real bucket storage total.
  if (usageCache && usageCache.expiresAt > Date.now()) return { ...usageCache.value };

  let startFileName, startFileId, used = 0, count = 0;
  while (true) {
    const result = await b2Post(auth, "b2_list_file_versions", {
      bucketId: auth.config.bucketId,
      maxFileCount: 1000,
      ...(startFileName ? { startFileName } : {}),
      ...(startFileId ? { startFileId } : {})
    });
    const files = result.files || [];
    for (const file of files) {
      if (file.action !== "upload") continue;
      const size = Number(file.contentLength ?? file.size ?? 0);
      if (!Number.isFinite(size) || size < 0) continue;
      used += size;
      count++;
    }

    const nextFileName = result.nextFileName || null;
    const nextFileId = result.nextFileId || null;
    if (!nextFileName || !nextFileId) break;
    if (nextFileName === startFileName && nextFileId === startFileId) {
      throw Object.assign(new Error("Backblaze returned a repeated storage-list cursor."), { status: 502 });
    }
    startFileName = nextFileName;
    startFileId = nextFileId;
  }

  const value = {
    storage_used_bytes: used,
    file_count: count,
    stored_versions: count,
    updated_at: new Date().toISOString()
  };
  usageCache = { value, expiresAt: Date.now() + 5000 };
  return { ...value };
}

export async function onRequest({ request, env }) {
  try {
    const user = await authenticate(request, env);
    const url = new URL(request.url);
    const auth = await authorize(env);
    if (url.pathname === "/api/cloud/upload" && request.method === "POST") {
      const path = safePath(url.searchParams.get("path"), user.id);
      const result = await upload(auth, path, request);
      return json({ ok: true, ...result });
    }
    if (url.pathname === "/api/cloud/object" && request.method === "GET") {
      const path = safePath(url.searchParams.get("path"), user.id);
      const download = auth.downloadUrl + "/file/" + encodeURIComponent(auth.config.bucketName) + "/" + path.split("/").map(encodeURIComponent).join("/");
      const response = await fetch(download, { headers: { Authorization: auth.authorizationToken }, cache: "no-store" });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw Object.assign(new Error(errorMessage(body)), { status: response.status });
      }
      return new Response(response.body, { status: 200, headers: {
        "Content-Type": response.headers.get("Content-Type") || "application/octet-stream",
        "Content-Length": response.headers.get("Content-Length") || "",
        "Cache-Control": "private, no-store",
        "Content-Disposition": "attachment"
      }});
    }
    if (url.pathname === "/api/cloud/object" && request.method === "DELETE") {
      const path = safePath(url.searchParams.get("path"), user.id);
      await removeFile(auth, path);
      return json({ ok: true });
    }
    if (url.pathname === "/api/cloud/admin-user" && request.method === "DELETE") {
      if (String(user.email || "").toLowerCase() !== "k210209.studios@gmail.com") {
        throw Object.assign(new Error("Administrator access required."), { status: 403 });
      }
      const targetId = String(url.searchParams.get("user_id") || "");
      if (!/^[0-9a-f-]{20,64}$/i.test(targetId)) throw Object.assign(new Error("Invalid account ID."), { status: 400 });
      let startFileName;
      let removed = 0;
      do {
        const result = await b2Post(auth, "b2_list_file_names", {
          bucketId: auth.config.bucketId, prefix: targetId + "/", maxFileCount: 1000,
          ...(startFileName ? { startFileName } : {})
        });
        const files = result.files || [];
        for (const file of files) {
          await b2Post(auth, "b2_delete_file_version", { fileId: file.fileId, fileName: file.fileName });
          removed++;
        }
        startFileName = result.nextFileName || null;
        if (files.length < 1000) break;
      } while (startFileName);
      usageCache = null;
      return json({ ok: true, removed });
    }
    if (url.pathname === "/api/cloud/internal-self-test" && request.method === "POST") {
      const ownerId = "00000000-0000-4000-8000-000000000000";
      const objectPath = ownerId + "/__system_health__/" + randomUUID() + ".txt";
      const expected = Buffer.from("K210209 Backblaze B2 connectivity self-test");
      let uploaded = false;
      try {
        const uploadResult = await upload(auth, objectPath, new Request("https://internal.invalid/upload", {
          method: "POST",
          headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Length": String(expected.length) },
          body: expected
        }));
        uploaded = true;
        const storedName = uploadResult.fileName || objectPath;
        const downloadUrl = auth.downloadUrl + "/file/" + encodeURIComponent(auth.config.bucketName) + "/" +
          storedName.split("/").map(encodeURIComponent).join("/");
        const downloaded = await fetch(downloadUrl, { headers: { Authorization: auth.authorizationToken }, cache: "no-store" });
        if (!downloaded.ok) {
          const detail = (await downloaded.text().catch(() => "")).slice(0, 240);
          throw Object.assign(new Error("Temporary test download failed with HTTP " + downloaded.status + (detail ? ": " + detail : "")), { status: 502 });
        }
        const actual = Buffer.from(await downloaded.arrayBuffer());
        if (!actual.equals(expected)) throw Object.assign(new Error("Downloaded test object did not match the uploaded content."), { status: 502 });
        await removeFile(auth, objectPath);
        uploaded = false;
        return json({ ok: true, upload: true, private_download: true, version_deletion: true, test_object_removed: true });
      } catch (error) {
        if (uploaded) await removeFile(auth, objectPath).catch(cleanupError => console.error("[B2 self-test] Cleanup failed", cleanupError));
        throw error;
      }
    }
    if (url.pathname === "/api/cloud/internal-health" && request.method === "GET") {
      const probe = await b2Post(auth, "b2_list_file_names", { bucketId: auth.config.bucketId, maxFileCount: 1 });
      return json({
        ok: true,
        bucket_name: auth.config.bucketName,
        capabilities: auth.capabilities || [],
        key_scope: auth.keyScope || "unknown",
        security_warnings: auth.securityWarnings || [],
        api_reachable: true,
        list_permission: Array.isArray(probe.files)
      });
    }
    if (url.pathname === "/api/cloud/internal-object" && request.method === "DELETE") {
      const rawPath = String(url.searchParams.get("path") || "");
      const ownerId = rawPath.split("/")[0];
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerId)) {
        throw Object.assign(new Error("Invalid object owner path."), { status: 400 });
      }
      const objectPath = safePath(rawPath, ownerId);
      await removeFile(auth, objectPath);
      return json({ ok: true, deleted: true });
    }
    if (url.pathname === "/api/cloud/cleanup" && request.method === "POST") {
      const expected = String(env.B2_CLEANUP_SECRET || "");
      const supplied = String(request.headers.get("X-Cleanup-Secret") || "");
      if (!expected || supplied.length !== expected.length ||
          !Buffer.from(supplied).equals(Buffer.from(expected))) {
        throw Object.assign(new Error("Cleanup authorization failed."), { status: 403 });
      }
      const serviceKey = String(env.SUPABASE_SERVICE_ROLE_KEY || "");
      if (!serviceKey) throw Object.assign(new Error("SUPABASE_SERVICE_ROLE_KEY is required for scheduled expiry cleanup."), { status: 503 });
      const now = new Date().toISOString();
      let removedFiles = 0, removedMetadata = 0, failedFiles = 0;
      // Read only expired metadata; never delete a database row before B2 confirms
      // that every version of its private object has been removed.
      for (let page = 0; page < 100; page++) {
        const query = "/rest/v1/studio_files?select=id,user_id,object_path&expires_at=lt." +
          encodeURIComponent(now) + "&order=expires_at.asc&limit=100";
        const listed = await fetch(SUPABASE_URL + query, {
          headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
          cache: "no-store"
        });
        const rows = await listed.json().catch(() => []);
        if (!listed.ok || !Array.isArray(rows)) {
          throw Object.assign(new Error("Could not read expired Studio file records from Supabase."), { status: 502 });
        }
        if (!rows.length) break;
        for (const row of rows) {
          try {
            const objectPath = safePath(row.object_path, String(row.user_id || ""));
            await removeFile(auth, objectPath);
            const deleted = await fetch(SUPABASE_URL + "/rest/v1/studio_files?id=eq." + encodeURIComponent(row.id), {
              method: "DELETE",
              headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, Prefer: "return=representation" },
              cache: "no-store"
            });
            if (!deleted.ok) throw new Error("Backblaze object was deleted, but Supabase metadata deletion failed.");
            const deletedRows = await deleted.json().catch(() => []);
            if (Array.isArray(deletedRows) && deletedRows.length) removedMetadata += deletedRows.length;
            removedFiles++;
          } catch (error) {
            failedFiles++;
            console.error("[B2 expiry cleanup] Retaining metadata for failed object", row.id, error);
          }
        }
        if (rows.length < 100) break;
      }
      return json({ ok: failedFiles === 0, removed_files: removedFiles, removed_metadata: removedMetadata, failed_files: failedFiles, checked_at: now });
    }
    if (url.pathname === "/api/cloud/stats" && request.method === "GET") {
      const usage = await listBucketUsage(auth);
      return json({ ...usage, total_storage_bytes: TOTAL_STORAGE_BYTES });
    }
    return json({ error: "Not found" }, 404);
  } catch (error) {
    return json({ error: error.message || "Cloud storage request failed." }, error.status || 500);
  }
}
