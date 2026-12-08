import process from "node:process";

const base = String(process.env.B2_CLEANUP_URL || "").replace(/\\/+$/, "");
const secret = String(process.env.B2_CLEANUP_SECRET || "");
if (!base || !secret) {
  console.error("Set B2_CLEANUP_URL and B2_CLEANUP_SECRET for the expiry worker.");
  process.exit(2);
}

const response = await fetch(base + "/api/cloud/cleanup", {
  method: "POST",
  headers: { "X-Cleanup-Secret": secret, "Accept": "application/json" },
  signal: AbortSignal.timeout(120_000),
  cache: "no-store"
});
const result = await response.json().catch(() => ({}));
if (!response.ok || result.ok !== true) {
  console.error("Backblaze expiry cleanup did not complete:", response.status, result.error || result);
  process.exit(1);
}
console.log(JSON.stringify({
  status: "ok",
  removed_files: Number(result.removed_files || 0),
  removed_metadata: Number(result.removed_metadata || 0),
  failed_files: Number(result.failed_files || 0),
  checked_at: result.checked_at
}));
