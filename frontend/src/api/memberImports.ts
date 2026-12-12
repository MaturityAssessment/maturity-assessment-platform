import apiClient from "./axios";
export type ImportRow = {
  rowNumber: number; name: string; email: string; requestedAdmin: boolean;
  action: "CREATE" | "SKIP_EXISTING" | "ERROR"; syntaxErrors: string[]; errors: string[];
  expectedAccountId: number | null; expectedState: string | null; resultAccountId: number | null;
  membership: string | null; delivery: string | null;
};
export type ImportBatch = {
  id: string; previousBatchId: string | null; origin: "PLATFORM_ADMIN" | "ORGANIZATION_ADMIN";
  organizationId: number | null; organizationName: string; initiatorId: number; initiatorName: string;
  revision: number; status: "DRAFT" | "SUBMITTED" | "REJECTED" | "CANCELLED" | "APPLIED";
  consentActorId: number | null; consentAt: string | null; decisionActorId: number | null;
  decisionAt: string | null; decisionReason: string | null; createdAt: string; errors: string[]; rows: ImportRow[];
};
export type ImportBatchCount = { status: ImportBatch["status"]; origin: ImportBatch["origin"]; count: number };
export async function downloadMemberTemplate() {
  const response = await apiClient.get("/api/v1/member-imports/template", { responseType: "blob" });
  const url = URL.createObjectURL(response.data); const a = document.createElement("a");
  a.href = url; a.download = "members.xlsx"; a.click(); URL.revokeObjectURL(url);
}
