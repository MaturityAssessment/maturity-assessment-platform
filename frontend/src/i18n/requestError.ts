import type { Messages } from "next-intl";

export type RequestErrorKey = keyof Messages["errors"];

export type RequestIssue = { key: RequestErrorKey; values?: Record<string, string | number> };

const codeMessages: Record<string, RequestErrorKey> = {
  COLLABORATION_STALE: "collaborationStale",
  MODULE_ASSIGNMENTS_DISABLED: "moduleAssignmentsDisabled",
  ASSESSMENT_NAME_INVALID: "assessmentNameInvalid",
  ASSESSMENT_NAME_EXISTS: "assessmentNameExists",
  MODEL_VERSION_NOT_ACTIVE: "sharedModelInactive",
  INDIVIDUAL_ASSESSMENTS_REMOVED: "individualAssessmentsRemoved",
  OPERATION_KEY_CONFLICT: "operationKeyConflict",
  ASSESSMENT_SELECTION_REQUIRED: "assessmentSelectionRequired",
  ACCOUNT_DELETION_REQUIRES_REVIEW: "accountDeletionRequiresReview",
  CAMPAIGN_PARTICIPATION_INACTIVE: "campaignParticipationInactive",
  ACTION_NOT_ALLOWED: "actionNotAllowed",
  CAMPAIGN_FINALIZED: "campaignFinalized",
  LEGACY_CAMPAIGN_READ_ONLY: "legacyCampaignReadOnly",
  SHARED_MODEL_INACTIVE: "sharedModelInactive",
  SHARED_CONVERSION_UNAVAILABLE: "sharedConversionUnavailable",
  ASSESSMENT_ASSIGNEE_INVALID: "sharedAssigneeInvalid",
  COLLABORATION_RECIPIENT_REQUIRED: "sharedRecipientRequired",
  COLLABORATION_ALREADY_ACCESSIBLE: "sharedAlreadyAccessible",
  COLLABORATION_EMAIL_INVALID: "sharedEmailInvalid",
  SHARED_WORKFLOW_REQUIRED: "sharedWorkflowRequired",
  ASSESSMENT_RESPONSE_INVALID: "assessmentResponseInvalid",
  ASSESSMENT_ANSWER_LENGTH: "assessmentAnswerLength",
  EVIDENCE_SNAPSHOT_INVALID: "evidenceSnapshotInvalid",
  EVIDENCE_REFERENCE_INVALID: "evidenceReferenceInvalid",
  EVIDENCE_TYPE_LOCKED: "evidenceTypeLocked",
  EVIDENCE_GROUP_LIMIT: "evidenceGroupLimit",
  EVIDENCE_NOTE_REQUIRED: "evidenceNoteRequired",
  EVIDENCE_HTTPS_REQUIRED: "evidenceHttpsRequired",
  EVIDENCE_FILE_REQUIRED: "evidenceFileRequired",
  EVIDENCE_DOWNLOAD_TYPE: "evidenceDownloadType",
  EVIDENCE_SUBMITTED_LOCKED: "evidenceSubmittedLocked",
  EVIDENCE_HIDDEN_MODULE: "evidenceHiddenModule",
  EVIDENCE_UPLOAD_INVALID: "evidenceUploadInvalid",
  EVIDENCE_FILE_TYPE: "evidenceFileTypeRejected",
  EVIDENCE_FILE_TOO_LARGE: "evidenceFileTooLarge",

  ASSESSMENT_DETAILS_STALE: "sharedDetailsStale",
  PRACTICE_SESSION_LOST: "sharedSessionEnded",
  PRACTICE_OCCUPIED: "sharedPracticeOccupied",
  PRACTICE_REVISION_STALE: "sharedPracticeStale",
  ACTIVE_EDITORS_ACKNOWLEDGEMENT_REQUIRED: "sharedEditorsAcknowledgement",
  REQUIRED_QUESTIONS_UNANSWERED: "assessmentRequiredAnswers",
  MODULE_PREREQUISITES_INCOMPLETE: "assessmentPrerequisites",
  INVALID_NUMERIC_RESPONSE: "assessmentNumeric",
  PROFILE_CONFIRMATION_REQUIRED: "assessmentProfileConfirmation",
  PROFILING_LOCKED: "assessmentProfilingLocked",
  INVALID_TARGET_PROFILES: "assessmentProfileInvalid",
  ASSESSMENT_NOT_EDITABLE: "assessmentStateLocked",
  ACCEPTED_RESPONSES_LOCKED: "assessmentAcceptedLocked",
  FLAGGED_UPDATES_REQUIRED: "assessmentCorrectionsRequired",
  REQUIRED_EVIDENCE_MISSING: "evidenceRequired",
  EVIDENCE_FORMAT_REJECTED: "evidenceServerFormat",
  EVIDENCE_DATE_INVALID: "evidenceServerDate",
  ASSESSMENT_REFERENCE_DATE_INVALID: "assessmentReferenceDate",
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
  CAMPAIGN_HAS_ASSESSMENTS: "campaignHasAssessments",
  CAMPAIGN_MODEL_INACTIVE: "campaignModelRequired",
  CAMPAIGN_PARTICIPANTS_REQUIRED: "campaignEmailsRequired",
  INVALID_CAMPAIGN: "campaignCreate",
  USER_REQUIRED: "unauthorized",
  INVALID_CAMPAIGN_NAME: "campaignNameInvalid",
  INVALID_CAMPAIGN_MODEL: "campaignModelRequired",
  INVALID_CAMPAIGN_END: "campaignLaterDeadline",
  INVALID_CAMPAIGN_PROFILE: "campaignProfileInvalid",
  CAMPAIGN_PROFILE_STALE: "campaignProfileStale",
  CAMPAIGN_PROFILE_LOCKED: "campaignProfileLocked",
  INVALID_PARTICIPANT_EMAIL: "campaignEmailsInvalid",
  DUPLICATE_PARTICIPANT_EMAIL: "campaignEmailsDuplicate",
  DUPLICATE_ASSIGNMENT: "campaignDuplicateAssignment",
  INVALID_TARGETS: "campaignTargetsInvalid",
  TOO_MANY_TARGETS: "campaignTooManyTargets",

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
  ORGANIZATION_LAST_ADMINISTRATOR: "organizationLastAdministrator",
  ORGANIZATION_ADMINISTRATOR_EXISTS: "organizationAdministratorExists",
  ORGANIZATION_ADMINISTRATOR_INVALID: "organizationAdministratorInvalid",
  INVITEE_EMAIL_RESERVED: "inviteeEmailReserved",
  INVITEE_AFFILIATION_FIXED: "inviteeAffiliationFixed",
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
