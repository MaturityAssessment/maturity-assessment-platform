import api from "./axios";
export type DeletionAccount = { userId: number; name: string | null; email: string; approval: string };
export type DeletionCandidate = { userId: number; name: string | null; email: string; organizationName: string };
export type DeletionPreview = {
  previewId: string; expiresAt: string; impactDigest: string; target: DeletionAccount;
  closesOrganization: boolean; organization: { id: number; name: string };
  accountsToDelete: DeletionAccount[];
  retained: { assessments: number; evidence: number; campaignResults: number };
  campaignsRequiringReplacement: { campaignId: number; name: string; currentManagerId: number }[];
  blockers: { code: string; messageKey: string }[];
};
export type DeletionRequest = { previewId: string; impactDigest: string; confirmOrganizationClosure: boolean;
  replacements: { campaignId: number; managerUserId: number }[]; operationKey: string };
export type DeletionOutcome = { operationId: string; deletedAccountCount: number; organizationClosed: boolean };
export const previewDeletion = async (id: number) => (await api.post<DeletionPreview>(`/api/v1/admin/users/${id}/deletion-preview`)).data;
export const deletionCandidates = async (id: number, search: string) => (await api.get<DeletionCandidate[]>(`/api/v1/admin/users/${id}/deletion-candidates`, { params: { search } })).data;
export const executeDeletion = async (id: number, request: DeletionRequest) => (await api.post<DeletionOutcome>(`/api/v1/admin/users/${id}/delete`, request)).data;
