import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createTranslator } from "next-intl";
import { buildCreateCampaignRequest } from "../../../src/app/campaigns/campaignForm.ts";
import { stageLabel, targetName } from "../../../src/app/campaigns/campaignStages.ts";
import { deadlinePhrase, formatDay, formatDateTime } from "../../../src/app/campaigns/[id]/campaignFormat.ts";
import { requestErrorKey } from "../../../src/i18n/requestError.ts";

const messages = (locale: string) => JSON.parse(readFileSync(new URL(`../../../messages/${locale}.json`, import.meta.url), "utf8"));
const now = Date.parse("2026-12-03T12:00:00Z");
const draft = { name: "Authored campaign", maturityModelId: "9", mode: "INDIVIDUAL" as const, emails: "bad-address", organizationIds: [], endsAt: "2026-12-20T18:00" };

test("durable campaign validation keeps the corrective identifier and request values across languages", () => {
  const result = buildCreateCampaignRequest(draft, now);
  assert.ok("error" in result);
  assert.deepEqual(result, { error: { key: "campaignEmailInvalid", values: { email: "bad-address" } }, field: "targets" });
  for (const locale of ["en", "pt-PT"] as const) {
    const t = createTranslator({ locale, messages: messages(locale), namespace: "errors" });
    assert.match(t(result.error.key, result.error.values), /bad-address/);
    const valid = buildCreateCampaignRequest({ ...draft, emails: "A@Example.com" }, now);
    assert.ok("request" in valid);
    assert.equal(valid.request.maturityModelId, 9);
    assert.equal(valid.request.mode, "INDIVIDUAL");
    assert.deepEqual(valid.request.participantEmails, ["a@example.com"]);
    assert.deepEqual(valid.request.organizationIds, []);
    assert.equal(valid.request.endsAt, new Date(draft.endsAt).toISOString());
  }
  const limit = buildCreateCampaignRequest({ ...draft, mode: "SHARED_ORGANIZATION", organizationIds: Array.from({ length: 1001 }, (_, i) => i + 1) }, now);
  assert.ok("error" in limit);
  assert.deepEqual(limit.error, { key: "campaignTargetLimit", values: { limit: 1000 } });
});

test("campaign dates retain browser-local instant meaning and deadline day classification", () => {
  const before = process.env.TZ;
  process.env.TZ = "America/New_York";
  try {
    for (const locale of ["en", "pt-PT"] as const) {
      const t = createTranslator({ locale, messages: messages(locale), namespace: "campaigns" });
      const instant = "2026-12-04T00:30:00Z";
      assert.equal(deadlinePhrase(instant, now, t, locale), t("endsToday"));
      assert.equal(deadlinePhrase("2026-12-04T14:00:00Z", now + 10_000_000, t, locale), t("endsTomorrow"));
      assert.equal(deadlinePhrase("invalid", now, t, locale), t("noDeadline"));
      assert.equal(formatDay(instant, locale), new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" }).format(new Date(instant)));
      assert.equal(formatDateTime("2026-12-03T00:30:00", locale), new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date("2026-12-03T00:30:00")));
      assert.equal(deadlinePhrase(instant, now + 86_400_000, t, locale), t("deadlineEnded", { date: formatDay(instant, locale) }));
      assert.equal(stageLabel("waiting", "SHARED_ORGANIZATION", true, t), t("stageNeverAccepted"));
      assert.equal(stageLabel("waiting", "INDIVIDUAL", true, t), t("stageNeverStarted"));
      assert.equal(targetName({ recipientRejected: true, email: "hidden@example.test" } as any, t), t("rejectedAccount"));
      assert.equal(targetName({ organizationName: "Authored organization" } as any, t), "Authored organization");
    }
  } finally { if (before == null) delete process.env.TZ; else process.env.TZ = before; }
});

test("campaign management codes select corrective remedies and discard diagnostic wording", () => {
  for (const [code, key] of Object.entries({ CAMPAIGN_HAS_ASSESSMENTS: "campaignHasAssessments", CAMPAIGN_MODEL_INACTIVE: "campaignModelRequired", CAMPAIGN_PROFILE_STALE: "campaignProfileStale", CAMPAIGN_PROFILE_LOCKED: "campaignProfileLocked", INVALID_CAMPAIGN_PROFILE: "campaignProfileInvalid", INVALID_CAMPAIGN_END: "campaignLaterDeadline", DUPLICATE_ASSIGNMENT: "campaignDuplicateAssignment", TOO_MANY_TARGETS: "campaignTooManyTargets" })) {
    assert.equal(requestErrorKey({ response: { data: { errorCode: code, message: "Private diagnostic" } } }, "campaignCreate"), key);
  }
  for (const fallback of ["campaignCreate", "campaignDelete", "campaignExtend", "campaignProfileSave", "campaignPreview", "campaignSend"] as const) {
    assert.equal(requestErrorKey({ errorCode: "REQUEST_REJECTED" }, fallback), fallback);
    assert.equal(requestErrorKey(new Error("Private diagnostic"), fallback), fallback);
  }
});
