import { canEditModule } from "../assessment/sharedAssessments.ts";
import type { AssessmentLog, AssessmentResponse, MaturityModel } from "@/api/types";
import type { CollaborationPerson, CollaborationState } from "../assessment/sharedAssessments.ts";
import type { AssessmentPracticeStep } from "../assessment/AssessmentStep";
import {
  buildAssessmentPracticeHref,
  buildPracticeSteps,
  replaceAssessmentPathContext,
  type AssessmentRouteContext,
} from "../assessment/assessmentRoutes.ts";
import { getAssessmentPracticeProgress } from "../assessment/assessmentFlowUtils.ts";
import { hydrateQuestionResponses } from "../assessment/assessmentQuestionResponses.ts";
import { hydrateEvidenceByField } from "../assessment/assessmentEvidence.ts";
import { getAssessmentStatus, getAssessmentTime } from "./dashboardAssessments.ts";

const DAY = 24 * 60 * 60 * 1000;

/** Finished assessments stay on Home as "Results ready" for this long after evaluation. */
export const RESULTS_ON_HOME_DAYS = 14;

/** Where a piece of ongoing work stands, in the words Home uses everywhere. */
export type HomeStage = "changes" | "answering" | "review" | "results";

export function homeStage(assessment: AssessmentResponse, now = Date.now()): HomeStage | null {
  const status = getAssessmentStatus(assessment);
  if (status === "draft") return "answering";
  if (status === "changes-requested") return "changes";
  if (status === "pending-review") return "review";
  const finishedAt = getAssessmentTime(assessment);
  return Number.isFinite(finishedAt) && now - finishedAt <= RESULTS_ON_HOME_DAYS * DAY ? "results" : null;
}

/** Current server grants determine participation; creator snapshots are attribution. */
export function isOwnWork(assessment: AssessmentResponse, _userId?: number) {
  return Boolean(assessment.permissions?.canRead || assessment.permissions?.canManage || assessment.permissions?.canEditResponses);
}

export type HomeWorkItem = { assessment: AssessmentResponse; stage: HomeStage };

/** Ongoing work for Home: requested changes first, then the most recently active. */
export function selectOngoingWork(assessments: AssessmentResponse[], userId?: number, now = Date.now()): HomeWorkItem[] {
  return assessments
    .filter(assessment => isOwnWork(assessment, userId))
    .flatMap(assessment => {
      const stage = homeStage(assessment, now);
      return stage ? [{ assessment, stage }] : [];
    })
    .sort((a, b) => Number(b.stage === "changes") - Number(a.stage === "changes")
      || getAssessmentTime(b.assessment) - getAssessmentTime(a.assessment));
}

/** The most recently finished assessment of the person, whatever its age. */
export function latestFinished(assessments: AssessmentResponse[], userId?: number) {
  return assessments
    .filter(assessment => isOwnWork(assessment, userId) && getAssessmentStatus(assessment) === "completed")
    .sort((a, b) => getAssessmentTime(b) - getAssessmentTime(a))[0] ?? null;
}

export type HomeModuleState = "done" | "progress" | "todo" | "unassigned";

export type HomeModule = {
  id: number;
  name: string;
  answered: number;
  total: number;
  state: HomeModuleState;
  assignees: CollaborationPerson[];
  contributors?: CollaborationPerson[];
  /** The person answers this module: assigned to it, or the assessment is their own. */
  mine: boolean;
};

export type HomeNextPractice = {
  moduleName: string;
  practiceName: string;
  practiceCode?: string;
  /** Unanswered practices left in that module. */
  left: number;
  total: number;
  href: string;
};

export type HomeWorkDetail = {
  modules: HomeModule[];
  answeredPractices: number;
  totalPractices: number;
  next: HomeNextPractice | null;
};

function moduleState(answered: number, total: number, unassigned: boolean): HomeModuleState {
  if (total > 0 && answered === total) return "done";
  if (unassigned) return "unassigned";
  return answered > 0 ? "progress" : "todo";
}

/** Practices counted as answered the same way the assessment's Team tab counts them. */
export function answeredPracticeKeys(assessment: AssessmentResponse, steps: AssessmentPracticeStep[]) {
  const formData = hydrateQuestionResponses(assessment.questionEvaluations);
  const evidence = hydrateEvidenceByField(assessment.evidence, steps);
  return new Set(steps.filter(step => {
    const progress = getAssessmentPracticeProgress(step, formData, evidence);
    return progress.isRequiredComplete && progress.answeredCount > 0;
  }).map(step => step.key));
}

function routeContext(assessment: AssessmentResponse, tab?: AssessmentRouteContext["tab"]): AssessmentRouteContext {
  return {
    draftId: assessment.id,
    ...(assessment.campaignId ? { campaignId: String(assessment.campaignId) } : {}),
    ...(tab ? { tab } : {}),
  };
}

/** Link to an assessment, optionally on one of its tabs. */
export function workHref(assessment: AssessmentResponse, tab?: AssessmentRouteContext["tab"]) {
  return replaceAssessmentPathContext("/assessment", routeContext(assessment, tab));
}

/** Module progress, people and the next practice to answer for one assessment. */
export function buildWorkDetail(
  assessment: AssessmentResponse,
  model: MaturityModel,
  collaboration: CollaborationState | null,
): HomeWorkDetail {
  const steps = buildPracticeSteps(model);
  const answered = answeredPracticeKeys(assessment, steps);
  const assigned = new Set(assessment.permissions?.assignedModuleIds ?? []);
  const shared = true;
  const context = routeContext(assessment);

  const byModule = new Map<string, AssessmentPracticeStep[]>();
  for (const step of steps) {
    const key = String(step.module.id ?? `${step.dimension.id}:${step.module.code}`);
    byModule.set(key, [...(byModule.get(key) ?? []), step]);
  }

  let next: HomeNextPractice | null = null;
  const modules: HomeModule[] = [...byModule.values()].map(moduleSteps => {
    const current = moduleSteps[0].module;
    const id = current.id ?? 0;
    const assignees = assessment.moduleAssignmentsEnabled ? collaboration?.assignments.find(item => item.moduleId === id)?.people ?? [] : [];
    const contributors = collaboration?.contributors?.find(item => item.moduleId === id)?.people.map(person => ({
      id: person.userId, name: person.name, organizationName: person.organizationName, email: "",
    })) ?? [];
    const mine = canEditModule(assessment,id);
    const done = moduleSteps.filter(step => answered.has(step.key)).length;
    if (!next && mine) {
      const step = moduleSteps.find(item => !answered.has(item.key));
      if (step) {
        let href: string;
        try { href = buildAssessmentPracticeHref(step, context); }
        catch { href = workHref(assessment); }
        next = {
          moduleName: current.name, practiceName: step.practice.name, practiceCode: step.practice.code,
          left: moduleSteps.length - done, total: moduleSteps.length, href,
        };
      }
    }
    return {
      id, name: current.name, answered: done, total: moduleSteps.length,
      state: moduleState(done, moduleSteps.length, assessment.moduleAssignmentsEnabled === true && collaboration !== null && assignees.length === 0),
      assignees, contributors, mine,
    };
  });

  return {
    modules,
    answeredPractices: modules.reduce((sum, module) => sum + module.answered, 0),
    totalPractices: modules.reduce((sum, module) => sum + module.total, 0),
    next,
  };
}

/** The one thing the person can do next on a piece of work, and where it leads. */
export type HomeNextStep =
  | { kind: "practice"; href: string; next: HomeNextPractice }
  | { kind: "submit" | "answered" | "team" | "changes" | "review" | "results" | "open"; href: string };

export function nextStep(item: HomeWorkItem, detail?: HomeWorkDetail, now = Date.now()): HomeNextStep {
  const { assessment, stage } = item;
  if (stage === "review") return { kind: "review", href: workHref(assessment) };
  if (stage === "results") return { kind: "results", href: workHref(assessment, "results") };
  const shared = true;
  // Corrections remain editable after the campaign deadline; unsubmitted drafts do not.
  const expired = assessment.status === "DRAFT" && assessment.campaignEndsAt != null
    && Date.parse(assessment.campaignEndsAt) <= now;
  const canEdit = !expired && (assessment.permissions?.canEditResponses ?? false);
  const canSubmit = !expired && (assessment.permissions?.canSubmit ?? false);
  if (!canEdit && !canSubmit) return { kind: "open", href: workHref(assessment) };
  if (!detail) return { kind: "open", href: workHref(assessment) };
  if (canEdit && detail.next) return { kind: "practice", href: detail.next.href, next: detail.next };
  if (stage === "changes") return { kind: "changes", href: workHref(assessment) };
  const allDone = detail.totalPractices > 0 && detail.answeredPractices === detail.totalPractices;
  if (allDone && canSubmit) {
    // Submission is available on Overview for personal work and Team for shared work.
    return { kind: "submit", href: workHref(assessment, shared ? "team" : undefined) };
  }
  if (shared && !detail.modules.some(module => module.mine)) return { kind: "team", href: workHref(assessment, "team") };
  return { kind: "answered", href: workHref(assessment, shared ? "team" : undefined) };
}

export type HomeActivityKind = "answered" | "joined" | "submitted" | "started";

export type HomeActivity = {
  key: string;
  assessmentId: number;
  actorId: number;
  actorName: string;
  kind: HomeActivityKind;
  /** Module the answers belong to, for "answered". */
  moduleName?: string;
  /** Questions answered, for "answered". */
  count: number;
  occurredAt: string;
};

const ANSWER_ACTIONS = new Set(["ANSWER_ADDED", "ANSWER_CHANGED"]);
const OTHER_ACTIONS: Record<string, HomeActivityKind> = {
  COLLABORATION_ACCEPTED: "joined",
  ASSESSMENT_SUBMITTED: "submitted",
  ASSESSMENT_RESUBMITTED: "submitted",
  ORGANIZATION_ASSESSMENT_CREATED: "started",
  SHARED_ASSESSMENT_CREATED: "started",
};
/** Answers by the same person in the same module this close together read as one entry. */
const ANSWER_GROUP_WINDOW = 2 * 60 * 60 * 1000;

/** Question id to module name, for turning answer events into module activity. */
export function questionModules(model: MaturityModel) {
  const modules = new Map<number, string>();
  for (const dimension of model.dimensions) for (const entry of dimension.modules) for (const practice of entry.practices)
    for (const question of practice.questions) if (question.id != null) modules.set(Number(question.id), entry.name);
  return modules;
}

/**
 * What other people did, newest first: answers grouped per person and module, people joining,
 * submissions. The viewer's own actions and status changes shown elsewhere are left out.
 */
export function summarizeActivity(
  logs: AssessmentLog[],
  modulesByQuestion: Map<number, string>,
  viewerId?: number,
  limit = 5,
): HomeActivity[] {
  const entries = [...logs]
    .filter(log => log.actorUserId !== viewerId && log.actorRole !== "EVALUATOR")
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  const result: HomeActivity[] = [];
  for (const log of entries) {
    const actorName = log.actorName?.trim() || log.actorEmail || "";
    if (ANSWER_ACTIONS.has(log.action) && log.targetType === "QUESTION") {
      const moduleName = modulesByQuestion.get(log.targetId);
      if (!moduleName) continue;
      const last = result[result.length - 1];
      if (last && last.kind === "answered" && last.actorId === log.actorUserId && last.assessmentId === log.assessmentId
        && last.moduleName === moduleName && Date.parse(last.occurredAt) - Date.parse(log.occurredAt) <= ANSWER_GROUP_WINDOW) {
        last.count += 1;
        continue;
      }
      result.push({ key: `log-${log.id}`, assessmentId: log.assessmentId, actorId: log.actorUserId, actorName, kind: "answered", moduleName, count: 1, occurredAt: log.occurredAt });
    } else if (OTHER_ACTIONS[log.action]) {
      result.push({ key: `log-${log.id}`, assessmentId: log.assessmentId, actorId: log.actorUserId, actorName, kind: OTHER_ACTIONS[log.action], count: 1, occurredAt: log.occurredAt });
    }
  }
  return result.slice(0, limit);
}

/** Merges several assessments' activity, newest first. */
export function mergeActivity(groups: HomeActivity[][], limit = 5) {
  return groups.flat().sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)).slice(0, limit);
}

/** Initials for an avatar: first letters of the first and last word that start with a letter. */
export function initials(name: string) {
  const words = name.trim().split(/\s+/).map(word => word.replace(/[^\p{L}\p{N}]/gu, "")).filter(word => /^\p{L}/u.test(word));
  if (!words.length) return "?";
  const first = words[0][0] ?? "";
  const last = words.length > 1 ? words[words.length - 1][0] ?? "" : "";
  return (first + last).toUpperCase();
}
