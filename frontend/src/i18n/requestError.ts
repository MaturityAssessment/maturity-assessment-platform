import type { Messages } from "next-intl";

export type RequestErrorKey = keyof Messages["errors"];

const codeMessages: Record<string, RequestErrorKey> = {
  DOMAIN_NAME_EXISTS: "domainNameExists",
  DOMAIN_HAS_ASSOCIATED_MODELS: "domainHasModels",
  INVALID_ICON_KEY: "invalidDomainIcon",
  INVALID_COLOR_KEY: "invalidDomainColor",
  DOMAIN_NOT_FOUND: "domainNotFound",
  DOMAIN_REQUIRED: "domainRequired",
  MATURITY_MODEL_IN_USE: "modelInUse",
  MODEL_NAME_REQUIRED: "modelNameRequired",
  MODEL_DESCRIPTION_REQUIRED: "modelDescriptionRequired",
  TEXT_TOO_LONG: "textTooLong",
  CAMPAIGN_ENDED: "campaignEnded",
  CAMPAIGN_REQUEST_CLOSED: "campaignRequestClosed",

  UNAUTHORIZED: "unauthorized",
  INVALID_CREDENTIALS: "invalidCredentials",
  INSUFFICIENT_PERMISSIONS: "insufficientPermissions",
  RESOURCE_NOT_FOUND: "resourceNotFound",
  INTERNAL_SERVER_ERROR: "internalServerError",
  UPLOAD_TOO_LARGE: "uploadTooLarge",
  BAD_REQUEST: "badRequest",
  REQUEST_REJECTED: "requestRejected",
  ASSISTANT_UNAVAILABLE: "assistantUnavailable",
  ACCOUNT_PENDING_APPROVAL: "accountPendingApproval",
  ACCOUNT_NOT_APPROVED: "accountNotApproved",
  TEMPORARY_PASSWORD_EXPIRED: "temporaryPasswordExpired",
  INCORRECT_CURRENT_PASSWORD: "incorrectCurrentPassword",
  INVALID_NEW_PASSWORD: "invalidNewPassword",
  PASSWORD_CONFIRMATION_MISMATCH: "passwordConfirmationMismatch",
  PASSWORD_UNCHANGED: "passwordUnchanged",
  PASSWORD_CHANGE_REQUIRED: "passwordChangeRequired",
  PROFILE_COMPLETION_REQUIRED: "profileCompletionRequired",
  ORGANIZATION_ACCESS_REQUIRED: "organizationAccessRequired",
  USER_NOT_FOUND: "userNotFound",
  EMAIL_ALREADY_EXISTS: "emailAlreadyExists",
  ORGANIZATION_ALREADY_EXISTS: "organizationAlreadyExists",
  ORGANIZATION_REQUIRED: "organizationRequired",
  ORGANIZATION_NOT_FOUND: "organizationNotFound",
  ACCOUNT_AFFILIATION_FIXED: "affiliationFixed",
  INVITATION_SELECTION_CONFLICT: "invitationSelectionConflict",
  ORGANIZATION_SELECTION_CONFLICT: "organizationSelectionConflict",
  INVITATION_EXISTING_ACCOUNT: "invitationExistingAccount",
  INVITATION_WRONG_RECIPIENT: "invitationWrongRecipient",
  INVITATION_NOT_PENDING: "invitationNotPending",
  INVALID_INVITATION: "invitationInvalid",
  INVITATION_NOT_FOUND: "invitationNotFound",
  ACCOUNT_REJECTED: "accountRejected",
};

/** Return a display key; never interpret or expose diagnostic server wording. */
export function requestErrorKey(error: unknown, fallback?: RequestErrorKey): RequestErrorKey {
  const failure = error as { errorCode?: unknown; response?: { status?: number; data?: { errorCode?: unknown } } } | null;
  const code = failure?.errorCode ?? failure?.response?.data?.errorCode;
  if (typeof code === "string" && Object.hasOwn(codeMessages, code)) {
    // Broad validation/rejection codes do not describe the operation's remedy.
    if (fallback && (code === "BAD_REQUEST" || code === "REQUEST_REJECTED")) return fallback;
    return codeMessages[code];
  }

  switch (failure?.response?.status) {
    case 401: return "unauthorized";
    case 403: return "insufficientPermissions";
    case 404: return "resourceNotFound";
    case 413: return "uploadTooLarge";
    default: return fallback ?? "requestFailed";
  }
}
