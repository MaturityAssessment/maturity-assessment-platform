import test from "node:test";
import { createTranslator } from "next-intl";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import {
  answeredPercent,
  attentionGroups,
  countStages,
  initials,
  participantStage,
  sortByStage,
  stageLabel,
} from "../../../../src/app/curator/campaigns/campaignStages.ts";

const t = createTranslator({ locale: "en", messages: JSON.parse(readFileSync(new URL("../../../../messages/en.json", import.meta.url), "utf8")), namespace: "campaigns" });

const NOW = Date.parse("2026-12-01T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW - days * 86_400_000).toISOString();

function target(overrides: Record<string, unknown>) {
  return { id: 1, email: null, completed: false, createdAt: daysAgo(1), invitationStatus: "PENDING", ...overrides } as any;
}

test("derives the stage from invitation and assessment state", () => {
  assert.equal(participantStage(target({})), "waiting");
  assert.equal(participantStage(target({ invitationStatus: "EXPIRED" })), "waiting");
  assert.equal(participantStage(target({ invitationStatus: "ACCEPTED", assessmentId: 4, assessmentStatus: "DRAFT" })), "answering");
  assert.equal(participantStage(target({ invitationStatus: "ACCEPTED", assessmentId: 4 })), "answering");
  assert.equal(participantStage(target({ assessmentId: 4, assessmentStatus: "PENDING_REVIEW" })), "review");
  assert.equal(participantStage(target({ assessmentId: 4, assessmentStatus: "CHANGES_REQUESTED" })), "returned");
  assert.equal(participantStage(target({ assessmentId: 4, assessmentStatus: "COMPLETED" })), "completed");
  assert.equal(participantStage(target({ invitationStatus: "DECLINED" })), "closed");
  assert.equal(participantStage(target({ recipientRejected: true, assessmentId: 4, assessmentStatus: "DRAFT" })), "closed");
});

test("counts every stage, including empty ones", () => {
  const counts = countStages([target({}), target({ invitationStatus: "DECLINED" }), target({ assessmentStatus: "COMPLETED", assessmentId: 2 })]);
  assert.deepEqual(counts, { completed: 1, review: 0, returned: 0, answering: 0, waiting: 1, closed: 1 });
});

test("labels change with mode and deadline", () => {
  assert.equal(stageLabel("waiting", "SHARED_ORGANIZATION", false, t), "Not accepted yet");
  assert.equal(stageLabel("waiting", "INDIVIDUAL", true, t), "Never started");
  assert.equal(stageLabel("answering", "INDIVIDUAL", true, t), "Not submitted, now read-only");
});

test("flags slow acceptance and returned work before the deadline", () => {
  const slow = target({ id: 1, createdAt: daysAgo(8) });
  const recent = target({ id: 2, createdAt: daysAgo(2) });
  const returned = target({ id: 3, assessmentId: 9, assessmentStatus: "CHANGES_REQUESTED" });
  const drafting = target({ id: 4, assessmentId: 10, assessmentStatus: "DRAFT", lastActivityAt: daysAgo(1) });
  const idle = target({ id: 5, assessmentId: 11, assessmentStatus: "DRAFT", resolvedAt: daysAgo(9), lastActivityAt: null });
  const groups = attentionGroups([slow, recent, returned, drafting, idle], false, NOW);
  assert.deepEqual(groups.map(group => [group.reason, group.participants.map(p => p.id)]), [["slow-acceptance", [1]], ["idle", [5]], ["returned", [3]]]);
});

test("after the deadline, unsubmitted drafts are flagged instead of slow acceptance", () => {
  const slow = target({ id: 1, createdAt: daysAgo(30), invitationStatus: "EXPIRED" });
  const drafting = target({ id: 4, assessmentId: 10, assessmentStatus: "DRAFT" });
  assert.deepEqual(attentionGroups([slow, drafting], true, NOW).map(group => group.reason), ["frozen"]);
});

test("sorts by stage then name and builds initials", () => {
  const sorted = sortByStage([
    target({ organizationName: "Zeta" }),
    target({ organizationName: "Alpha", assessmentId: 1, assessmentStatus: "COMPLETED" }),
    target({ organizationName: "Beta" }),
  ]);
  assert.deepEqual(sorted.map(p => p.organizationName), ["Alpha", "Beta", "Zeta"]);
  assert.equal(initials("Lusa Têxteis, Lda"), "LT");
  assert.equal(initials("IST-MEIC"), "IM");
  assert.equal(initials("acme"), "AC");
});

test("reports answered share only when progress is known", () => {
  assert.equal(answeredPercent(target({ assessmentId: 1, assessmentStatus: "DRAFT", answeredQuestionCount: 5, totalQuestionCount: 20 })), 25);
  assert.equal(answeredPercent(target({ assessmentId: 1, assessmentStatus: "DRAFT" })), null);
  assert.equal(answeredPercent(target({ assessmentId: 1, assessmentStatus: "PENDING_REVIEW" })), 100);
  assert.equal(answeredPercent(target({})), null);
});
