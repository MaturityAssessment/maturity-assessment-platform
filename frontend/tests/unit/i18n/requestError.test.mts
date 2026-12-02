import assert from "node:assert/strict";
import { test } from "node:test";
import { requestErrorKey } from "../../../src/i18n/requestError.ts";

test("stable backend codes take priority over HTTP status and raw diagnostics", () => {
  assert.equal(requestErrorKey({ errorCode: "INSUFFICIENT_PERMISSIONS", response: { status: 401 } }), "insufficientPermissions");
  for (const [code, key] of Object.entries({ UNAUTHORIZED: "unauthorized", INVALID_CREDENTIALS: "invalidCredentials", RESOURCE_NOT_FOUND: "resourceNotFound", INTERNAL_SERVER_ERROR: "internalServerError", UPLOAD_TOO_LARGE: "uploadTooLarge", BAD_REQUEST: "badRequest", REQUEST_REJECTED: "requestRejected", ASSISTANT_UNAVAILABLE: "assistantUnavailable" })) {
    assert.equal(requestErrorKey({ response: { data: { errorCode: code, message: "Internal diagnostic" } } }), key);
  }
});

test("missing, unknown and malformed bodies use an operation-specific fallback", () => {
  for (const error of [null, undefined, "Error", {}, { response: { data: "Bad gateway" } }, { errorCode: "toString" }, { errorCode: "UNKNOWN", errorMessage: "Private diagnostic" }]) {
    assert.equal(requestErrorKey(error), "requestFailed");
    assert.equal(requestErrorKey(error, "assistantUnavailable"), "assistantUnavailable");
  }
  assert.equal(requestErrorKey({ response: { status: 403, data: "Forbidden" } }), "insufficientPermissions");
  assert.equal(requestErrorKey({ response: { status: 413 } }), "uploadTooLarge");
  assert.equal(requestErrorKey({ errorCode: "REQUEST_REJECTED" }, "assistantUnavailable"), "assistantUnavailable");
  assert.equal(requestErrorKey({ errorCode: "BAD_REQUEST" }, "assistantUnavailable"), "assistantUnavailable");
});


test("organization management conflicts preserve distinct remedies without exposing diagnostics", () => {
  for (const [code, key] of Object.entries({
    ORGANIZATION_LAST_ADMINISTRATOR: "organizationLastAdministrator",
    ORGANIZATION_ADMINISTRATOR_EXISTS: "organizationAdministratorExists",
    ORGANIZATION_ADMINISTRATOR_INVALID: "organizationAdministratorInvalid",
    INVITEE_EMAIL_RESERVED: "inviteeEmailReserved",
    INVITEE_AFFILIATION_FIXED: "inviteeAffiliationFixed",
  })) {
    assert.equal(requestErrorKey({ response: { status: 409, data: { errorCode: code, message: "Private diagnostic" } } }, "organizationInviteFailed"), key);
  }
  assert.equal(requestErrorKey({ errorCode: "REQUEST_REJECTED" }, "organizationInviteFailed"), "organizationInviteFailed");
  assert.equal(requestErrorKey({ errorCode: "BAD_REQUEST" }, "organizationMemberSave"), "organizationMemberSave");
  assert.equal(requestErrorKey({ response: { data: "Bad gateway" } }, "organizationStartFailed"), "organizationStartFailed");
});
