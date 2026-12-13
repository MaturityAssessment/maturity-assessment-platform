import type { AssessmentResponse, QuestionResponseRequest } from "@/api/types";

export type CollaborationPerson = { id: number; name: string; email: string; organizationName: string };
export type CollaborationInvitation = { id: number; assessmentId: number; assessmentName?: string; email?: string; organizationId?: number; organizationName?: string; status: string; expiresAt: string };
export type PracticeLease = { practiceId: number; token: string; revision: number; expiresAt: string };
export type SubmissionReview = { assessment: AssessmentResponse; activeEditors: CollaborationState["practices"]; reviewToken: string };
export type ModuleContributor = { userId: number; name: string; organizationName: string; accountDeleted: boolean; firstContributedAt: string; lastContributedAt: string };
export type CollaborationState = {
  moduleAssignmentsEnabled: boolean;
  collaborationRevision: number;
  contributors: { moduleId: number; people: ModuleContributor[]; historicalAttributionIncomplete: boolean }[];
  assignments: { moduleId: number; people: CollaborationPerson[] }[];
  eligiblePeople: CollaborationPerson[];
  invitations: CollaborationInvitation[];
  practices: { practiceId: number; editorId: number; editorName: string; expiresAt: string; revision: number }[];
};
export function assessmentHref(assessment: Pick<AssessmentResponse, "id" | "campaignId" | "shared">) {
  const query = new URLSearchParams({ draftId: String(assessment.id) });
  if (assessment.campaignId) query.set("campaignId", String(assessment.campaignId));
  return `/assessment?${query}`;
}
export function practiceResponses(responses: Record<string, QuestionResponseRequest>, questionIds: ReadonlySet<number>) {
  return Object.fromEntries(Object.entries(responses).filter(([, value]) => questionIds.has(value.questionId)));
}

export function canEditModule(assessment: Pick<AssessmentResponse, "permissions">, moduleId: number | undefined): boolean {
  const permissions = assessment.permissions;
  return !!permissions?.canEditResponses && (permissions.canEditAllModules === true
    || moduleId != null && permissions.assignedModuleIds.includes(moduleId));
}
