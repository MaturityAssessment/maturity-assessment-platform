import type { CampaignMode, CampaignParticipant } from "@/api/types";
import type { useTranslations } from "next-intl";

export type CampaignTranslator = ReturnType<typeof useTranslations<"campaigns">>;

/** Where one requested assessment is, in the order a campaign creator reads them. */
export type CampaignStage = "completed" | "review" | "returned" | "answering" | "waiting" | "closed";

export const CAMPAIGN_STAGES: CampaignStage[] = ["completed", "review", "returned", "answering", "waiting", "closed"];

const DAY = 86_400_000;
/** Requests older than this without acceptance are flagged. */
export const SLOW_ACCEPTANCE_DAYS = 7;

const CLOSED_STATUSES = new Set(["DECLINED", "REVOKED", "ACCOUNT_REJECTED"]);

export function participantStage(participant: CampaignParticipant): CampaignStage {
  if (participant.included === false || participant.recipientRejected || CLOSED_STATUSES.has(participant.invitationStatus ?? "")) return "closed";
  if ((participant.invitationRound ?? 1) > 1 && (participant.invitationStatus !== "ACCEPTED" || participant.acceptedRound !== participant.invitationRound)) return "waiting";
  switch (participant.assessmentStatus) {
    case "COMPLETED": return "completed";
    case "PENDING_REVIEW": return "review";
    case "CHANGES_REQUESTED": return "returned";
    case "DRAFT": return "answering";
  }
  return participant.assessmentId ? "answering" : "waiting";
}

export function stageLabel(stage: CampaignStage, mode: CampaignMode, ended: boolean, t: CampaignTranslator): string {
  const shared = mode === "SHARED_ORGANIZATION";
  switch (stage) {
    case "completed": return t("stageCompleted");
    case "review": return t("stageReview");
    case "returned": return t("stageReturned");
    case "answering": return t(ended ? "stageFrozen" : "stageAnswering");
    case "waiting": return t(shared ? (ended ? "stageNeverAccepted" : "stageWaitingShared") : (ended ? "stageNeverStarted" : "stageWaitingIndividual"));
    case "closed": return t(shared ? "stageClosedShared" : "stageClosedIndividual");
  }
}

export function countStages(participants: CampaignParticipant[]): Record<CampaignStage, number> {
  const counts = Object.fromEntries(CAMPAIGN_STAGES.map(stage => [stage, 0])) as Record<CampaignStage, number>;
  participants.filter(p => p.included !== false).forEach(participant => { counts[participantStage(participant)] += 1; });
  return counts;
}

/** Participants sorted by stage, then by name, so equal stages sit together in charts and lists. */
export function sortByStage(participants: CampaignParticipant[]): CampaignParticipant[] {
  // Keep the original sort keys independent of display language, including missing/rejected identities.
  const sortName = (participant: CampaignParticipant) => participant.recipientRejected ? "Rejected account"
    : participant.displayName || participant.organizationName || participant.email || "Unnamed target";
  return [...participants].sort((left, right) =>
    CAMPAIGN_STAGES.indexOf(participantStage(left)) - CAMPAIGN_STAGES.indexOf(participantStage(right))
    || sortName(left).localeCompare(sortName(right)));
}

export function targetName(participant: CampaignParticipant, t: CampaignTranslator): string {
  if (participant.recipientRejected) return t("rejectedAccount");
  return participant.displayName || participant.organizationName || participant.email || t("unnamedTarget");
}

export function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toLocaleUpperCase();
}

export function daysSince(value: string | null | undefined, now = Date.now()): number | null {
  const time = value ? Date.parse(value) : Number.NaN;
  return Number.isFinite(time) ? Math.max(0, Math.floor((now - time) / DAY)) : null;
}

export type AttentionReason = "slow-acceptance" | "idle" | "returned" | "frozen";
export interface AttentionGroup { reason: AttentionReason; participants: CampaignParticipant[] }

/** Requests the creator may want to follow up, grouped by reason; empty groups are left out. */
export function attentionGroups(participants: CampaignParticipant[], ended: boolean, now = Date.now()): AttentionGroup[] {
  participants = participants.filter(p => p.included !== false);
  const groups: AttentionGroup[] = [
    { reason: "slow-acceptance", participants: ended ? [] : participants.filter(participant =>
      participantStage(participant) === "waiting" && participant.invitationStatus === "PENDING"
      && (daysSince(participant.createdAt, now) ?? 0) >= SLOW_ACCEPTANCE_DAYS) },
    { reason: "idle", participants: ended ? [] : participants.filter(participant =>
      participantStage(participant) === "answering"
      && (daysSince(participant.lastActivityAt ?? participant.resolvedAt ?? participant.createdAt, now) ?? 0) >= SLOW_ACCEPTANCE_DAYS) },
    { reason: "returned", participants: participants.filter(participant => participantStage(participant) === "returned") },
    { reason: "frozen", participants: ended ? participants.filter(participant => participantStage(participant) === "answering") : [] },
  ];
  return groups.filter(group => group.participants.length > 0);
}

export function needsAttention(participant: CampaignParticipant, ended: boolean, now = Date.now()): boolean {
  return attentionGroups([participant], ended, now).length > 0;
}

/** A fresh invitation link can be issued only for an open, unanswered request before the deadline. */
export function canCopyInvitation(participant: CampaignParticipant, ended: boolean): boolean {
  return !ended && !participant.recipientRejected && participant.invitationStatus === "PENDING" && participantStage(participant) === "waiting";
}

/** Share of questions answered, or null when the campaign response does not include progress. */
export function answeredPercent(participant: CampaignParticipant): number | null {
  const stage = participantStage(participant);
  if (stage === "completed" || stage === "review" || stage === "returned") return 100;
  if (stage !== "answering" || !participant.totalQuestionCount || participant.answeredQuestionCount == null) return null;
  return Math.min(100, Math.round((participant.answeredQuestionCount / participant.totalQuestionCount) * 100));
}
