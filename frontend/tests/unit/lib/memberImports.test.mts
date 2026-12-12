import assert from "node:assert/strict";
import { test } from "node:test";
import { importCounts, canApproveImport, countImportBatches } from "../../../src/lib/memberImports.ts";
import { requestErrorKey } from "../../../src/i18n/requestError.ts";
import type { ImportBatch, ImportBatchCount, ImportRow } from "../../../src/api/memberImports.ts";
const row = (action: ImportRow["action"], errors: string[] = []): ImportRow => ({ rowNumber: 2, name: "Member", email: "member@example.test", requestedAdmin: false, action, syntaxErrors: [], errors, expectedAccountId: null, expectedState: null, resultAccountId: null, membership: null, delivery: null });
const batch = (origin: ImportBatch["origin"] = "ORGANIZATION_ADMIN", status: ImportBatch["status"] = "DRAFT", rows = [row("CREATE")]): ImportBatch => ({ id: "batch", previousBatchId: null, origin, organizationId: 1, organizationName: "Host", initiatorId: 1, initiatorName: "Admin", revision: 1, status, consentActorId: null, consentAt: null, decisionActorId: null, decisionAt: null, decisionReason: null, createdAt: "2026-12-11T12:00:00Z", errors: [], rows });
test("whole-list approval distinguishes the three origins, skips, row errors and terminal states", () => {
  assert.equal(canApproveImport(batch(), false), true);
  assert.equal(canApproveImport(batch(), true), false);
  assert.equal(canApproveImport(batch("ORGANIZATION_ADMIN", "SUBMITTED"), true), true);
  assert.equal(canApproveImport(batch("PLATFORM_ADMIN"), true), true);
  assert.equal(canApproveImport(batch("PLATFORM_ADMIN"), false), false);
  assert.equal(canApproveImport(batch("PLATFORM_ADMIN"), true, true), false);
  for (const status of ["REJECTED", "CANCELLED", "APPLIED"] as const) assert.equal(canApproveImport(batch("PLATFORM_ADMIN", status), true), false);
  assert.equal(canApproveImport(batch("PLATFORM_ADMIN", "DRAFT", [row("SKIP_EXISTING")]), true), false);
  const invalid = batch("PLATFORM_ADMIN", "DRAFT", [row("CREATE"), row("ERROR", ["DUPLICATE_EMAIL"])]);
  assert.equal(canApproveImport(invalid, true), false);assert.deepEqual(importCounts(invalid), { create: 1, skip: 0, errors: 1 });
  invalid.errors = ["INITIAL_ADMIN_REQUIRED"];assert.equal(importCounts(invalid).errors, 2);
});
test("import errors provide localized remedies without exposing diagnostics", () => {
  const codes = { IMPORT_WORKBOOK_INVALID: "importWorkbookInvalid", IMPORT_STALE: "importStale", IMPORT_CONSENT_REQUIRED: "importConsentRequired", IMPORT_DELIVERY_CONFIGURATION: "importDeliveryConfiguration", IMPORT_VALIDATION_FAILED: "importValidationFailed", IMPORT_NO_NEW_MEMBERS: "importNoNewMembers", IMPORT_ORGANIZATION_CLOSED: "importOrganizationClosed" };
  for (const [errorCode, key] of Object.entries(codes)) assert.equal(requestErrorKey({ response: { data: { errorCode, message: "private row data" } } }), key);
});

test("import totals distinguish unknown counts and combine complete status/source facets", () => {
  const counts: ImportBatchCount[] = [
    { status: "APPLIED", origin: "PLATFORM_ADMIN", count: 125 },
    { status: "SUBMITTED", origin: "ORGANIZATION_ADMIN", count: 3 },
    { status: "DRAFT", origin: "PLATFORM_ADMIN", count: 2 },
  ];
  assert.equal(countImportBatches(null), null);
  assert.equal(countImportBatches([]), 0);
  assert.equal(countImportBatches(counts), 130);
  assert.equal(countImportBatches(counts, "ALL", "PLATFORM_ADMIN"), 127);
  assert.equal(countImportBatches(counts, "SUBMITTED", "ORGANIZATION_ADMIN"), 3);
  assert.equal(countImportBatches(counts, "APPLIED", "ORGANIZATION_ADMIN"), 0);
});
