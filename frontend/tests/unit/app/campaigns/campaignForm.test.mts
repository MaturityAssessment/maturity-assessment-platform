import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCreateCampaignRequest,
  isCampaignExpired,
  parseParticipantEmails,
  toCampaignEndIso,
} from "../../../../src/app/campaigns/campaignForm.ts";

test("parses, normalizes, and deduplicates participant emails", () => {
  const parsed = parseParticipantEmails(
    " Alice@Example.com\nbob@example.com, alice@example.com;invalid"
  );

  assert.deepEqual(parsed.emails, [
    "alice@example.com",
    "bob@example.com",
  ]);
  assert.deepEqual(parsed.duplicateEmails, ["alice@example.com"]);
  assert.deepEqual(parsed.invalidEmails, ["invalid"]);
});

test("converts a local campaign deadline into an ISO instant", () => {
  const value = toCampaignEndIso("2026-08-01T12:30");
  assert.ok(value);
  assert.equal(Number.isNaN(Date.parse(value)), false);
  assert.equal(toCampaignEndIso(""), null);
  assert.equal(toCampaignEndIso("not-a-date"), null);
});

test("detects campaign expiration against an injected clock", () => {
  const now = Date.parse("2026-08-01T12:00:00Z");
  assert.equal(isCampaignExpired("2026-08-01T11:59:59Z", now), true);
  assert.equal(isCampaignExpired("2026-08-01T12:00:01Z", now), false);
});

const NOW = Date.parse("2026-12-01T12:00:00Z");
const draft = { name: " Security campaign ", maturityModelId: "9", endsAt: "2026-12-20T18:00", mode: "SHARED_ORGANIZATION" as const, emails: "", organizationIds: [20, 20] };

test("builds a shared-organization request with organizations only", () => {
  const result = buildCreateCampaignRequest({ ...draft, emails: "ignored@example.com" }, NOW);
  assert.ok("request" in result);
  assert.equal(result.request.name, "Security campaign");
  assert.equal(result.request.maturityModelId, 9);
  assert.equal(result.request.mode, "SHARED_ORGANIZATION");
  assert.deepEqual(result.request.organizationIds, [20]);
  assert.deepEqual(result.request.participantEmails, []);
});

test("builds an individual request with normalized emails only", () => {
  const result = buildCreateCampaignRequest({ ...draft, mode: "INDIVIDUAL", emails: "A@Example.com\nb@example.com" }, NOW);
  assert.ok("request" in result);
  assert.deepEqual(result.request.participantEmails, ["a@example.com", "b@example.com"]);
  assert.deepEqual(result.request.organizationIds, []);
});

test("names the first field to fix", () => {
  const field = (change: Record<string, unknown>) => {
    const result = buildCreateCampaignRequest({ ...draft, ...change } as any, NOW);
    return "field" in result ? result.field : null;
  };
  assert.equal(field({ name: "  " }), "name");
  assert.equal(field({ maturityModelId: "" }), "model");
  assert.equal(field({ organizationIds: [] }), "targets");
  assert.equal(field({ mode: "INDIVIDUAL", emails: "not-an-email" }), "targets");
  assert.equal(field({ mode: "INDIVIDUAL", emails: "a@example.com, a@example.com" }), "targets");
  assert.equal(field({ endsAt: "2026-11-30T10:00" }), "deadline");
});
