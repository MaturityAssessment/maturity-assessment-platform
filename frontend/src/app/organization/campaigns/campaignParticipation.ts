import type { CampaignAssessmentStatus, TargetProfile } from "@/api/types";

export interface OrganizationCampaign {
  id: number;
  assignmentId: number;
  name: string;
  description?: string | null;
  kind: "ORGANIZATION" | "LEGACY_ARCHIVE";
  status: "OPEN" | "REVIEW" | "COMPLETED" | "ARCHIVED";
  maturityModelId: number;
  maturityModelName: string;
  maturityModelVersion: number;
  organizerName?: string | null;
  organizerOrganizationName?: string | null;
  createdAt: string;
  endsAt: string;
  finalizedAt?: string | null;
  targetProfile?: TargetProfile | null;
  included: boolean;
  invitationStatus: "PENDING" | "ACCEPTED" | "DECLINED" | "REVOKED";
  invitationRound: number;
  retainedWork: boolean;
  canDecide: boolean;
  assessmentId?: number | null;
  assessmentStatus?: CampaignAssessmentStatus | null;
  canOpenAssessment: boolean;
  canEditAssessment: boolean;
  reportPublishedAt?: string | null;
  answeredQuestionCount?: number | null;
  totalQuestionCount?: number | null;
}

/** Opens the campaign's side panel over the Campaigns list. */
export function campaignHref(id: number, assignmentId?: number | null) {
  return `/organization/campaigns?campaign=${id}${assignmentId ? `&assignmentId=${assignmentId}` : ""}`;
}

export function campaignFinished(campaign: OrganizationCampaign) {
  return campaign.status === "COMPLETED" || campaign.status === "ARCHIVED";
}

export function participationKey(campaign: OrganizationCampaign) {
  if (!campaign.included || campaign.invitationStatus === "REVOKED") return "removed";
  if (campaign.invitationStatus === "PENDING") return campaign.retainedWork ? "reacceptance" : "invited";
  if (campaign.invitationStatus === "DECLINED") return "declined";
  return "participating";
}

export function campaignAssessmentHref(campaign: OrganizationCampaign) {
  if (!campaign.canOpenAssessment || !campaign.assessmentId) return null;
  const query = new URLSearchParams({ draftId: String(campaign.assessmentId), campaignId: String(campaign.id), assignmentId: String(campaign.assignmentId) });
  if (campaign.assessmentStatus === "COMPLETED") query.set("tab", "results");
  return `/assessment?${query}`;
}

export function campaignAssessmentAction(campaign: OrganizationCampaign) {
  if (campaign.assessmentStatus === "COMPLETED") return "viewResults";
  if (campaign.canEditAssessment && campaign.assessmentStatus === "CHANGES_REQUESTED") return "addressFeedback";
  if (campaign.canEditAssessment && campaign.assessmentStatus === "DRAFT") return "continueAssessment";
  return "viewAssessment";
}

export type CampaignGroup = "invitation" | "ongoing" | "completed" | "inactive";

/** Where a participation appears: in the invitation strip, or in one of the list's groups. */
export function campaignGroup(campaign: OrganizationCampaign): CampaignGroup {
  const participation = participationKey(campaign);
  if (participation === "removed" || participation === "declined") return "inactive";
  if (participation === "invited" || participation === "reacceptance") return campaignFinished(campaign) ? "inactive" : "invitation";
  return campaignFinished(campaign) ? "completed" : "ongoing";
}

/**
 * Groups participations. Invitations and campaigns still open for submissions come nearest deadline first;
 * ongoing work after the deadline follows, editable work (corrections) first; past groups show the latest first.
 */
export function groupCampaigns(campaigns: OrganizationCampaign[], now = Date.now()): Record<CampaignGroup, OrganizationCampaign[]> {
  const groups: Record<CampaignGroup, OrganizationCampaign[]> = { invitation: [], ongoing: [], completed: [], inactive: [] };
  for (const campaign of campaigns) groups[campaignGroup(campaign)].push(campaign);
  const byDeadline = (a: OrganizationCampaign, b: OrganizationCampaign) => Date.parse(a.endsAt) - Date.parse(b.endsAt);
  const rank = (campaign: OrganizationCampaign) => Date.parse(campaign.endsAt) > now ? 0 : campaign.canEditAssessment ? 1 : 2;
  groups.invitation.sort(byDeadline);
  groups.ongoing.sort((a, b) => rank(a) - rank(b) || (rank(a) ? byDeadline(b, a) : byDeadline(a, b)));
  groups.completed.sort((a, b) => byDeadline(b, a));
  groups.inactive.sort((a, b) => byDeadline(b, a));
  return groups;
}

/** Message key for the participation's state: the assessment status while taking part, otherwise the participation. */
export function campaignStatusKey(campaign: OrganizationCampaign) {
  return campaignGroup(campaign) !== "inactive" && campaign.assessmentStatus ? `assessmentStatus.${campaign.assessmentStatus}` as const : participationKey(campaign);
}

export function campaignMatches(campaign: OrganizationCampaign, query: string) {
  const normalized = query.trim().toLocaleLowerCase();
  return !normalized || [campaign.name, campaign.maturityModelName, campaign.organizerName, campaign.organizerOrganizationName]
    .some(value => value?.toLocaleLowerCase().includes(normalized));
}
