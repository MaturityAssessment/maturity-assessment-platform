import assert from "node:assert/strict";
import { test } from "node:test";
import { adminErrorKey } from "../../../src/i18n/adminErrors.ts";

const failure = (errorCode: string, status = 400) => ({ response: { status, data: { errorCode, message: "Private diagnostic" } } });

test("credential delivery codes keep each operation's rollback guidance", () => {
  for (const [operation, prefix] of [["create", "adminCreate"], ["reset", "adminReset"], ["approve", "adminApprove"]] as const) {
    assert.equal(adminErrorKey(failure("TEMPORARY_PASSWORD_EMAIL_UNAVAILABLE", 503), operation), `${prefix}EmailUnavailable`);
    assert.equal(adminErrorKey(failure("TEMPORARY_PASSWORD_EMAIL_FAILED", 503), operation), `${prefix}EmailFailed`);
  }
});

test("admin identity, reset and retention codes use administrator remedies", () => {
  for (const [code, key] of Object.entries({ EMAIL_ALREADY_EXISTS: "adminEmailExists", USER_NOT_FOUND: "adminUserNotFound", PASSWORD_RESET_REQUIRED: "adminPasswordResetRequired", REJECTED_ACCOUNT_RETAINED: "adminRejectedRetained", USER_HAS_CAMPAIGN_MEMBERSHIPS: "adminCampaignMemberships" })) {
    assert.equal(adminErrorKey(failure(code), "delete"), key);
  }
  assert.equal(adminErrorKey(failure("INSUFFICIENT_PERMISSIONS", 401), "create"), "insufficientPermissions");
  assert.equal(adminErrorKey(failure("ORGANIZATION_LAST_ADMINISTRATOR"), "delete"), "organizationLastAdministrator");
});

test("empty and broad legacy errors retain action-specific guidance without exposing diagnostics", () => {
  for (const error of [{ response: { status: 400 } }, failure("BAD_REQUEST"), failure("REQUEST_REJECTED")]) {
    assert.equal(adminErrorKey(error, "delete"), "adminDeleteBlocked");
    assert.equal(adminErrorKey(error, "update"), "adminUpdateInvalid");
  }
  assert.equal(adminErrorKey({ response: { status: 404 } }, "reset"), "adminUserNotFound");
  assert.equal(adminErrorKey({ response: { status: 404 } }, "deleteAssessment"), "resourceNotFound");
  for (const error of [null, "Private diagnostic", { errorCode: "toString" }, { response: { data: "Private diagnostic" } }]) {
    assert.equal(adminErrorKey(error, "create"), "adminCreateFailed");
  }
});

test("reviewed deletion errors give distinct remedies", () => {
  for (const [code, key] of Object.entries({ DELETION_PREVIEW_REQUIRED: "deletionPreviewRequired", DELETION_PREVIEW_STALE: "deletionPreviewStale", DELETION_REPLACEMENT_INVALID: "deletionReplacementInvalid", DELETION_SELF_FORBIDDEN: "deletionSelfForbidden", ORGANIZATION_CLOSURE_CONFIRMATION_REQUIRED: "deletionClosureRequired" })) {
    assert.equal(adminErrorKey(failure(code, 409), "delete"), key);
  }
});
