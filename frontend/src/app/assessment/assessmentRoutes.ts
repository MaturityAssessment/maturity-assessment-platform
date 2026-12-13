import { APP_BASE_PATH } from "../../config/app.mjs";
import type { Dimension, MaturityModel, Module } from "@/api/types";
import type { AssessmentPracticeStep } from "./AssessmentStep";

const ASSESSMENT_ROOT = "/assessment";

export type AssessmentRouteContext = {
  step?: "submission-review";
  mode?: "evaluation";
  draftId?: number;
  campaignId?: string;
  assignmentId?: number;
  tab?: "overview" | "team" | "review" | "results" | "logs" | "evaluation";
};

export type ResolvedAssessmentPractice = {
  step: AssessmentPracticeStep;
  dimensionIndex: number;
  moduleIndex: number;
  practiceIndex: number;
  canonicalPath: string;
};

export type ResolvedAssessmentModule = {
  key: string;
  dimension: Dimension;
  module: Module;
  dimensionIndex: number;
  moduleIndex: number;
  canonicalPath: string;
};

export function buildPracticeSteps(
  maturityModel: MaturityModel | null
): AssessmentPracticeStep[] {
  if (!maturityModel) return [];

  return maturityModel.dimensions.flatMap((dimension, dimensionIndex) =>
    dimension.modules.flatMap((module, moduleIndex) =>
      module.visible === false ? [] : module.practices.map((practice, practiceIndex) => ({
        key: getPracticeKey(
          dimensionIndex,
          moduleIndex,
          practiceIndex,
          practice.id
        ),
        dimension,
        module,
        practice,
      }))
    )
  );
}

export function getPracticeKey(
  dimensionIndex: number,
  moduleIndex: number,
  practiceIndex: number,
  practiceId?: number
) {
  return practiceId
    ? `practice-${practiceId}`
    : `practice-${dimensionIndex}-${moduleIndex}-${practiceIndex}`;
}

export function getModuleKey(
  dimensionIndex: number,
  moduleIndex: number,
  moduleCode?: string
) {
  // Module codes are only unique within a dimension. The contents menu spans
  // every dimension, so include the location even when a code is available.
  return moduleCode?.trim()
    ? `module-${dimensionIndex}-${moduleIndex}-${moduleCode.trim().toLocaleLowerCase()}`
    : `module-${dimensionIndex}-${moduleIndex}`;
}

export function getModulePracticeSteps(
  practiceSteps: AssessmentPracticeStep[],
  activePractice: AssessmentPracticeStep | null
) {
  if (!activePractice) return [];
  return practiceSteps.filter(
    (step) =>
      step.dimension === activePractice.dimension &&
      step.module === activePractice.module
  );
}

export function getNextPracticeInModule(
  modulePracticeSteps: AssessmentPracticeStep[],
  activePracticeKey: string
) {
  const activeIndex = modulePracticeSteps.findIndex(
    (step) => step.key === activePracticeKey
  );
  return activeIndex >= 0 ? modulePracticeSteps[activeIndex + 1] ?? null : null;
}

export function buildAssessmentOverviewHref(
  context: AssessmentRouteContext | null
) {
  return replaceAssessmentPathContext(ASSESSMENT_ROOT, context);
}

export function buildAssessmentPracticeHref(
  step: AssessmentPracticeStep,
  context: AssessmentRouteContext | null
) {
  const dimensionCode = requireRouteCode(
    step.dimension.id,
    "dimension"
  );
  const moduleCode = requireRouteCode(step.module.code, "module");
  const practiceCode = requireRouteCode(step.practice.code, "practice");
  const path = `${ASSESSMENT_ROOT}/${encodeURIComponent(
    dimensionCode
  )}/${encodeURIComponent(moduleCode)}/${encodeURIComponent(practiceCode)}`;

  return replaceAssessmentPathContext(path, context);
}

export function buildAssessmentModuleHref(
  dimension: Dimension,
  module: Module,
  context: AssessmentRouteContext | null
) {
  const dimensionCode = requireRouteCode(dimension.id, "dimension");
  const moduleCode = requireRouteCode(module.code, "module");
  const path = `${ASSESSMENT_ROOT}/${encodeURIComponent(
    dimensionCode
  )}/${encodeURIComponent(moduleCode)}`;

  return replaceAssessmentPathContext(path, context);
}

export function buildAssessmentParentHref(
  maturityModel: MaturityModel,
  pathname: string,
  context: AssessmentRouteContext | null
) {
  const practiceLocation = resolveAssessmentPracticeLocation(
    maturityModel,
    pathname
  );
  if (practiceLocation) {
    return buildAssessmentModuleHref(
      practiceLocation.step.dimension,
      practiceLocation.step.module,
      context
    );
  }

  if (resolveAssessmentModuleLocation(maturityModel, pathname)) {
    return buildAssessmentOverviewHref(context);
  }

  return null;
}

export function replaceAssessmentPathContext(
  pathname: string,
  context: AssessmentRouteContext | null
) {
  pathname = assessmentPathname(pathname);
  if (context?.mode === "evaluation" && !pathname.startsWith("/curator/")) pathname = `/curator${pathname}`;
  const search = new URLSearchParams();
  if (context?.draftId && Number.isSafeInteger(context.draftId) && context.draftId > 0) {
    search.set("draftId", String(context.draftId));
  }
  if (context?.campaignId) {
    search.set("campaignId", context.campaignId);
  }

  if (context?.assignmentId) search.set("assignmentId", String(context.assignmentId));
  if (context?.mode === "evaluation") search.set("mode", "evaluation");
  if (context?.tab) search.set("tab", context.tab);
  if (context?.step === "submission-review" && pathname === ASSESSMENT_ROOT) search.set("step", context.step);
  const query = search.toString();
  return query ? `${pathname}?${query}` : pathname;
}

export function readAssessmentRouteContext(
  search: string,
  pathname?: string
): AssessmentRouteContext | null {
  const params = new URLSearchParams(search);
  if (params.has("modelId")) return null;

  const tabValue = params.get("tab");
  const tab = ["overview", "team", "review", "results", "logs", "evaluation"].includes(tabValue || "") ? tabValue as AssessmentRouteContext["tab"] : undefined;
  const evaluationMode = pathname
    ? /^\/curator\/assessment(?:\/|$)/.test(assessmentPathname(pathname))
    : params.get("mode") === "evaluation";
  const tabContext = { ...(tab ? { tab } : {}), ...(evaluationMode ? { mode: "evaluation" as const } : {}),
    ...(!evaluationMode && params.get("step") === "submission-review" ? { step: "submission-review" as const } : {}) };
  const campaignId = params.get("campaignId")?.trim();
  const exactDraftId = readPositiveInteger(params.get("draftId"));
  if (campaignId && /^[1-9][0-9]*$/.test(campaignId)) {
    const assignmentId = readPositiveInteger(params.get("assignmentId"));
    return { campaignId, ...(assignmentId ? { assignmentId } : {}), ...(exactDraftId ? { draftId: exactDraftId } : {}), ...tabContext };
  }

  const draftId = readPositiveInteger(params.get("draftId"));
  return draftId ? { draftId, ...tabContext } : null;
}

export function isAssessmentPracticePath(pathname: string) {
  return parsePracticeSegments(pathname) !== null;
}

export function isAssessmentModulePath(pathname: string) {
  return parseModuleSegments(pathname) !== null;
}

export function resolveAssessmentModuleLocation(
  maturityModel: MaturityModel,
  pathname: string
): ResolvedAssessmentModule | null {
  const segments = parseModuleSegments(pathname);
  if (!segments) return null;

  const dimensionIndex = maturityModel.dimensions.findIndex(
    (dimension) => normalizedCode(dimension.id) === normalizedCode(segments[0])
  );
  const dimension = maturityModel.dimensions[dimensionIndex];
  if (!dimension) return null;

  const moduleIndex = dimension.modules.findIndex(
    (module) => normalizedCode(module.code) === normalizedCode(segments[1])
  );
  const maturityModule = dimension.modules[moduleIndex];
  if (!maturityModule || maturityModule.visible === false) return null;

  return {
    key: getModuleKey(dimensionIndex, moduleIndex, maturityModule.code),
    dimension,
    module: maturityModule,
    dimensionIndex,
    moduleIndex,
    canonicalPath: (assessmentPathname(pathname).startsWith("/curator/") ? "/curator" : "") + buildAssessmentModuleHref(
      dimension,
      maturityModule,
      null
    ),
  };
}

export function resolveAssessmentPracticeLocation(
  maturityModel: MaturityModel,
  pathname: string
): ResolvedAssessmentPractice | null {
  const segments = parsePracticeSegments(pathname);
  if (!segments) return null;

  const dimensionIndex = maturityModel.dimensions.findIndex(
    (dimension) => normalizedCode(dimension.id) === normalizedCode(segments[0])
  );
  const dimension = maturityModel.dimensions[dimensionIndex];
  if (!dimension) return null;

  const moduleIndex = dimension.modules.findIndex(
    (module) => normalizedCode(module.code) === normalizedCode(segments[1])
  );
  const maturityModule = dimension.modules[moduleIndex];
  if (!maturityModule || maturityModule.visible === false) return null;

  const practiceIndex = maturityModule.practices.findIndex(
    (practice) => normalizedCode(practice.code) === normalizedCode(segments[2])
  );
  const practice = maturityModule.practices[practiceIndex];
  if (!practice) return null;

  const step = {
    key: getPracticeKey(
      dimensionIndex,
      moduleIndex,
      practiceIndex,
      practice.id
    ),
    dimension,
    module: maturityModule,
    practice,
  };

  return {
    step,
    dimensionIndex,
    moduleIndex,
    practiceIndex,
    canonicalPath: (assessmentPathname(pathname).startsWith("/curator/") ? "/curator" : "") + buildAssessmentPracticeHref(step, null),
  };
}

function parsePracticeSegments(pathname: string) {
  const segments = assessmentPathname(pathname).replace(/^\/curator(?=\/)/, "").split("/").filter(Boolean);
  if (
    segments.length !== 4 ||
    segments[0].toLocaleLowerCase() !== "assessment"
  ) {
    return null;
  }

  try {
    return segments.slice(1).map((segment) => decodeURIComponent(segment));
  } catch {
    return null;
  }
}

function parseModuleSegments(pathname: string) {
  const segments = assessmentPathname(pathname).replace(/^\/curator(?=\/)/, "").split("/").filter(Boolean);
  if (
    segments.length !== 3 ||
    segments[0].toLocaleLowerCase() !== "assessment"
  ) {
    return null;
  }

  try {
    return segments.slice(1).map((segment) => decodeURIComponent(segment));
  } catch {
    return null;
  }
}

function normalizedCode(value: string | undefined) {
  return value?.trim().toLocaleLowerCase() ?? "";
}

function requireRouteCode(value: string | undefined, level: string) {
  const code = value?.trim();
  if (!code) {
    throw new Error(`Cannot build assessment route without a ${level} code.`);
  }
  return code;
}

function readPositiveInteger(value: string | null) {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

/** Browser history carries the deployment base path; Next navigation does not. */
export function assessmentPathname(pathname: string) {
  return pathname === APP_BASE_PATH || pathname.startsWith(`${APP_BASE_PATH}/`)
    ? pathname.slice(APP_BASE_PATH.length) || "/"
    : pathname;
}
