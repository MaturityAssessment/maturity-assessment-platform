import type { AssessmentLog, MaturityModel, Module, Question } from "@/api/types";
import type { AssessmentTranslator } from "@/app/assessment/assessmentMessages";
import type { useFormatter } from "next-intl";
import { formatCalendarDate } from "./assessmentDates.ts";

export function describeAssessmentLog(ta: AssessmentTranslator, log: AssessmentLog): string {
  const actor = log.actorName?.trim() || log.actorEmail || (log.actorRole === "EVALUATOR" ? ta("evaluator") : ta("respondent"));
  const target = `“${log.targetLabel}”`;
  switch (log.action) {
    case "ASSESSMENT_STATUS_CHANGED": return ta("logDescriptions.statusChanged", { actor, target });
    case "ASSESSMENT_CREATED": return ta("logDescriptions.created", { actor, target });
    case "ORGANIZATION_ASSESSMENT_CREATED":
    case "SHARED_ASSESSMENT_CREATED": return ta("logDescriptions.sharedCreated", { actor, target });
    case "ASSESSMENT_CONVERTED_TO_SHARED": return ta("logDescriptions.sharedConverted", { actor, target });
    case "SHARED_DETAILS_CHANGED": return ta("logDescriptions.detailsChanged", { actor, target });
    case "MODULE_ASSIGNEES_CHANGED": return ta("logDescriptions.assigneesChanged", { actor, target });
    case "MODULE_ASSIGNMENT_MODE_CHANGED": return ta("logDescriptions.assignmentModeChanged", { actor, target });
    case "COLLABORATION_INVITED": return ta("logDescriptions.invited", { actor, target });
    case "COLLABORATION_ACCEPTED": return ta("logDescriptions.accepted", { actor, target });
    case "COLLABORATION_DECLINED": return ta("logDescriptions.declined", { actor, target });
    case "COLLABORATION_REVOKED": return ta("logDescriptions.revoked", { actor, target });
    case "ASSESSMENT_SUBMITTED": return ta("logDescriptions.submitted", { actor, target });
    case "ASSESSMENT_RESUBMITTED": return ta("logDescriptions.resubmitted", { actor, target });
    case "ASSESSMENT_RESET": return ta("logDescriptions.reset", { actor, target });
    case "REFERENCE_DATE_CHANGED": return ta("logDescriptions.referenceDate", { actor, target });
    case "ANSWER_ADDED": return ta("logDescriptions.answerAdded", { actor, target });
    case "ANSWER_CHANGED": return ta("logDescriptions.answerChanged", { actor, target });
    case "ANSWER_REMOVED": return ta("logDescriptions.answerRemoved", { actor, target });
    case "JUSTIFICATION_CHANGED": return ta("logDescriptions.justification", { actor, target });
    case "REVIEW_UPDATE_CONFIRMED": return ta("logDescriptions.correction", { actor, target });
    case "QUESTION_REVIEW_CHANGED": return ta("logDescriptions.review", { actor, target });
    case "EVALUATOR_REMARKS_CHANGED": return ta("logDescriptions.remarks", { actor, target });
    case "EVALUATION_COMPLETED": return ta("logDescriptions.completed", { actor, target });
    case "CHANGES_REQUESTED": return ta("logDescriptions.changesRequested", { actor, target });
    case "EVIDENCE_ADDED": return ta("logDescriptions.evidenceAdded", { actor, target });
    case "EVIDENCE_CHANGED": return ta("logDescriptions.evidenceChanged", { actor, target });
    case "EVIDENCE_REMOVED": return ta("logDescriptions.evidenceRemoved", { actor, target });
    default: return ta("logDescriptions.updated", { actor, target });
  }
}

function displayAnswer(ta: AssessmentTranslator, value: Record<string, unknown>, question?: Question): string {
  const answer = value.response;
  if (question?.type === "boolean") return answer === true || answer === 1 || answer === "1" || answer === "true" ? ta("booleanYes") : ta("booleanNo");
  if (typeof value.answerLabel === "string") return value.answerLabel;
  if (question?.type === "multiple_choice") {
    const choice = typeof value.choiceIndex === "number"
      ? question.choices?.[value.choiceIndex]
      : question.choices?.find(option => option.score === Number(answer));
    if (choice) return choice.label;
  }
  if (question?.type === "multiple_selection" && Array.isArray(answer)) {
    return answer.map(index => question.choices?.[Number(index)]?.label || String(index)).join(", ") || ta("noneSelected");
  }
  if (question?.type === "percentage") return ta("percentValue", { value: Number(answer) / 100 });
  return Array.isArray(answer) ? answer.join(", ") : String(answer ?? ta("noAnswerShort"));
}

/** Display saved values without exposing the audit storage schema in the UI. */
export function formatLogValue(ta: AssessmentTranslator, log: AssessmentLog, value: unknown, question?: Question, format?: ReturnType<typeof useFormatter>): string {
  if (value == null) return ta("none");
  if (log.action === "MODULE_ASSIGNMENT_MODE_CHANGED" && typeof value === "object") {
    return ta((value as { enabled?: boolean }).enabled ? "assignmentsEnabled" : "assignmentsDisabled");
  }
  if (log.action === "MODULE_ASSIGNEES_CHANGED" && typeof value === "object") {
    const names = (value as { assignees?: string[] }).assignees;
    return names?.length ? ta("logContributors", { names: names.join(", ") }) : ta("noContributors");
  }
  if (log.action === "SHARED_DETAILS_CHANGED" && typeof value === "object") {
    const details = value as { name?: string; context?: string };
    return [details.name && ta("logName", { name: details.name }), details.context && ta("logContext", { context: details.context })].filter(Boolean).join("\n") || ta("detailsUpdated");
  }
  if (log.targetType === "COLLABORATION") return log.action === "COLLABORATION_INVITED" ? ta("invitationPending") : log.action === "COLLABORATION_ACCEPTED" ? ta("readingGranted") : log.action === "COLLABORATION_REVOKED" ? ta("readingWithdrawn") : ta("invitationDeclined");
  if (log.action === "EVALUATOR_REMARKS_CHANGED") return String(value);
  if (log.action === "QUESTION_REVIEW_CHANGED" && typeof value === "object") {
    const review = value as Record<string, unknown>;
    const labels: Record<string, string> = { ACCEPTED: ta("accepted"), ADJUSTED: ta("adjusted"), FLAGGED: ta("changesRequested") };
    return [
      ta("logReview", { status: labels[String(review.validationStatus)] || ta("notReviewed") }),
      review.manualScore == null ? ta("noManualScore") : ta("logManualScore", { score: Number(review.manualScore) }),
      review.reviewerNote ? ta("logReviewerNote", { note: String(review.reviewerNote) }) : ta("noReviewerNote"),
      review.respondentUpdated ? ta("respondentAddressed") : null,
    ].filter(Boolean).join("\n");
  }
  if (log.action === "REVIEW_UPDATE_CONFIRMED") return value ? ta("addressed") : ta("awaitingUpdate");
  if (log.targetType === "QUESTION" && typeof value === "object") {
    const response = value as Record<string, unknown>;
    const answer = displayAnswer(ta, response, question);
    return response.justification ? ta("logJustification", { answer, justification: String(response.justification) }) : answer;
  }
  if (log.targetType === "EVIDENCE" && typeof value === "object") {
    const evidence = value as Record<string, unknown>;
    return [
      evidence.type === "FILE" ? ta("fileEvidence") : evidence.type === "URL" ? ta("linkEvidence") : ta("textEvidence"),
      evidence.fileName,
      evidence.url,
      evidence.description,
      evidence.collectedAt && ta("logCollected", { date: format ? formatCalendarDate(format, String(evidence.collectedAt)) : String(evidence.collectedAt) }),
      (evidence.requirementLabel || evidence.requirementCode) && ta("logRequirement", { requirement: String(evidence.requirementLabel || evidence.requirementCode) }),
      Array.isArray(evidence.referencedQuestions) && evidence.referencedQuestions.length > 0
        ? ta("logReferences", { names: evidence.referencedQuestions.join(", ") }) : null,
    ].filter(Boolean).join("\n");
  }
  const statusLabels: Record<string, string> = {
    DRAFT: ta("draft"), PENDING_REVIEW: ta("pendingReview"), CHANGES_REQUESTED: ta("changesRequested"), COMPLETED: ta("completed"),
  };
  if (typeof value === "string") return statusLabels[value] || value;
  if (typeof value === "object") {
    const state = value as Record<string, unknown>;
    return [state.status && (statusLabels[String(state.status)] || String(state.status)),
      state.referenceDate && ta("logReferenceDate", { date: format ? formatCalendarDate(format, String(state.referenceDate)) : String(state.referenceDate) }),
      state.overallPercentageScore != null && ta("logOverallScore", { score: Number(state.overallPercentageScore) }),
      state.overallMaturityLevel && ta("logLevel", { level: String(state.overallMaturityLevel) })].filter(Boolean).join("\n");
  }
  return String(value);
}

export function assessmentLogAction(ta: AssessmentTranslator, action: string): string {
  const labels: Record<string, string> = {
    ASSESSMENT_STATUS_CHANGED: ta("statusChanged"),
    QUESTION_REVIEW_CHANGED: ta("questionReviewUpdated"), EVALUATOR_REMARKS_CHANGED: ta("remarksChanged"),
    EVALUATION_COMPLETED: ta("evaluationCompleted"), CHANGES_REQUESTED: ta("correctionsRequested"),
    ASSESSMENT_CREATED: ta("assessmentCreated"), ASSESSMENT_SUBMITTED: ta("assessmentSubmitted"),
    ASSESSMENT_RESUBMITTED: ta("assessmentResubmitted"), ASSESSMENT_RESET: ta("draftReset"),
    REFERENCE_DATE_CHANGED: ta("referenceDateChanged"), ANSWER_ADDED: ta("answerAdded"),
    ANSWER_CHANGED: ta("answerChanged"), ANSWER_REMOVED: ta("answerCleared"),
    JUSTIFICATION_CHANGED: ta("justificationChanged"), REVIEW_UPDATE_CONFIRMED: ta("correctionAddressed"),
    EVIDENCE_ADDED: ta("evidenceAdded"), EVIDENCE_CHANGED: ta("evidenceUpdated"), EVIDENCE_REMOVED: ta("evidenceRemoved"),
  };
  return labels[action] || ta("itemUpdated");
}

export type LogQuestion = { question: Question; code: string };

export function buildLogQuestions(model: import("@/api/types").MaturityModel | null): Map<number, LogQuestion> {
  const questions = new Map<number, LogQuestion>();
  model?.dimensions.forEach((dimension, di) => dimension.modules.forEach((maturityModule, mi) =>
    maturityModule.practices.forEach((practice, pi) => practice.questions.forEach((question, qi) => {
      if (question.id == null) return;
      questions.set(question.id, { question, code: [dimension.id || `D${di + 1}`, maturityModule.code || `M${mi + 1}`,
        practice.code || `P${pi + 1}`, question.code || `Q${qi + 1}`].join(" / ") });
    }))));
  return questions;
}

export function assessmentLogTarget(ta: AssessmentTranslator, log: AssessmentLog, questions: Map<number, LogQuestion>): string {
  if (log.targetType === "QUESTION") return questions.get(log.targetId)?.code || log.targetLabel.split(" — ")[0];
  return log.targetType === "EVIDENCE" ? ta("evidence") : ta("assessment");
}

export type LogFilters = { dimensionId: string; moduleCode: string; practiceId: string; questionId: string };
export const emptyLogFilters: LogFilters = { dimensionId: "", moduleCode: "", practiceId: "", questionId: "" };

export function changeLogFilter(current: LogFilters, level: keyof LogFilters, value: string): LogFilters {
  const levels: (keyof LogFilters)[] = ["dimensionId", "moduleCode", "practiceId", "questionId"];
  const next = { ...current, [level]: value };
  for (const child of levels.slice(levels.indexOf(level) + 1)) next[child] = "";
  return next;
}

export function logFilterOptions(model: import("@/api/types").MaturityModel | null, filters: LogFilters) {
  const dimensions = model?.dimensions || [];
  const modules = dimensions.find(item => item.id === filters.dimensionId)?.modules || [];
  const practices = modules.find(item => item.code === filters.moduleCode)?.practices || [];
  const questions = practices.find(item => String(item.id) === filters.practiceId)?.questions || [];
  return { dimensions, modules, practices, questions };
}

/** Resolve the complete hierarchy so a row shortcut also updates every parent selector. */
export function logEntryFilters(log: AssessmentLog, model: import("@/api/types").MaturityModel | null): LogFilters | null {
  if (log.targetType !== "QUESTION" && log.targetType !== "EVIDENCE") return null;
  const practiceIds = [log.afterValue, log.beforeValue].flatMap(value => {
    if (!value || typeof value !== "object" || !("practiceId" in value)) return [];
    const id = Number(value.practiceId);
    return Number.isSafeInteger(id) && id > 0 ? [id] : [];
  });
  const evidencePracticeId = practiceIds.find(id => model?.dimensions.some(d =>
    d.modules.some(m => m.practices.some(p => p.id === id))));
  for (const dimension of model?.dimensions || []) {
    for (const maturityModule of dimension.modules) {
      for (const practice of maturityModule.practices) {
        if (!dimension.id || !maturityModule.code || practice.id == null) continue;
        const question = log.targetType === "QUESTION" ? practice.questions.find(q => q.id === log.targetId) : undefined;
        if (question || (log.targetType === "EVIDENCE" && evidencePracticeId === practice.id)) {
          return { dimensionId: dimension.id, moduleCode: maturityModule.code, practiceId: String(practice.id),
            questionId: question ? String(question.id) : "" };
        }
      }
    }
  }
  return null;
}

export const logActivityViews = [
  { value: "ALL", label: "allActivity" }, { value: "LIFECYCLE", label: "lifecycle" },
  { value: "RESPONDENT", label: "respondentChanges" }, { value: "EVALUATOR", label: "evaluatorChanges" },
  { value: "EVIDENCE", label: "evidence" },
] as const;
export type LogActivityView = typeof logActivityViews[number]["value"];
const lifecycleActions = new Set(["ASSESSMENT_CREATED", "ASSESSMENT_SUBMITTED", "ASSESSMENT_RESUBMITTED",
  "ASSESSMENT_RESET", "EVALUATION_COMPLETED", "CHANGES_REQUESTED", "ASSESSMENT_STATUS_CHANGED"]);
export function isLifecycleLog(log: AssessmentLog): boolean { return lifecycleActions.has(log.action); }

export function logStatusTransition(ta: AssessmentTranslator, log: AssessmentLog): string {
  const labels: Record<string, string> = { DRAFT: ta("draft"), PENDING_REVIEW: ta("pendingReview"), COMPLETED: ta("completed"), CHANGES_REQUESTED: ta("changesRequested") };
  const status = (value: unknown): string => {
    const code = typeof value === "string" ? value : value && typeof value === "object" && "status" in value ? String(value.status) : "";
    return labels[code] || code;
  };
  const before = status(log.beforeValue), after = status(log.afterValue);
  if (log.action === "ASSESSMENT_CREATED") return after ? ta("logCreatedStatus", { status: after }) : ta("created");
  return before && after && before !== after ? `${before} → ${after}` : after || before || ta("lifecycle");
}

export type TeamActivityItem = { id: number; actorUserId: number; text: string; occurredAt: string };
const workActions = new Set(["ANSWER_ADDED", "ANSWER_CHANGED", "ANSWER_REMOVED", "JUSTIFICATION_CHANGED",
  "REVIEW_UPDATE_CONFIRMED", "EVIDENCE_ADDED", "EVIDENCE_CHANGED", "EVIDENCE_REMOVED"]);

/**
 * Latest activity in plain words, newest first. A person's run of answer and evidence changes
 * collapses into one "worked on <module>" line, so the list shows who did what, not every keystroke.
 */
export function summarizeTeamActivity(ta: AssessmentTranslator, logs: AssessmentLog[],
  model: MaturityModel, limit = 3): TeamActivityItem[] {
  const moduleByQuestion = new Map<number, Module>();
  const moduleByPractice = new Map<number, Module>();
  for (const dimension of model.dimensions) {
    for (const maturityModule of dimension.modules) {
      for (const practice of maturityModule.practices) {
        if (practice.id != null) moduleByPractice.set(practice.id, maturityModule);
        for (const question of practice.questions) {
          if (question.id != null) moduleByQuestion.set(question.id, maturityModule);
        }
      }
    }
  }
  const findModule = (log: AssessmentLog) => {
    if (log.targetType === "QUESTION") return moduleByQuestion.get(log.targetId);
    if (log.targetType !== "EVIDENCE") return undefined;
    // Removed evidence has only its previous metadata; prefer the current practice when present.
    for (const value of [log.afterValue, log.beforeValue]) {
      if (!value || typeof value !== "object" || !("practiceId" in value)) continue;
      const maturityModule = moduleByPractice.get(Number(value.practiceId));
      if (maturityModule) return maturityModule;
    }
    return undefined;
  };
  const items: (TeamActivityItem & { module?: Module; action: string; target: string })[] = [];
  for (const log of logs) {
    const actor = log.actorName?.trim() || log.actorEmail || (log.actorRole === "EVALUATOR" ? ta("evaluator") : ta("respondent"));
    const maturityModule = findModule(log);
    const target = `${log.targetType}:${log.targetId}`;
    const last = items.at(-1);
    const sameActor = last?.actorUserId === log.actorUserId;
    if (sameActor && workActions.has(log.action) && maturityModule && last?.module === maturityModule) continue;
    // Repeated changes to the same thing, such as reassigning a module twice, read as one.
    if (sameActor && last?.action === log.action && last.target === target) continue;
    if (items.length === limit) break;
    items.push(workActions.has(log.action) && maturityModule
      ? { id: log.id, actorUserId: log.actorUserId, text: ta("activityWorkedOn", { actor, module: maturityModule.name }), occurredAt: log.occurredAt, module: maturityModule, action: log.action, target }
      : { id: log.id, actorUserId: log.actorUserId, text: describeAssessmentLog(ta, log), occurredAt: log.occurredAt, action: log.action, target });
  }
  return items.map(({ id, actorUserId, text, occurredAt }) => ({ id, actorUserId, text, occurredAt }));
}
