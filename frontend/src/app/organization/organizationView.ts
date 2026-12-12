import type { OrganizationAccess, OrganizationInvitation, OrganizationMember } from "@/api/organizations";
import type { AssessmentResponse } from "@/api/types";
import type { Messages, useFormatter } from "next-intl";

export type OrganizationMessage = { key: keyof Messages["organization"]; values?: Record<string, string | number> };

export type OrganizationTab = "overview" | "history" | "campaigns" | "people" | "details";
export type Tone = "amber" | "green" | "slate" | "blue" | "red";
export type PeopleFilter = "all" | "waiting" | "invited" | "administrators" | "no-access";

export const ORGANIZATION_TABS: { id: OrganizationTab; href: string; adminOnly: boolean }[] = [
  { id: "overview", href: "/organization", adminOnly: false },
  { id: "history", href: "/organization/history", adminOnly: false },
  { id: "campaigns", href: "/organization/campaigns", adminOnly: false },
  { id: "people", href: "/organization/people", adminOnly: true },
  { id: "details", href: "/organization/details", adminOnly: true },
];

export function visibleTabs(administrator: boolean) {
  return ORGANIZATION_TABS.filter(tab => administrator || !tab.adminOnly);
}

/** A person row: an account in the organization or an invitation that has not become one yet. */
export type PersonRow =
  | { kind: "member"; key: string; member: OrganizationMember; status: StatusLabel }
  | { kind: "invitation"; key: string; invitation: OrganizationInvitation; status: StatusLabel };
export type StatusLabel = { messageKey: keyof Messages["organization"]; tone: Tone; expiresAt?: string };

export function memberStatus(member: Pick<OrganizationMember, "access" | "platformApproval">): StatusLabel {
  const labels: Record<OrganizationAccess, StatusLabel> = {
    REQUESTED: { messageKey: "statusRequested", tone: "amber" },
    ACTIVE: { messageKey: "statusActive", tone: "green" },
    DENIED: { messageKey: "statusDenied", tone: "slate" },
    REVOKED: { messageKey: "statusRevoked", tone: "red" },
  };
  if (member.platformApproval === "REJECTED") return { messageKey: "statusRejected", tone: "red" };
  if (member.access === "ACTIVE" && member.platformApproval !== "APPROVED") return { messageKey: "statusPlatformPending", tone: "slate" };
  return labels[member.access];
}

export function formatShortDate(value: string, format: Pick<ReturnType<typeof useFormatter>, "dateTime">, now = Date.now()) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return format.dateTime(date, {
    month: "short", day: "numeric",
    year: date.getFullYear() === new Date(now).getFullYear() ? undefined : "numeric",
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
}

export function invitationStatus(invitation: Pick<OrganizationInvitation, "status" | "expiresAt">, now = Date.now()): StatusLabel {
  if (invitation.status === "PENDING" && new Date(invitation.expiresAt).getTime() <= now) return { messageKey: "statusInvitationExpired", tone: "slate" };
  switch (invitation.status) {
    case "PENDING": return { messageKey: "statusInvited", expiresAt: invitation.expiresAt, tone: "blue" };
    case "DECLINED": return { messageKey: "statusInvitationDeclined", tone: "slate" };
    case "REVOKED": return { messageKey: "statusInvitationRevoked", tone: "slate" };
    case "EXPIRED": return { messageKey: "statusInvitationExpired", tone: "slate" };
    case "ACCOUNT_REJECTED": return { messageKey: "statusRejected", tone: "red" };
    default: return { messageKey: "statusJoined", tone: "green" };
  }
}

export function isOpenInvitation(invitation: { status: string; expiresAt: string }, now = Date.now()) {
  return invitation.status === "PENDING" && new Date(invitation.expiresAt).getTime() > now;
}

const memberOrder: Record<OrganizationAccess, number> = { REQUESTED: 0, ACTIVE: 1, DENIED: 2, REVOKED: 2 };

/**
 * Members first (requests on top), then invitations still waiting for someone who has no account
 * here yet. Accepted invitations are already represented by the member, so they are left out.
 */
export function buildPeopleRows(members: OrganizationMember[], invitations: OrganizationInvitation[], now = Date.now()): PersonRow[] {
  const memberEmails = new Set(members.map(member => member.email.toLowerCase()));
  const memberRows: PersonRow[] = [...members]
    .sort((a, b) => memberOrder[a.access] - memberOrder[b.access] || displayName(a).localeCompare(displayName(b)))
    .map(member => ({ kind: "member", key: `m-${member.id}`, member, status: memberStatus(member) }));
  const latestByEmail = new Map<string, OrganizationInvitation>();
  for (const invitation of invitations) {
    const email = invitation.email.toLowerCase();
    if (invitation.status === "ACCEPTED" || memberEmails.has(email)) continue;
    const current = latestByEmail.get(email);
    if (!current || new Date(invitation.expiresAt) > new Date(current.expiresAt)) latestByEmail.set(email, invitation);
  }
  const invitationRows: PersonRow[] = [...latestByEmail.values()]
    .sort((a, b) => Number(isOpenInvitation(b, now)) - Number(isOpenInvitation(a, now)) || a.email.localeCompare(b.email))
    .map(invitation => ({ kind: "invitation", key: `i-${invitation.id}`, invitation, status: invitationStatus(invitation, now) }));
  const withoutAccess = (row: PersonRow) => row.kind === "member" && (row.member.access === "DENIED" || row.member.access === "REVOKED");
  return [...memberRows.filter(row => !withoutAccess(row)), ...invitationRows, ...memberRows.filter(withoutAccess)];
}

export function matchesFilter(row: PersonRow, filter: PeopleFilter, now = Date.now()) {
  if (filter === "all") return true;
  if (row.kind === "invitation") return filter === "invited" && isOpenInvitation(row.invitation, now);
  const { member } = row;
  if (filter === "waiting") return member.access === "REQUESTED";
  if (filter === "administrators") return member.administrator && member.access === "ACTIVE";
  if (filter === "no-access") return member.access === "DENIED" || member.access === "REVOKED";
  return false;
}

export function matchesSearch(row: PersonRow, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const text = row.kind === "member"
    ? `${row.member.name} ${row.member.email} ${row.member.informativeRole ?? ""}`
    : row.invitation.email;
  return text.toLowerCase().includes(needle);
}

export function peopleCounts(rows: PersonRow[], now = Date.now()) {
  const count = (filter: PeopleFilter) => rows.filter(row => matchesFilter(row, filter, now)).length;
  return { all: rows.length, waiting: count("waiting"), invited: count("invited"), administrators: count("administrators"), "no-access": count("no-access") } satisfies Record<PeopleFilter, number>;
}

export function withAccess(members: OrganizationMember[]) {
  return members.filter(member => member.access === "ACTIVE" && member.platformApproval === "APPROVED");
}

export function displayName(person: { name?: string | null; email: string }) {
  return person.name?.trim() || person.email;
}

export function initials(person: { name?: string | null; email: string }) {
  const words = displayName(person).replace(/@.*/, "").split(/[\s._-]+/).map(word => word.replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean);
  return ((words[0]?.[0] ?? "?") + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
}

/** Invitations a decision is useful for: still open and expiring within the given number of days. */
export function expiringInvitations(invitations: OrganizationInvitation[], days = 3, now = Date.now()) {
  const limit = now + days * 24 * 60 * 60 * 1000;
  return invitations.filter(invitation => isOpenInvitation(invitation, now) && new Date(invitation.expiresAt).getTime() <= limit);
}

function belongsTo(assessment: AssessmentResponse, organizationId: number | undefined) {
  return organizationId != null && assessment.assessedOrganizationId === organizationId;
}

function isCompleted(assessment: AssessmentResponse) {
  return assessment.status === "COMPLETED" || (assessment.status == null && assessment.isCompleted);
}

function time(assessment: AssessmentResponse) {
  return new Date(assessment.updatedAt || assessment.createdAt).getTime() || 0;
}

/** Every assessment of this organization, including previous results and individual work. */
export function organizationAssessmentHistory(assessments: AssessmentResponse[], organizationId: number | undefined) {
  return assessments.filter(assessment => belongsTo(assessment, organizationId)).sort((a, b) => time(b) - time(a));
}

/** Shared work of this organization that is not finished yet, most recently changed first. */
export function teamAssessmentsInProgress(assessments: AssessmentResponse[], organizationId: number | undefined) {
  return assessments
    .filter(assessment => belongsTo(assessment, organizationId) && !isCompleted(assessment))
    .sort((a, b) => time(b) - time(a));
}

/** The most recent completed assessment of this organization for each maturity model. */
export function latestResultsByModel(assessments: AssessmentResponse[], organizationId: number | undefined, modelKey: (assessment: AssessmentResponse) => string) {
  const latest = new Map<string, AssessmentResponse>();
  for (const assessment of assessments) {
    if (!belongsTo(assessment, organizationId) || !isCompleted(assessment)) continue;
    const key = modelKey(assessment);
    const current = latest.get(key);
    if (!current || time(assessment) > time(current)) latest.set(key, assessment);
  }
  return [...latest.values()].sort((a, b) => time(b) - time(a));
}
