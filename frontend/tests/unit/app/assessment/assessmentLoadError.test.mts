import assert from "node:assert/strict";
import test from "node:test";
import { assessmentLoadIssue } from "../../../../src/app/assessment/assessmentLoadError.ts";

const failure = (status: number, code?: string) => ({ response: { status, data: { errorCode: code } } });

test("access and unavailable assessments are identified even when the backend uses broad rejection codes", () => {
  for (const code of [undefined, "REQUEST_REJECTED", "BAD_REQUEST", "UNKNOWN"]) {
    assert.deepEqual(assessmentLoadIssue(failure(403, code)), { key: "assessmentAccountUnavailable", retryable: false, switchAccount: true });
    assert.deepEqual(assessmentLoadIssue(failure(404, code)), { key: "assessmentNotAvailable", retryable: false, switchAccount: true });
    assert.deepEqual(assessmentLoadIssue(failure(401, code)), { key: "unauthorized", retryable: false, switchAccount: true });
  }
  assert.equal(assessmentLoadIssue(failure(401, "INSUFFICIENT_PERMISSIONS")).key, "assessmentAccountUnavailable");
});

test("campaign and account business codes retain their distinct explanations", () => {
  for (const [code, key] of Object.entries({ CAMPAIGN_PARTICIPATION_INACTIVE: "campaignParticipationInactive",
    ORGANIZATION_ACCESS_REQUIRED: "organizationAccessRequired", CAMPAIGN_REQUEST_CLOSED: "campaignRequestClosed" })) {
    assert.deepEqual(assessmentLoadIssue(failure(403, code)), { key, retryable: false, switchAccount: false });
  }
});

test("transient failures can retry without being described as invalid invitations", () => {
  for (const error of [null, new Error("offline"), failure(408), failure(429), failure(500, "REQUEST_REJECTED"), failure(503, "INTERNAL_SERVER_ERROR")]) {
    assert.deepEqual(assessmentLoadIssue(error), { key: "assessmentLoad", retryable: true, switchAccount: false });
  }
  assert.equal(assessmentLoadIssue(failure(400, "REQUEST_REJECTED")).retryable, false);
});
