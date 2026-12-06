import type { AssessmentTranslator } from "@/app/assessment/assessmentMessages";
import type { TourPlacement } from "@/components/guided-tour/guidedTourGeometry";

export const ASSESSMENT_TOUR_VERSION = 1;

export const ASSESSMENT_TOUR_KEYS = {
  dashboard: "assessment-dashboard",
  module: "assessment-module",
  questions: "assessment-questions",
} as const;

export type AssessmentTourView = keyof typeof ASSESSMENT_TOUR_KEYS;

export const ASSESSMENT_TOUR_IDENTITIES = {
  dashboard: {
    key: ASSESSMENT_TOUR_KEYS.dashboard,
    version: ASSESSMENT_TOUR_VERSION,
  },
  module: {
    key: ASSESSMENT_TOUR_KEYS.module,
    version: ASSESSMENT_TOUR_VERSION,
  },
  questions: {
    key: ASSESSMENT_TOUR_KEYS.questions,
    version: ASSESSMENT_TOUR_VERSION,
  },
} as const;

export const ASSESSMENT_TOUR_TARGETS = {
  dashboard: {
    dimensions: "assessment-dashboard-dimensions",
    progress: "assessment-dashboard-progress",
    autosave: "assessment-dashboard-autosave",
    journey: "assessment-dashboard-journey",
    leave: "assessment-dashboard-leave",
  },
  module: {
    overview: "assessment-module-overview",
    path: "assessment-module-path",
    navigation: "assessment-navigation",
  },
  questions: {
    question: "assessment-question-card",
    requirements: "assessment-question-requirements",
    actions: "assessment-question-actions",
    guidance: "assessment-question-guidance",
  },
} as const;

export interface AssessmentTourStep {
  id: string;
  target: string;
  title: string;
  description: string;
  placement: TourPlacement;
}

export interface AssessmentDashboardTourOptions {
  isCampaign: boolean;
  completed?: boolean;
  changesRequested?: boolean;
  savingOnLeave?: boolean;
  showAutosave?: boolean;
  showJourney?: boolean;
}

export function buildAssessmentDashboardTourSteps(ta: AssessmentTranslator, {
  isCampaign,
  completed = false,
  changesRequested = false,
  savingOnLeave = true,
  showAutosave = true,
  showJourney = true,
}: AssessmentDashboardTourOptions): AssessmentTourStep[] {
  const steps: AssessmentTourStep[] = [
    {
      id: "dimensions",
      target: ASSESSMENT_TOUR_TARGETS.dashboard.dimensions,
      title: ta("tourDimensionsTitle"),
      description:
        ta("tourDimensionsBody"),
      placement: "right",
    },
    {
      id: "progress",
      target: ASSESSMENT_TOUR_TARGETS.dashboard.progress,
      title: ta("tourProgressTitle"),
      description:
        ta("tourProgressBody"),
      placement: "left",
    },
  ];

  if (showAutosave) {
    steps.push({
      id: "autosave",
      target: ASSESSMENT_TOUR_TARGETS.dashboard.autosave,
      title: ta("tourAutosaveTitle"),
      description:
        ta("tourAutosaveBody"),
      placement: "bottom",
    });
  }

  if (showJourney) {
    steps.push({
      id: "journey",
      target: ASSESSMENT_TOUR_TARGETS.dashboard.journey,
      title: ta("tourJourneyTitle"),
      description:
        ta("tourJourneyBody"),
      placement: "top",
    });
  }

  steps.push({
    id: "leave",
    target: ASSESSMENT_TOUR_TARGETS.dashboard.leave,
    title: isCampaign
      ? completed
        ? ta("tourSafeLeave")
        : ta("tourLeaveSaved")
      : completed || changesRequested
        ? ta("tourReturn")
        : ta("tourContinue"),
    description: isCampaign
      ? completed
        ? ta("tourCampaignComplete")
        : ta("tourCampaignSave")
      : completed
        ? ta("tourCompleteReturn")
        : changesRequested
          ? ta("tourCorrectionsReturn")
          : savingOnLeave
            ? ta("tourSaveReturn")
            : ta("tourSubmittedReturn"),
    placement: "bottom",
  });

  return steps;
}

export function buildAssessmentModuleTourSteps(ta: AssessmentTranslator) { return [
  {
    id: "module-overview",
    target: ASSESSMENT_TOUR_TARGETS.module.overview,
    title: ta("tourModuleTitle"),
    description:
      ta("tourModuleBody"),
    placement: "left",
  },
  {
    id: "assessment-path",
    target: ASSESSMENT_TOUR_TARGETS.module.path,
    title: ta("tourLocationTitle"),
    description:
      ta("tourLocationBody"),
    placement: "bottom",
  },
  {
    id: "navigation",
    target: ASSESSMENT_TOUR_TARGETS.module.navigation,
    title: ta("tourNavigationTitle"),
    description:
      ta("tourNavigationBody"),
    placement: "right",
  },
] as const satisfies readonly AssessmentTourStep[]; }

export interface AssessmentQuestionTourCandidate {
  /** False when the card will not be rendered, for example when its question has no ID. */
  rendered?: boolean;
  disabled: boolean;
  required: boolean;
  hasGuidance: boolean;
  canClear: boolean;
}

export interface AssessmentQuestionTourTargetIndexes {
  question: number | null;
  requirements: number | null;
  actions: number | null;
  guidance: number | null;
}

export function selectAssessmentQuestionTourTargetIndexes(
  candidates: readonly AssessmentQuestionTourCandidate[]
): AssessmentQuestionTourTargetIndexes {
  const rendered = candidates
    .map((candidate, index) => ({ candidate, index }))
    .filter(({ candidate }) => candidate.rendered !== false);
  const enabled = rendered.filter(({ candidate }) => !candidate.disabled);
  const primary = enabled[0]?.index ?? rendered[0]?.index ?? null;

  if (primary === null) {
    return {
      question: null,
      requirements: null,
      actions: null,
      guidance: null,
    };
  }

  const findIndex = (
    entries: typeof rendered,
    predicate: (candidate: AssessmentQuestionTourCandidate) => boolean
  ) => entries.find(({ candidate }) => predicate(candidate))?.index;

  const requirements = findIndex(enabled, (candidate) => candidate.required) ?? primary;
  const actions =
    findIndex(enabled, (candidate) => candidate.canClear) ?? primary;
  const guidance =
    findIndex(enabled, (candidate) => candidate.hasGuidance) ??
    findIndex(rendered, (candidate) => candidate.hasGuidance) ??
    primary;

  return {
    question: primary,
    requirements,
    actions,
    guidance,
  };
}

export interface AssessmentQuestionTourOptions {
  isCampaign: boolean;
  assistantEnabled?: boolean;
}

export function buildAssessmentQuestionTourSteps(ta: AssessmentTranslator, {
  isCampaign,
  assistantEnabled = !isCampaign,
}: AssessmentQuestionTourOptions): readonly AssessmentTourStep[] {
  const canUseAssistant = assistantEnabled && !isCampaign;

  return [
    {
      id: "question",
      target: ASSESSMENT_TOUR_TARGETS.questions.question,
      title: ta("tourQuestionTitle"),
      description:
        ta("tourQuestionBody"),
      placement: "left",
    },
    {
      id: "requirements",
      target: ASSESSMENT_TOUR_TARGETS.questions.requirements,
      title: ta("tourRequiredTitle"),
      description:
        ta("tourRequiredBody"),
      placement: "right",
    },
    {
      id: "actions",
      target: ASSESSMENT_TOUR_TARGETS.questions.actions,
      title: canUseAssistant ? ta("tourActionsAssistantTitle") : ta("tourActionsTitle"),
      description: canUseAssistant
        ? ta("tourActionsAssistantBody")
        : ta("tourActionsBody"),
      placement: "left",
    },
    {
      id: "guidance",
      target: ASSESSMENT_TOUR_TARGETS.questions.guidance,
      title: ta("tourGuidanceTitle"),
      description:
        ta("tourGuidanceBody"),
      placement: "left",
    },
  ];
}

export interface AssessmentQuestionTourModel {
  steps: readonly AssessmentTourStep[];
  targetIndexes: AssessmentQuestionTourTargetIndexes;
}

export function buildAssessmentQuestionTour(ta: AssessmentTranslator,
  candidates: readonly AssessmentQuestionTourCandidate[],
  options: AssessmentQuestionTourOptions
): AssessmentQuestionTourModel {
  const targetIndexes = selectAssessmentQuestionTourTargetIndexes(candidates);

  return {
    targetIndexes,
    steps:
      targetIndexes.question === null
        ? []
        : buildAssessmentQuestionTourSteps(ta, options),
  };
}

export interface AssessmentTourInvitationContent {
  title: string;
  description: string;
}

export interface AssessmentTourInvitationContentOptions {
  completed?: boolean;
  changesRequested?: boolean;
  assistantEnabled?: boolean;
}

export function getAssessmentTourInvitationContent(ta: AssessmentTranslator,
  view: AssessmentTourView,
  {
    completed = false,
    changesRequested = false,
    assistantEnabled = true,
  }: AssessmentTourInvitationContentOptions = {}
): AssessmentTourInvitationContent {
  if (view === "module") {
    return {
      title: ta("tourModuleInvite"),
      description:
        ta("tourModuleInviteBody"),
    };
  }

  if (view === "questions") {
    return {
      title: ta("tourQuestionsInvite"),
      description: assistantEnabled
        ? ta("tourQuestionsInviteAssistant")
        : ta("tourQuestionsInviteBody"),
    };
  }

  if (completed) {
    return {
      title: ta("tourAssessmentInvite"),
      description:
        ta("tourAssessmentFinal"),
    };
  }

  if (changesRequested) {
    return {
      title: ta("tourAssessmentInvite"),
      description:
        ta("tourAssessmentCorrections"),
    };
  }

  return {
    title: ta("tourAssessmentInvite"),
    description:
      ta("tourAssessmentBody"),
  };
}

export type AssessmentTourViewer =
  | {
      kind: "authenticated";
      enabled: boolean;
      completedTours: Readonly<Record<string, number>>;
      dismissedPrompts: Readonly<Record<string, number>>;
    }
  | { kind: "campaign"; enabled?: boolean }
  | null;

export interface AssessmentTourInvitationInput {
  view: AssessmentTourView | null;
  viewer: AssessmentTourViewer;
  loading: boolean;
  error?: string | null;
  viewReady: boolean;
  tourAvailable: boolean;
  obstructionOpen: boolean;
  alreadyOffered: boolean;
}

export function shouldOfferAssessmentTour({
  view,
  viewer,
  loading,
  error,
  viewReady,
  tourAvailable,
  obstructionOpen,
  alreadyOffered,
}: AssessmentTourInvitationInput) {
  if (
    !view ||
    !viewer ||
    loading ||
    Boolean(error) ||
    !viewReady ||
    !tourAvailable ||
    obstructionOpen ||
    alreadyOffered
  ) {
    return false;
  }

  if (viewer.kind === "campaign") return viewer.enabled !== false;

  const identity = ASSESSMENT_TOUR_IDENTITIES[view];
  return (
    viewer.enabled &&
    (viewer.completedTours[identity.key] ?? 0) < identity.version &&
    (viewer.dismissedPrompts[identity.key] ?? 0) < identity.version
  );
}
