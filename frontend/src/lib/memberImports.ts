import type { ImportBatch } from "../api/memberImports.ts";
export function importCounts(batch: ImportBatch) {
  return { create: batch.rows.filter(r => r.action === "CREATE").length,
    skip: batch.rows.filter(r => r.action === "SKIP_EXISTING").length,
    errors: batch.errors.length + batch.rows.filter(r => r.errors.length > 0).length };
}
export function canApproveImport(batch: ImportBatch, platform: boolean, stale = false) {
  const counts = importCounts(batch);
  return !stale && counts.errors === 0 && counts.create > 0 && (platform
    ? (batch.origin === "PLATFORM_ADMIN" && batch.status === "DRAFT") || batch.status === "SUBMITTED"
    : batch.origin === "ORGANIZATION_ADMIN" && batch.status === "DRAFT");
}
