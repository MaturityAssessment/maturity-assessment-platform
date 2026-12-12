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

export function campaignHref(id: number, assignmentId?: number | null) {
  return `/organization/campaigns/${id}${assignmentId ? `?assignmentId=${assignmentId}` : ""}`;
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
