import assert from "node:assert/strict";
import { test } from "node:test";
import { createTranslator, createFormatter } from "next-intl";
import type { Messages } from "next-intl";
import { readFileSync } from "node:fs";
import { groupByOrganization } from "../../../src/app/assessment/assessmentTeam.ts";
import { requestErrorKey } from "../../../src/i18n/requestError.ts";
import { validateEvidenceForSave, buildEvidencePayload } from "../../../src/app/assessment/assessmentEvidence.ts";
import { formatCalendarDate, formatAssessmentTimestamp } from "../../../src/app/assessment/assessmentDates.ts";
import { formatScore1ToN } from "../../../src/lib/maturityFormat.ts";
import { targetStatusLabel, targetReasonLabel, reportTargetStatusLabel, reportTargetReasonLabel } from "../../../src/lib/targetProfiles.ts";
import { buildAssessmentDashboardTourSteps, buildAssessmentModuleTourSteps, buildAssessmentQuestionTourSteps } from "../../../src/app/assessment/assessmentTour.ts";
import { describeAssessmentLog, formatLogValue } from "../../../src/app/assessment/assessmentLogs.ts";

const catalogs = Object.fromEntries(["en", "pt-PT"].map(locale => [locale, JSON.parse(readFileSync(new URL(`../../../messages/${locale}.json`, import.meta.url), "utf8")) as Messages]));
const translator = (locale: "en" | "pt-PT") => createTranslator({ locale, messages: catalogs[locale], namespace: "assessment" });
const errors = (locale: "en" | "pt-PT") => createTranslator({ locale, messages: catalogs[locale], namespace: "errors" });

test("shared conflicts retain distinct recovery remedies in both languages without diagnostic matching", () => {
  const codes = { PRACTICE_OCCUPIED: "sharedPracticeOccupied", PRACTICE_SESSION_LOST: "sharedSessionEnded", PRACTICE_REVISION_STALE: "sharedPracticeStale", ASSESSMENT_DETAILS_STALE: "sharedDetailsStale", ACTIVE_EDITORS_ACKNOWLEDGEMENT_REQUIRED: "sharedEditorsAcknowledgement" } as const;
  for (const [code, key] of Object.entries(codes)) {
    const actual = requestErrorKey({ response: { status: 409, data: { errorCode: code, message: "Private diagnostic" } } }, "sharedOperation");
    assert.equal(actual, key);
    assert.notEqual(errors("en")(actual), errors("pt-PT")(actual));
    assert.doesNotMatch(errors("pt-PT")(actual), /Private diagnostic/);
  }
});

test("evidence validation stores keys and file parameters; payloads retain authored values and File identity", () => {
  const file = new File(["Original file bytes"], "Authored.exe", { type: "application/x-msdownload" });
  const item = { id: "pending", practiceId: 21, type: "file" as const, file, fileName: file.name, description: "Authored description", url: "", collectedAt: "2020-08-15", referencedQuestionIds: [31] };
  const evidence = new Map([["practice_21_evidence", [item]]]);
  const issue = validateEvidenceForSave(evidence)!;
  assert.deepEqual(issue, { key: "evidenceFileType", values: { file: "Authored.exe" } });
  assert.match(errors("pt-PT")(issue.key, issue.values), /Tipo de ficheiro não permitido: Authored.exe/);
  const payload = buildEvidencePayload(evidence);
  assert.equal(payload.uploads[0].file, file);
  assert.equal(payload.metadata[0].description, item.description);
  assert.equal(payload.metadata[0].collectedAt, "2020-08-15");
  assert.deepEqual(payload.metadata[0].referencedQuestionIds, [31]);
});

test("UI scores and calendar dates localize while report labels retain explicit English behavior", () => {
  const en = createFormatter({ locale: "en", timeZone: "America/New_York" });
  const pt = createFormatter({ locale: "pt-PT", timeZone: "America/New_York" });
  assert.equal(formatScore1ToN(3.5, 5, en), "3.5 / 5");
  assert.equal(formatScore1ToN(3.5, 5, pt), "3,5 / 5");
  assert.equal(formatCalendarDate(en, "2020-08-15"), "Aug 15, 2020");
  assert.match(formatCalendarDate(pt, "2020-08-15"), /15.*2020/);
  assert.ok(formatAssessmentTimestamp(pt, "2020-08-15T12:30:00"));
  assert.equal(targetStatusLabel(translator("pt-PT"), "MET"), "Cumprido");
  assert.equal(targetReasonLabel(translator("pt-PT"), "SCORE_UNAVAILABLE"), "Pontuação indisponível");
  assert.equal(reportTargetStatusLabel("MET"), "Met");
  assert.equal(reportTargetReasonLabel("SCORE_UNAVAILABLE"), "Score unavailable");
});

test("assessment tour copy changes without changing IDs, targets, versions or campaign choices", () => {
  for (const isCampaign of [false, true]) {
    const build = (locale: "en" | "pt-PT") => [
      ...buildAssessmentDashboardTourSteps(translator(locale), { isCampaign }),
      ...buildAssessmentModuleTourSteps(translator(locale)),
      ...buildAssessmentQuestionTourSteps(translator(locale), { isCampaign }),
    ];
    const en = build("en"), pt = build("pt-PT");
    assert.deepEqual(en.map(({ id, target, placement }) => ({ id, target, placement })), pt.map(({ id, target, placement }) => ({ id, target, placement })));
    assert.ok(en.every((step, index) => step.title !== pt[index].title && step.description !== pt[index].description));
  }
});

test("activity wrappers and built-in booleans translate while historical authored text stays intact", () => {
  const log = { actorName: "Authored colleague", targetLabel: "Authored question", action: "ANSWER_CHANGED", targetType: "QUESTION" } as Parameters<typeof describeAssessmentLog>[1];
  assert.equal(describeAssessmentLog(translator("pt-PT"), log), "Authored colleague alterou a resposta a “Authored question”.");
  assert.equal(formatLogValue(translator("pt-PT"), log, { response: true, answerLabel: "Yes", justification: "Authored justification" }, { type: "boolean" } as any), "Sim\nJustificação: Authored justification");
});

test("team groups retain canonical identities when their fallback headings translate", () => {
  const people = [
    { id: 1, name: "Authored colleague", email: "one@example.test", organizationName: "" },
    { id: 2, name: "Authored member", email: "two@example.test", organizationName: "Invited individually" },
  ];
  const en = groupByOrganization(translator("en"), people);
  const pt = groupByOrganization(translator("pt-PT"), people);
  assert.equal(en.length, 2);
  assert.deepEqual(en.map(group => group.key), pt.map(group => group.key));
  assert.notEqual(en[0].organization, pt[0].organization);
  assert.equal(pt[1].organization, "Invited individually");
});
