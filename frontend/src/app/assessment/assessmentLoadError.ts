import { requestErrorKey, type RequestIssue } from "../../i18n/requestError.ts";

export type AssessmentLoadIssue = RequestIssue & { retryable: boolean; switchAccount: boolean };

/** A campaign URL alone does not make an access or transport failure an invalid invitation. */
export function assessmentLoadIssue(error: unknown): AssessmentLoadIssue {
  const failure = error as { errorCode?: string; response?: { status?: number; data?: { errorCode?: string } } } | null;
  const status = failure?.response?.status;
  const key = requestErrorKey(error, "assessmentLoad");
  const generic = ["assessmentLoad", "unauthorized", "insufficientPermissions", "resourceNotFound",
    "badRequest", "requestRejected", "internalServerError", "requestFailed"];
  if (!generic.includes(key)) return { key, retryable: false, switchAccount: false };
  if (status === 403 || key === "insufficientPermissions") {
    return { key: "assessmentAccountUnavailable", retryable: false, switchAccount: true };
  }
  if (status === 401 || key === "unauthorized") return { key: "unauthorized", retryable: false, switchAccount: true };
  if (status === 404 || key === "resourceNotFound") {
    return { key: "assessmentNotAvailable", retryable: false, switchAccount: true };
  }
  return { key: "assessmentLoad", retryable: status === undefined || status === 408 || status === 429 || status >= 500, switchAccount: false };
}
