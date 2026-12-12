import type { ImportBatch, ImportBatchCount } from "../api/memberImports.ts";
export function countImportBatches(counts: ImportBatchCount[] | null, status: ImportBatch["status"] | "ALL" = "ALL", origin: ImportBatch["origin"] | "ALL" = "ALL") {
  return counts === null ? null : counts.reduce((total, item) => total + ((status === "ALL" || item.status === status) && (origin === "ALL" || item.origin === origin) ? item.count : 0), 0);
}
export function importMatches(batch: ImportBatch, query: string) {
  return !query || [batch.organizationName, batch.initiatorName, ...batch.rows.flatMap(row => [row.name, row.email])]
    .some(value => value?.toLocaleLowerCase().includes(query));
}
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
