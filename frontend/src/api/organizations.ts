import apiClient from "./axios";
import axios from "axios";

export type OrganizationAccess = "REQUESTED" | "ACTIVE" | "DENIED" | "REVOKED";
export type OrganizationSummary = { id: number; name: string };
export type OrganizationSelection = { organizationId?: number; organizationName?: string };
export type OrganizationMember = {
  id: number; name: string; email: string; platformApproval: "PENDING" | "APPROVED" | "REJECTED";
  access: OrganizationAccess; administrator: boolean; informativeRole: string | null;
};
export type OrganizationInvitation = {
  id: number; organization: OrganizationSummary; email: string;
  status: "PENDING" | "ACCEPTED" | "DECLINED" | "REVOKED" | "EXPIRED" | "ACCOUNT_REJECTED";
  expiresAt: string; registrationUrl: string | null;
};
export function organizationError(error: unknown): string {
  return axios.isAxiosError<{ message?: string }>(error)
    ? error.response?.data?.message || "The request could not be completed. Please try again."
    : "The request could not be completed. Please try again.";
}
export async function acceptOrganizationInvitation(token: string) {
  return apiClient.post<OrganizationInvitation>(`/api/v1/organizations/invitations/${encodeURIComponent(token)}/accept`);
}
