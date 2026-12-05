import { requestErrorKey, type RequestErrorKey } from "./requestError.ts";

const fallbacks = {
  loadUsers: "adminUsersLoad",
  loadAssessments: "adminAssessmentsLoad",
  create: "adminCreateFailed",
  reset: "adminResetFailed",
  update: "adminUpdateFailed",
  delete: "adminDeleteFailed",
  approve: "adminApproveFailed",
  reject: "adminRejectFailed",
  deleteAssessment: "adminAssessmentDeleteFailed",
} as const satisfies Record<string, RequestErrorKey>;

/** Preserve operation-specific remedies and rollback guidance without displaying diagnostics. */
export function adminErrorKey(error: unknown, operation: keyof typeof fallbacks): RequestErrorKey {
  const failure = error as { errorCode?: unknown; response?: { status?: number; data?: { errorCode?: unknown } } } | null;
  const code = failure?.errorCode ?? failure?.response?.data?.errorCode;
  if (code === "EMAIL_ALREADY_EXISTS") return "adminEmailExists";
  if (code === "USER_NOT_FOUND") return "adminUserNotFound";
  if (code === "PASSWORD_RESET_REQUIRED") return "adminPasswordResetRequired";
  if (code === "REJECTED_ACCOUNT_RETAINED") return "adminRejectedRetained";
  if (code === "USER_HAS_CAMPAIGN_MEMBERSHIPS") return "adminCampaignMemberships";
  if (code === "TEMPORARY_PASSWORD_EMAIL_UNAVAILABLE" || code === "TEMPORARY_PASSWORD_EMAIL_FAILED") {
    const unavailable = code === "TEMPORARY_PASSWORD_EMAIL_UNAVAILABLE";
    if (operation === "create") return unavailable ? "adminCreateEmailUnavailable" : "adminCreateEmailFailed";
    if (operation === "reset") return unavailable ? "adminResetEmailUnavailable" : "adminResetEmailFailed";
    if (operation === "approve") return unavailable ? "adminApproveEmailUnavailable" : "adminApproveEmailFailed";
  }
  // Empty legacy controller bodies and broad rejections need the action's remedy.
  if (!code || code === "BAD_REQUEST" || code === "REQUEST_REJECTED") {
    if (failure?.response?.status === 404 && operation !== "loadAssessments" && operation !== "deleteAssessment") return "adminUserNotFound";
    if (failure?.response?.status === 400) {
      if (operation === "delete") return "adminDeleteBlocked";
      if (operation === "update") return "adminUpdateInvalid";
    }
  }
  return requestErrorKey(error, fallbacks[operation]);
}
