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

/** The campaign deadline of a draft still open for answers, in milliseconds. */
export function openDeadline({ assessment, stage }: HomeWorkItem, now = Date.now()) {
  const end = stage === "answering" && assessment.campaignEndsAt ? Date.parse(assessment.campaignEndsAt) : NaN;
  return Number.isFinite(end) && end > now ? end : null;
}

/** Ongoing work for Home: requested changes first, then the closest campaign deadline, then the most recently active. */
export function selectOngoingWork(assessments: AssessmentResponse[], userId?: number, now = Date.now()): HomeWorkItem[] {
  const deadline = (item: HomeWorkItem) => openDeadline(item, now) ?? Infinity;
  return assessments
    .filter(assessment => isOwnWork(assessment, userId))
    .flatMap(assessment => {
      const stage = homeStage(assessment, now);
      return stage ? [{ assessment, stage }] : [];
    })
    .sort((a, b) => Number(b.stage === "changes") - Number(a.stage === "changes")
      || (deadline(a) === deadline(b) ? 0 : deadline(a) - deadline(b))
      || getAssessmentTime(b.assessment) - getAssessmentTime(a.assessment));
}

/** Where a piece of work comes from: a campaign, the person's own organization, or another organization. */
export type HomeSource = "campaign" | "team" | "organization";

export function homeSource(assessment: AssessmentResponse, organizationId?: number | null): HomeSource {
  if (assessment.campaignId != null) return "campaign";
  if (assessment.assessedOrganizationId != null && organizationId != null && assessment.assessedOrganizationId !== organizationId) return "organization";
  return "team";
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
    return { kind: "submit", href: `${workHref(assessment)}&step=submission-review` };
  }
  if (shared && !detail.modules.some(module => module.mine)) return { kind: "team", href: workHref(assessment, "team") };
  return { kind: "answered", href: workHref(assessment, shared ? "team" : undefined) };
}

/** A change in where an assessment stands; answers are left out. */
export type HomeUpdateKind = "created" | "campaignAccepted" | "joined" | "assigned" | "submitted" | "resubmitted" | "changes" | "results";

/** Home shows the latest five grouped status updates across the visible work. */
export const HOME_UPDATE_LIMIT = 5;

export type HomeUpdate = {
  key: string;
  assessmentId: number;
  kind: HomeUpdateKind;
  /** Who made the change, in log order; empty for the reviewer's decisions and automatic evaluation. */
  actors: { id: number; name: string }[];
  /** Modules whose assignees changed, for "assigned". */
  modules: string[];
  occurredAt: string;
};

const UPDATE_ACTIONS: Record<string, HomeUpdateKind> = {
  ASSESSMENT_CREATED: "created",
  ORGANIZATION_ASSESSMENT_CREATED: "created",
  SHARED_ASSESSMENT_CREATED: "created",
  CAMPAIGN_PARTICIPATION_ACCEPTED: "campaignAccepted",
  COLLABORATION_ACCEPTED: "joined",
  MODULE_ASSIGNEES_CHANGED: "assigned",
  ASSESSMENT_SUBMITTED: "submitted",
  ASSESSMENT_RESUBMITTED: "resubmitted",
  CHANGES_REQUESTED: "changes",
  EVALUATION_COMPLETED: "results",
};
const REVIEWER_UPDATES = new Set<HomeUpdateKind>(["changes", "results"]);
/** People joining, or one person's assignment changes, this close together read as one update. */
const UPDATE_GROUP_WINDOW = 2 * 60 * 60 * 1000;

/**
 * Status updates of one assessment, newest first, from its activity log: created, campaign accepted,
 * people joining, assignments, submissions and the reviewer's decisions. The viewer's own changes are
 * included; the page names them "You".
 */
export function summarizeUpdates(logs: AssessmentLog[], limit = HOME_UPDATE_LIMIT): HomeUpdate[] {
  const entries = [...new Map(logs.map(log => [log.id, log])).values()]
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt) || b.id - a.id);
  const result: HomeUpdate[] = [];
  for (const log of entries) {
    const kind = UPDATE_ACTIONS[log.action];
    if (!kind) continue;
    // Creation can be logged twice (assessment and organization); it happened once.
    if (kind === "created" && result.some(update => update.kind === "created" && update.assessmentId === log.assessmentId)) continue;
    const actor = { id: log.actorUserId, name: log.actorName?.trim() || log.actorEmail || "" };
    const last = result[result.length - 1];
    const close = last && last.kind === kind && last.assessmentId === log.assessmentId
      && Date.parse(last.occurredAt) - Date.parse(log.occurredAt) <= UPDATE_GROUP_WINDOW;
    if (close && kind === "joined") {
      if (!last.actors.some(person => person.id === actor.id)) last.actors.push(actor);
      continue;
    }
    if (close && kind === "assigned" && last.actors[0]?.id === actor.id) {
      if (!last.modules.includes(log.targetLabel)) last.modules.push(log.targetLabel);
      continue;
    }
    result.push({
      key: `log-${log.id}`, assessmentId: log.assessmentId, kind,
      actors: REVIEWER_UPDATES.has(kind) ? [] : [actor],
      modules: kind === "assigned" && log.targetLabel ? [log.targetLabel] : [],
      occurredAt: log.occurredAt,
    });
  }
  return result.slice(0, limit);
}

/**
 * Adds "Results ready" when the log has no evaluation entry, as when the platform evaluated the
 * assessment itself; the time is when the assessment was completed.
 */
export function withResultUpdate({ assessment, stage }: HomeWorkItem, updates: HomeUpdate[]): HomeUpdate[] {
  if (stage !== "results" || updates.some(update => update.kind === "results")) return updates;
  const occurredAt = assessment.updatedAt ?? assessment.createdAt;
  return [{ key: `results-${assessment.id}`, assessmentId: assessment.id, kind: "results", actors: [], modules: [], occurredAt }, ...updates];
}

/** Merges several assessments' updates, newest first. */
export function mergeUpdates(groups: HomeUpdate[][], limit = HOME_UPDATE_LIMIT) {
  return groups.flat().sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)).slice(0, limit);
}
