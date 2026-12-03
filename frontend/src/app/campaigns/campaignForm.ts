import type { CampaignMode, CreateCampaignRequest } from "@/api/types";
import type { RequestIssue } from "@/i18n/requestError";

export interface ParsedParticipantEmails {
  emails: string[];
  invalidEmails: string[];
  duplicateEmails: string[];
}

const SIMPLE_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseParticipantEmails(value: string): ParsedParticipantEmails {
  const entries = value
    .split(/[\n,;]+/)
    .map((entry) => entry.trim().toLocaleLowerCase())
    .filter(Boolean);
  const emails: string[] = [];
  const invalidEmails: string[] = [];
  const duplicateEmails: string[] = [];
  const seen = new Set<string>();

  entries.forEach((email) => {
    if (!SIMPLE_EMAIL_PATTERN.test(email)) {
      invalidEmails.push(email);
      return;
    }
    if (seen.has(email)) {
      duplicateEmails.push(email);
      return;
    }
    seen.add(email);
    emails.push(email);
  });

  return { emails, invalidEmails, duplicateEmails };
}

export function toCampaignEndIso(localDateTime: string): string | null {
  if (!localDateTime) return null;
  const date = new Date(localDateTime);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function toLocalDateTimeInput(date: Date): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function isCampaignExpired(endsAt: string, now = Date.now()): boolean {
  const value = Date.parse(endsAt);
  return Number.isFinite(value) && value <= now;
}

export const MAX_CAMPAIGN_TARGETS = 1_000;

export interface CampaignDraft {
  name: string;
  maturityModelId: string;
  endsAt: string;
  mode: CampaignMode;
  emails: string;
  organizationIds: number[];
  profile?: CreateCampaignRequest["profile"];
}

export type CampaignDraftField = "name" | "model" | "targets" | "deadline";

/** Validates a new-campaign form and builds the mode-specific request, or names the first field to fix. */
export function buildCreateCampaignRequest(draft: CampaignDraft, now = Date.now()):
  { request: CreateCampaignRequest } | { error: RequestIssue; field: CampaignDraftField } {
  const name = draft.name.trim();
  if (!name) return { error: { key: "campaignNameRequired" }, field: "name" };
  const maturityModelId = Number(draft.maturityModelId);
  if (!Number.isInteger(maturityModelId) || maturityModelId <= 0) return { error: { key: "campaignModelRequired" }, field: "model" };
  const individual = draft.mode === "INDIVIDUAL";
  const parsed = parseParticipantEmails(individual ? draft.emails : "");
  if (individual) {
    if (parsed.invalidEmails.length) return { error: { key: "campaignEmailInvalid", values: { email: parsed.invalidEmails[0] } }, field: "targets" };
    if (parsed.duplicateEmails.length) return { error: { key: "campaignEmailDuplicate", values: { email: parsed.duplicateEmails[0] } }, field: "targets" };
    if (parsed.emails.length === 0) return { error: { key: "campaignEmailsRequired" }, field: "targets" };
  } else if (draft.organizationIds.length === 0) {
    return { error: { key: "campaignOrganizationsRequired" }, field: "targets" };
  }
  if (parsed.emails.length > MAX_CAMPAIGN_TARGETS || draft.organizationIds.length > MAX_CAMPAIGN_TARGETS) {
    return { error: { key: "campaignTargetLimit", values: { limit: MAX_CAMPAIGN_TARGETS } }, field: "targets" };
  }
  const endsAt = toCampaignEndIso(draft.endsAt);
  if (!endsAt || Date.parse(endsAt) <= now) return { error: { key: "campaignFutureDeadline" }, field: "deadline" };
  return {
    request: {
      name, endsAt, maturityModelId, mode: draft.mode, profile: draft.profile ?? null,
      participantEmails: individual ? parsed.emails : [],
      organizationIds: individual ? [] : [...new Set(draft.organizationIds)],
    },
  };
}
