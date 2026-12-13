"use client";
import AssessmentCampaignContext from "@/components/assessment/AssessmentCampaignContext";
import { canEditModule, type SubmissionReview } from "./sharedAssessments";
import { buildSubmissionReview } from "./assessmentSubmissionReview";
import { formatAssessmentTimestamp } from "@/app/assessment/assessmentDates";
import { useFormatter } from "next-intl";

import { requestErrorKey, type RequestIssue } from "@/i18n/requestError";
import { useTranslations } from "next-intl";
import type { AssessmentTranslator } from "./assessmentMessages";

import type { QuestionResponseValue } from "@/components/assessment/question-card";

import apiClient from "@/api/axios";
import {
  AssessmentData,
  AssessmentEvidenceInputItem,
  AssessmentResponse,
  CampaignAssessmentSession,
  Dimension,
  MaturityModel,
  Module,
} from "@/api/types";
import { TopNavbar } from "@/components";
import GuidedTour from "@/components/guided-tour/GuidedTour";
import TourInvitation from "@/components/guided-tour/TourInvitation";
import { Button } from "@/components/ui/button";
import { ACCESS_TOKEN_STORAGE_KEY } from "@/config/authStorage";
import { useAuth } from "@/context";
import useFreshnessRefresh from "@/hooks/useFreshnessRefresh";
import { visibleAssessmentModel } from "@/lib/moduleVisibility";
import { CircleHelp } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AssessmentDashboardTab } from "./AssessmentDashboard";
import AssessmentDashboard from "./AssessmentDashboard";
import AssessmentModuleOverview from "./AssessmentModuleOverview";
import AssessmentContents from "./AssessmentContents";
import {
  AssessmentNavigationModule,
  AssessmentNavigationPractice,
  type AssessmentNavigationGroup,
} from "./AssessmentNavigationMenu";
import AssessmentProfilingDialog from "./AssessmentProfilingDialog";
import AssessmentSaveIndicator from "./AssessmentSaveIndicator";
import AssessmentStep,{ AssessmentPracticeStep } from "./AssessmentStep";
import AssessmentTeamTab from "./AssessmentTeamTab";
import AssessmentTopBar, { AssessmentBarButton, AssessmentReadingBadge } from "./AssessmentTopBar";
import ReviewStep from "./ReviewStep";
import SharedAssessmentPanel from "./SharedAssessmentPanel";
import { findContinuePractice, formatAssessmentTitle } from "./assessmentDashboard";
import {
  AssessmentEvidenceByField,
  buildEvidencePayload,
  evidenceToday,
  getPracticeEvidenceField,
  hydrateEvidenceByField,
  validateEvidenceForSave,
} from "./assessmentEvidence";
import {
  getAssessmentCompletionWarnings,
  getAssessmentPracticeProgress,
  getFieldName,
  isAnswered,
  isDependentQuestionDisabled,
  isPracticeRequiredComplete,
  pruneDisabledQuestionData,
  sumAssessmentCompletionIssues,
} from "./assessmentFlowUtils";
import { getModulePrerequisiteStates } from "./assessmentModulePrerequisites";
import { hasTargetProfile } from "./assessmentProfile";
import {
  collectQuestionResponses,
  hydrateQuestionResponses,
} from "./assessmentQuestionResponses";
import {
  getAssessmentReviewCounts,
  getPracticeReviewCounts,
  isEditableReviewStatus,
} from "./assessmentReviewFeedback";
import {
  AssessmentRouteContext,
  buildAssessmentModuleHref,
  buildAssessmentOverviewHref,
  buildAssessmentParentHref,
  buildAssessmentPracticeHref,
  buildPracticeSteps,
  getModuleKey,
  isAssessmentModulePath,
  isAssessmentPracticePath,
  readAssessmentRouteContext,
  assessmentPathname,
  replaceAssessmentPathContext,
  resolveAssessmentModuleLocation,
  resolveAssessmentPracticeLocation,
} from "./assessmentRoutes";
import { buildAssessmentPresence, buildLiveEditors, getModuleAnswerers } from "./assessmentWorkspace";
import {
  ASSESSMENT_TOUR_IDENTITIES,
  buildAssessmentDashboardTourSteps,
  buildAssessmentModuleTourSteps,
  buildAssessmentQuestionTour,
  getAssessmentTourInvitationContent,
  shouldOfferAssessmentTour,
  type AssessmentTourStep,
  type AssessmentTourView,
  type AssessmentTourViewer,
} from "./assessmentTour";
import EvaluationNavigation from "./evaluation/EvaluationNavigation";
import EvaluationPanel from "./evaluation/EvaluationPanel";
import { assessmentCapabilities, reviewNeedsAttention } from "./evaluation/evaluationState";
import useEvaluation from "./evaluation/useEvaluation";
import { hasEvidenceContentChanges } from "./evidenceReferences";
import useAssessmentAutosave from "./useAssessmentAutosave";
import useSharedAssessment from "./useSharedAssessment";

type ReviewOrigin = "dashboard" | "assessment";

type ActiveAssessmentTour = {
  view: AssessmentTourView;
  pathname: string;
};

export default function AssessmentFlow() {
  const format = useFormatter();
  const ta = useTranslations("assessment");
  const nav = useTranslations("navigation");
  const errors = useTranslations("errors");
  const router = useRouter();
  const pathname = usePathname();
  const isAssessmentRoot = pathname === "/assessment" || pathname === "/curator/assessment";
  const searchParams = useSearchParams();
  const reviewNavigation = useRef("");
  reviewNavigation.current = `${pathname}?${searchParams.toString()}`;
  const { user, handleLogout, completeHelpTour, dismissHelpTourPrompt } = useAuth();
  const [assessmentStep, setAssessmentStep] = useState<
    "intro" | "dashboard" | "review"
  >("intro");
  const [evaluationFocus, setEvaluationFocus] = useState<{ responseKey: string } | null>(null);
  const [dashboardTab, setDashboardTab] =
    useState<AssessmentDashboardTab>("overview");
  const [reviewOrigin, setReviewOrigin] =
    useState<ReviewOrigin>("assessment");
  const [reviewReturnStep, setReviewReturnStep] =
    useState<AssessmentPracticeStep | null>(null);
  const [maturityModel, setMaturityModel] = useState<MaturityModel | null>(null);
  const [loadedAssessment, setLoadedAssessment] =
    useState<AssessmentResponse | null>(null);
  const [
    respondentUpdatedResponseKeys,
    setRespondentUpdatedResponseKeys,
  ] = useState<Set<string>>(new Set());
  const [routeContext, setRouteContext] =
    useState<AssessmentRouteContext | null>(null);
  const [profilingAnswers, setProfilingAnswers] = useState<Record<string, string>>({});
  const [profilingOpen, setProfilingOpen] = useState(false);
  const [referenceDate, setReferenceDate] = useState(evidenceToday);
  const [freshnessErrorIssue, setFreshnessError] = useState<RequestIssue | null>(null);
  const freshnessError = freshnessErrorIssue ? errors(freshnessErrorIssue.key, freshnessErrorIssue.values) : null;
  const [formData, setFormData] = useState<AssessmentData>({});
  const [evidenceFiles, setEvidenceFiles] = useState<AssessmentEvidenceByField>(
    new Map()
  );
  const [isPreparingReview, setIsPreparingReview] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionReview, setSubmissionReview] = useState<SubmissionReview | null>(null);
  const [reviewStale, setReviewStale] = useState(false);
  const [reviewEditors, setReviewEditors] = useState<SubmissionReview["activeEditors"]>([]);
  const [editorsAcknowledged, setEditorsAcknowledged] = useState(false);
  const reviewBusy = useRef(false);
  const submissionBusy = useRef(false);
  const reviewLoadAttempt = useRef<string | null>(null);
  const [departedPracticeKeys, setDepartedPracticeKeys] = useState<ReadonlySet<string>>(new Set());
  const previousPracticeKey = useRef<string | null>(null);
  const [reviewErrorIssue, setReviewError] = useState<RequestIssue | null>(null);
  const reviewError = reviewErrorIssue ? errors(reviewErrorIssue.key, reviewErrorIssue.values) : null;
  const [isSavingAndLeaving, setIsSavingAndLeaving] = useState(false);
  const [contentsOpen, setContentsOpen] = useState(false);
  const [isLoadingDraft, setIsLoadingDraft] = useState(true);
  const [draftLoadErrorIssue, setDraftLoadError] = useState<RequestIssue | null>(null);
  const draftLoadError = draftLoadErrorIssue ? errors(draftLoadErrorIssue.key, draftLoadErrorIssue.values) : null;
  const [changeRevision, setChangeRevision] = useState(0);
  const [evidenceRevision, setEvidenceRevision] = useState(0);
  const [activeTour, setActiveTour] =
    useState<ActiveAssessmentTour | null>(null);
  const [requestedTour, setRequestedTour] =
    useState<AssessmentTourView | null>(null);
  const [tourInvitationView, setTourInvitationView] =
    useState<AssessmentTourView | null>(null);
  const tourInvitationOfferedRef = useRef(new Set<AssessmentTourView>());

  const practiceSteps = useMemo(
    () => buildPracticeSteps(maturityModel),
    [maturityModel]
  );
  const changesRequested =
    loadedAssessment?.status === "CHANGES_REQUESTED";
  const campaignId = routeContext?.campaignId ?? (loadedAssessment?.campaignId ? String(loadedAssessment.campaignId) : null);
  const completedAssessment =
    loadedAssessment?.status === "COMPLETED" ||
    Boolean(loadedAssessment?.isCompleted);
  const capabilities = assessmentCapabilities(loadedAssessment, user, campaignId, pathname.startsWith("/curator/assessment"));
  useEffect(() => {
    if (!loadedAssessment?.campaignEndsAt || loadedAssessment.status !== "DRAFT") return;
    const endsAt = Date.parse(loadedAssessment.campaignEndsAt);
    const timeout = setInterval(() => {
      if (Date.now() < endsAt) return;
      setLoadedAssessment(current => current ? { ...current, permissions: current.permissions ? { ...current.permissions, canEditResponses: false, canSubmit: false } : current.permissions } : current);
      clearInterval(timeout);
    }, 1000);
    return () => clearInterval(timeout);
  }, [loadedAssessment?.campaignEndsAt, loadedAssessment?.status]);
  const evaluation = useEvaluation(loadedAssessment, maturityModel, capabilities.canEvaluate, capabilities.canEditEvaluation);
  const hasTeamTab = Boolean(loadedAssessment && !capabilities.canEvaluate && true);
  const visibleDashboardTab = dashboardTab === "evaluation" && !capabilities.canEvaluate || dashboardTab === "team" && !hasTeamTab ? "overview" : dashboardTab;
  useEffect(() => {
    const context = readAssessmentRouteContext(searchParams.toString(), pathname);
    if (context) {
      setRouteContext(current => ({ ...context, draftId: context.draftId ?? current?.draftId }));
      setDashboardTab(context.tab || (loadedAssessment?.isCompleted ? "results" : "overview"));
      if (isAssessmentRoot && context.step === "submission-review") setAssessmentStep("review");
      else if (!isLoadingDraft) {
        setAssessmentStep("dashboard");
        setSubmissionReview(null); reviewLoadAttempt.current = null;
      }
    }
  }, [searchParams, pathname, loadedAssessment?.isCompleted, isAssessmentRoot, isLoadingDraft]);

  const reviewCounts = useMemo(
    () =>
      getAssessmentReviewCounts(
        loadedAssessment?.questionEvaluations,
        respondentUpdatedResponseKeys
      ),
    [loadedAssessment?.questionEvaluations, respondentUpdatedResponseKeys]
  );
  const acceptedResponseKeys = useMemo(
    () =>
      new Set(
        Object.values(loadedAssessment?.questionEvaluations || {})
          .filter(
            (evaluation) => evaluation.validationStatus === "ACCEPTED"
          )
          .map((evaluation) => evaluation.responseKey)
      ),
    [loadedAssessment?.questionEvaluations]
  );

  const activePracticeLocation = useMemo(
    () =>
      maturityModel
        ? resolveAssessmentPracticeLocation(maturityModel, pathname)
        : null,
    [maturityModel, pathname]
  );
  const activePracticeStep = activePracticeLocation?.step ?? null;
  useEffect(() => setContentsOpen(false), [pathname]);
  const sharedFlushRef = useRef<() => Promise<boolean>>(async () => true);
  const sharedDirtyRef = useRef(false);
  const sharedCleanRef = useRef<() => void>(() => {});
  const [profilingRevision, setProfilingRevision] = useState(0);
  const refreshSharedSnapshot = useCallback((snapshot: AssessmentResponse, preservePracticeId?: number) => {
    setLoadedAssessment(snapshot);
    if (!profilingOpen) { setProfilingAnswers(snapshot.profiling?.answers ?? {}); setReferenceDate(snapshot.referenceDate || evidenceToday()); }
    const protectedStep = practiceSteps.find(s => s.practice.id === preservePracticeId);
    const protectedFields = new Set(protectedStep?.practice.questions.flatMap(q => [getFieldName(protectedStep, q), `${getFieldName(protectedStep, q)}_justification`]) ?? []);
    setFormData(current => {
      const next = hydrateQuestionResponses(snapshot.questionEvaluations);
      for (const field of protectedFields) {
        if (field in current) next[field] = current[field]; else delete next[field];
      }
      return next;
    });
    setEvidenceFiles(current => {
      const fresh = hydrateEvidenceByField(snapshot.evidence, practiceSteps);
      if (preservePracticeId) { const field = getPracticeEvidenceField(preservePracticeId); fresh.set(field, current.get(field) ?? []); }
      return fresh;
    });
    setRespondentUpdatedResponseKeys(current => new Set([
      ...Object.values(snapshot.questionEvaluations || {}).filter(q => q.respondentUpdated).map(q => q.responseKey),
      ...[...current].filter(key => protectedFields.has(key)),
    ]));
    if (!preservePracticeId) sharedCleanRef.current();
  }, [practiceSteps, profilingOpen]);
  const sharedEditablePracticeId = !isPreparingReview && assessmentStep !== "review" && loadedAssessment && capabilities.canEditResponses && activePracticeStep &&
    canEditModule(loadedAssessment,activePracticeStep.module.id) ? activePracticeStep.practice.id : undefined;
  const shared = useSharedAssessment({ assessment: loadedAssessment, activePracticeId: activePracticeStep?.practice.id,
    autoEditPracticeId: sharedEditablePracticeId, userId: user?.id,
    steps: practiceSteps, flush: () => sharedFlushRef.current(), hasUnsaved: () => sharedDirtyRef.current,
    onRefresh: refreshSharedSnapshot });
  const leaveForReview = shared.leave;
  const canChangeResponses = capabilities.canEditResponses && shared.canEditPractice;
  useEffect(() => {
    const currentKey = activePracticeStep?.key ?? null;
    const previousKey = previousPracticeKey.current;
    if (previousKey && previousKey !== currentKey) {
      setDepartedPracticeKeys(keys => new Set([...keys, previousKey]));
    }
    previousPracticeKey.current = currentKey;
  }, [activePracticeStep?.key]);
  const warningPracticeKeys = useMemo(() => {
    const keys = new Set(departedPracticeKeys);
    if (activePracticeStep) keys.delete(activePracticeStep.key);
    return keys;
  }, [departedPracticeKeys, activePracticeStep]);
  const activeModuleLocation = useMemo(
    () =>
      maturityModel
        ? resolveAssessmentModuleLocation(maturityModel, pathname)
        : null,
    [maturityModel, pathname]
  );
  const activeDimension =
    activePracticeStep?.dimension ?? activeModuleLocation?.dimension ?? null;
  const activeModule =
    activePracticeStep?.module ?? activeModuleLocation?.module ?? null;
  const activeDimensionIndex =
    activePracticeLocation?.dimensionIndex ??
    activeModuleLocation?.dimensionIndex ??
    -1;
  const activeModuleIndex =
    activePracticeLocation?.moduleIndex ??
    activeModuleLocation?.moduleIndex ??
    -1;
  const activeModuleKey =
    activeModule && activeDimensionIndex >= 0 && activeModuleIndex >= 0
      ? getModuleKey(
          activeDimensionIndex,
          activeModuleIndex,
          activeModule.code
        )
      : "";
  const modulePrerequisiteStates = useMemo(
    () => getModulePrerequisiteStates(maturityModel, practiceSteps, formData, evidenceFiles),
    [maturityModel, practiceSteps, formData, evidenceFiles]
  );
  const enforceNavigationPrerequisites = !capabilities.canEvaluate && capabilities.canEditResponses;
  const activeModuleLocked = enforceNavigationPrerequisites && Boolean(activeModule && modulePrerequisiteStates.get(activeModule)?.locked);
  const lockedPrerequisiteModules = [...modulePrerequisiteStates.entries()].filter(([module, state]) => module.visible !== false && state.locked);
  const modulePracticeSteps = useMemo(
    () =>
      activeDimension && activeModule
        ? practiceSteps.filter(
            (step) =>
              step.dimension === activeDimension &&
              step.module === activeModule
          )
        : [],
    [activeDimension, activeModule, practiceSteps]
  );
  const responseNavigationGroups = useMemo(
    () =>
      (maturityModel?.dimensions ?? []).map((dimension, dimensionIndex) => ({
        dimension,
        dimensionIndex,
        modules: buildDimensionNavigationModules(
          dimension,
          dimensionIndex,
          practiceSteps,
          formData,
          evidenceFiles,
          loadedAssessment?.questionEvaluations,
          respondentUpdatedResponseKeys,
          warningPracticeKeys
        ),
      })),
    [
      maturityModel,
      evidenceFiles,
      formData,
      practiceSteps,
      loadedAssessment?.questionEvaluations,
      respondentUpdatedResponseKeys,
      warningPracticeKeys,
    ]
  );
  const nextModule =
    activeDimension && activeModuleIndex >= 0
      ? activeDimension.modules[activeModuleIndex + 1] ?? null
      : null;

  const decorateNavigationModule = (module: AssessmentNavigationModule, maturityModule: Module): AssessmentNavigationModule => {
    const mine = loadedAssessment?.moduleAssignmentsEnabled ? canEditModule(loadedAssessment, maturityModule.id) : undefined;
    if (!capabilities.canEvaluate) {
      const state = modulePrerequisiteStates.get(maturityModule);
      return { ...module, mine, locked: enforceNavigationPrerequisites && (state?.locked ?? false), missingPrerequisites: state?.missingPrerequisites.map((item) => item.name) ?? [] };
    }
    const practices = module.practices.map(practice => {
      const step = practiceSteps.find(step => step.key === practice.key);
      const keys = new Set(step?.practice.questions.map(q => getFieldName(step, q)) || []);
      const questions = evaluation.questions.filter(q => keys.has(q.responseKey));
      const ready = questions.filter(q => !reviewNeedsAttention(q, evaluation.reviews[q.responseKey])).length;
      return { ...practice, reviewProgress: ta("readiness", { count: ready, total: questions.length }), answeredCount: ready, totalEnabledQuestions: questions.length,
        isRequiredComplete: ready === questions.length, isFullyAnswered: ready === questions.length,
        outstandingFlaggedCount: questions.filter(q => evaluation.reviews[q.responseKey]?.validationStatus === "FLAGGED").length };
    });
    const keys = new Set(practices.flatMap(practice => {
      const step = practiceSteps.find(step => step.key === practice.key);
      return step?.practice.questions.map(q => getFieldName(step, q)) || [];
    }));
    const questions = evaluation.questions.filter(q => keys.has(q.responseKey));
    const ready = questions.filter(q => !reviewNeedsAttention(q, evaluation.reviews[q.responseKey])).length;
    return { ...module, practices, reviewProgress: ta("readiness", { count: ready, total: questions.length }), answeredCount: ready, totalQuestions: questions.length,
      isRequiredComplete: ready === questions.length, isFullyAnswered: ready === questions.length,
      completedPracticeCount: practices.filter(p => p.isRequiredComplete).length,
      outstandingFlaggedCount: practices.reduce((sum, p) => sum + p.outstandingFlaggedCount, 0) };
  };
  // The whole assessment, for the contents menu; hidden modules are left out.
  const navigationGroups: AssessmentNavigationGroup[] = responseNavigationGroups.map(({ dimension, dimensionIndex, modules }) => ({
    key: `dimension-${dimensionIndex}`,
    name: dimension.name,
    modules: modules.flatMap((module, index) =>
      dimension.modules[index]?.visible === false ? [] : [decorateNavigationModule(module, dimension.modules[index])]),
  }));
  const navigationModules = navigationGroups[activeDimensionIndex]?.modules ?? [];

  const isPracticeWorkspace =
    !isLoadingDraft &&
    isAssessmentPracticePath(pathname) &&
    Boolean(activePracticeStep);
  const isModuleWorkspace =
    !isLoadingDraft &&
    isAssessmentModulePath(pathname) &&
    Boolean(activeModuleLocation);
  const isAssessmentWorkspace = isPracticeWorkspace || isModuleWorkspace;
  const isDashboardWorkspace =
    isAssessmentRoot &&
    assessmentStep === "dashboard" &&
    Boolean(maturityModel && loadedAssessment) &&
    !isLoadingDraft;
  const currentTourView: AssessmentTourView | null = capabilities.canEvaluate ? null : isDashboardWorkspace
    ? "dashboard"
    : isPracticeWorkspace
      ? "questions"
      : isModuleWorkspace
        ? "module"
        : null;

  const allRequiredItemsComplete =
    practiceSteps.length > 0 &&
    practiceSteps.every((step) =>
      isPracticeRequiredComplete(step, formData, evidenceFiles)
    );
  const canReviewAssessment =
    capabilities.canSubmit && allRequiredItemsComplete && lockedPrerequisiteModules.length === 0 &&
    (!changesRequested || reviewCounts.outstandingFlaggedCount === 0);
  const assessmentAutosaveAvailable =
    capabilities.canEditResponses && Boolean(shared.lease);
  // The dashboard's Next up bar: only while answering or making requested changes.
  const continueStep = useMemo(() => {
    if (!loadedAssessment || capabilities.canEvaluate || !capabilities.canEditResponses) return null;
    if (!changesRequested && (loadedAssessment.status !== "DRAFT" || allRequiredItemsComplete)) return null;
    return findContinuePractice(practiceSteps, {
      formData, evidenceByField: evidenceFiles, questionEvaluations: loadedAssessment.questionEvaluations,
      respondentUpdatedResponseKeys, changesRequested,
      moduleIds: new Set(practiceSteps.filter(step => canEditModule(loadedAssessment,step.module.id)).map(step => step.module.id!)),
      isLocked: step => enforceNavigationPrerequisites && Boolean(modulePrerequisiteStates.get(step.module)?.locked),
    });
  }, [loadedAssessment, capabilities.canEvaluate, capabilities.canEditResponses, changesRequested, allRequiredItemsComplete,
    practiceSteps, formData, evidenceFiles, respondentUpdatedResponseKeys, enforceNavigationPrerequisites, modulePrerequisiteStates]);

  const dashboardTourSteps = useMemo(
    () =>
      buildAssessmentDashboardTourSteps(ta, {
        isCampaign: Boolean(campaignId),
        completed: completedAssessment,
        changesRequested,
        savingOnLeave: assessmentAutosaveAvailable,
        // The dashboard shows saving only when it is in progress or fails.
        showAutosave: false,
        showJourney: Boolean(continueStep),
      }),
    [
      ta,
      assessmentAutosaveAvailable,
      campaignId,
      changesRequested,
      completedAssessment,
      continueStep,
    ]
  );
  const questionTourModel = useMemo(() => {
    const questions = activePracticeStep?.practice.questions ?? [];
    const candidates = questions.map((question) => {
      if (!question.id || !activePracticeStep) {
        return {
          rendered: false,
          disabled: false,
          required: Boolean(question.required),
          hasGuidance: Boolean(question.help?.trim()),
          canClear: false,
        };
      }

      const fieldName = getFieldName(activePracticeStep, question);
      const disabled = isDependentQuestionDisabled(
        activePracticeStep,
        question,
        formData
      );
      const validationStatus =
        loadedAssessment?.questionEvaluations?.[fieldName]
          ?.validationStatus;
      const hasContent = isAnswered(formData[fieldName]);

      return {
        rendered: true,
        disabled,
        required: Boolean(question.required),
        hasGuidance: Boolean(question.help?.trim()),
        canClear:
          hasContent &&
          !disabled &&
          validationStatus !== "ACCEPTED" &&
          validationStatus !== "ADJUSTED",
      };
    });

    return buildAssessmentQuestionTour(ta, candidates, {
      isCampaign: Boolean(campaignId),
      assistantEnabled: !campaignId,
    });
  }, [
    ta,
    activePracticeStep,
    campaignId,
    formData,
    loadedAssessment?.questionEvaluations,
  ]);
  const tourViewer = useMemo<AssessmentTourViewer>(() => {
    if (campaignId) return { kind: "campaign", enabled: user?.helpBalloonsEnabled !== false };
    if (!user) return null;

    return {
      kind: "authenticated",
      enabled: user.helpBalloonsEnabled !== false,
      completedTours: user.completedHelpTours ?? {},
      dismissedPrompts: user.dismissedHelpTourPrompts ?? {},
    };
  }, [campaignId, user]);

  const getTourSteps = useCallback(
    (view: AssessmentTourView): readonly AssessmentTourStep[] => {
      if (view === "dashboard") return dashboardTourSteps;
      if (view === "module") return buildAssessmentModuleTourSteps(ta);
      return questionTourModel.steps;
    },
    [dashboardTourSteps, questionTourModel.steps, ta]
  );
  const tourInvitationContent = tourInvitationView
    ? getAssessmentTourInvitationContent(ta, tourInvitationView, {
        completed: completedAssessment,
        changesRequested,
        assistantEnabled: !campaignId,
      })
    : null;

  const autosave = useAssessmentAutosave({
    saveSnapshot: shared.saveSnapshot,
    enabled:
      !isLoadingDraft &&
      !draftLoadError &&
      !isSubmitting &&
      assessmentAutosaveAvailable &&
      Boolean(maturityModel && routeContext?.draftId),
    draftId: routeContext?.draftId ?? null,
    maturityModelId: maturityModel?.id ?? null,
    referenceDate,
    profilingAnswers: !campaignId && maturityModel?.targetProfiles ? profilingAnswers : undefined,
    onSaved: saved => setLoadedAssessment(current => current?.id === saved.id ? {
      ...current, profiling: saved.profiling, targetProfile: saved.targetProfile, targetProfileComparison: saved.targetProfileComparison, referenceDate: saved.referenceDate, referenceDateInferred: saved.referenceDateInferred,
      questionEvaluations: saved.questionEvaluations, updatedAt: saved.updatedAt, permissions: saved.permissions,
      historicalEvidenceValidity: saved.historicalEvidenceValidity, currentEvidenceFreshness: saved.currentEvidenceFreshness,
    } : current),
    revision: changeRevision,
    evidenceRevision,
    formData,
    evidenceFiles,
    respondentUpdatedResponseKeys: Array.from(
      respondentUpdatedResponseKeys
    ),
    campaignId,
    buildResponses: (currentFormData) =>
      collectQuestionResponses(practiceSteps, currentFormData),
    setEvidenceFiles,
  });
  sharedFlushRef.current = autosave.flush;
  sharedDirtyRef.current = autosave.isDirty;
  sharedCleanRef.current = autosave.acceptPersistedSnapshot;

  const freshnessSnapshot = useRef({ id: loadedAssessment?.id, revision: changeRevision });
  freshnessSnapshot.current = { id: loadedAssessment?.id, revision: changeRevision };
  useFreshnessRefresh(async () => {
    const snapshot = freshnessSnapshot.current;
    if (!snapshot.id) return;
    try {
      const response = (await apiClient.get<AssessmentResponse>(`/api/v1/assessments/${snapshot.id}`)).data;
      if (freshnessSnapshot.current.id !== snapshot.id || freshnessSnapshot.current.revision !== snapshot.revision) return;
      setLoadedAssessment(current => current?.id === response.id ? { ...current,
        historicalEvidenceValidity: response.historicalEvidenceValidity, currentEvidenceFreshness: response.currentEvidenceFreshness,
      } : current);
      setFreshnessError(null);
    } catch { setFreshnessError({ key: "evidenceRefresh" }); }
  }, loadedAssessment?.currentEvidenceFreshness?.nextRefreshAt, Boolean(loadedAssessment) && !autosave.isDirty && !isSubmitting);

  useEffect(() => {
    const loadDraftIntoAssessment = (
      draft: AssessmentResponse,
      model: MaturityModel
    ) => {
      if (!model) return;

      model = visibleAssessmentModel(model);
      setMaturityModel(model);
      setLoadedAssessment(draft);
      setProfilingAnswers(draft.profiling?.answers ?? {});
      setProfilingOpen(Boolean(model.targetProfiles && !draft.profiling?.complete &&
        new URLSearchParams(window.location.search).get("profiling") === "setup"));
      setReferenceDate(draft.referenceDate || evidenceToday());
      setRespondentUpdatedResponseKeys(
        new Set(
          Object.values(draft.questionEvaluations || {})
            .filter((evaluation) => evaluation.respondentUpdated)
            .map((evaluation) => evaluation.responseKey)
        )
      );
      previousPracticeKey.current = null;
      setDepartedPracticeKeys(new Set());
      setFormData(hydrateQuestionResponses(draft.questionEvaluations));
      const restoredEvidence = hydrateEvidenceByField(
        draft.evidence,
        buildPracticeSteps(model)
      );
      setEvidenceFiles(restoredEvidence);
      setDraftLoadError(null);
      setReviewError(null);
      setDashboardTab(
        readAssessmentRouteContext(window.location.search, window.location.pathname)?.tab || (draft.status === "COMPLETED" || draft.isCompleted
          ? "results"
          : "overview")
      );
      setAssessmentStep(readAssessmentRouteContext(window.location.search, window.location.pathname)?.step === "submission-review" ? "review" : "dashboard");
    };

    const initialContext = readAssessmentRouteContext(
      window.location.search, window.location.pathname
    );
    if (!initialContext?.draftId && !initialContext?.campaignId) {
      const legacyModel = new URLSearchParams(window.location.search).get("modelId");
      router.replace(assessmentPathname(window.location.pathname).startsWith("/curator/") ? "/curator/evaluate" : legacyModel ? `/maturity-models?assessmentModelId=${encodeURIComponent(legacyModel)}` : "/assessments");
      return;
    }
    setRouteContext(initialContext);

    let active = true;
    const loadInitialAssessment = async () => {
      setIsLoadingDraft(true);
      setDraftLoadError(null);

      try {
        const draft = !initialContext.draftId && initialContext.campaignId
          ? (
              initialContext.assignmentId
                ? await apiClient.post<AssessmentResponse>(`/api/v1/campaign-assignments/${initialContext.assignmentId}/open`).then(r => ({ data: { assessment: r.data } }))
                : await apiClient.get<CampaignAssessmentSession>(`/api/v1/campaign-response/${initialContext.campaignId}`)
            ).data.assessment
          : (
              await apiClient.get<AssessmentResponse>(
                `/api/v1/assessments/${initialContext.draftId}`
              )
            ).data;

        if (initialContext.campaignId && String(draft.campaignId) !== initialContext.campaignId)
          throw new AssessmentLoadError({ key: "assessmentIdentity" });
        if (initialContext.assignmentId && draft.campaignParticipantId !== initialContext.assignmentId)
          throw new AssessmentLoadError({ key: "assessmentIdentity" });
        setRouteContext({ ...initialContext, draftId: draft.id, ...(draft.campaignParticipantId ? { assignmentId: draft.campaignParticipantId } : {}), ...(draft.campaignId ? { campaignId: String(draft.campaignId) } : {}) });

        if (
          (draft.status !== "DRAFT" &&
            draft.status !== "CHANGES_REQUESTED" &&
            draft.status !== "PENDING_REVIEW" &&
            draft.status !== "COMPLETED" &&
            !draft.isCompleted) ||
          !draft.maturityModelId
        ) {
          throw new AssessmentLoadError({ key: "assessmentUnavailable" });
        }

        const modelResponse = await apiClient.get<MaturityModel>(
          `/api/v1/maturity-model/${draft.maturityModelId}`
        );
        if (active) loadDraftIntoAssessment(draft, modelResponse.data);
      } catch (error) {
        console.error("Error loading initial assessment:", error);
        setDraftLoadError(
          initialContext.campaignId
            ? getApiErrorMessage(
                error,
                { key: "assessmentInvitation" }
              )
            : { key: "assessmentLoad" }
        );
      } finally {
        if (active) setIsLoadingDraft(false);
      }
    };

    void loadInitialAssessment();
    return () => { active = false; };
  }, [router]);

  useEffect(() => {
    if (isLoadingDraft || !maturityModel || isAssessmentRoot) return;

    if (completedAssessment && !capabilities.canEvaluate && (user || campaignId)) {
      router.replace(buildAssessmentOverviewHref(routeContext), {
        scroll: false,
      });
      return;
    }

    const resolvedWorkspaceLocation =
      activePracticeLocation ?? activeModuleLocation;
    const isWorkspacePath =
      isAssessmentPracticePath(pathname) || isAssessmentModulePath(pathname);

    if (!isWorkspacePath || !resolvedWorkspaceLocation) {
      router.replace(buildAssessmentOverviewHref(routeContext), {
        scroll: false,
      });
      return;
    }

    if (activePracticeLocation && activeModuleLocked && activeDimension && activeModule) {
      router.replace(buildAssessmentModuleHref(activeDimension, activeModule, routeContext), { scroll: false });
      return;
    }
    if (resolvedWorkspaceLocation.canonicalPath !== pathname) {
      router.replace(
        replaceAssessmentPathContext(
          resolvedWorkspaceLocation.canonicalPath,
          routeContext
        ),
        { scroll: false }
      );
    }
  }, [
    activeModuleLocation,
    activePracticeLocation,
    activeModuleLocked,
    activeDimension,
    activeModule,
    completedAssessment,
    capabilities.canEvaluate,
    user,
    campaignId,
    isLoadingDraft,
    maturityModel,
    pathname,
    isAssessmentRoot,
    routeContext,
    router,
  ]);

  useEffect(() => {
    if (!maturityModel) return;

    const handleHistoryNavigation = () => {
      setEvaluationFocus(null);
      const nextPathname = assessmentPathname(window.location.pathname);
      const nextContext = readAssessmentRouteContext(
        window.location.search, window.location.pathname
      );
      if (
        ((nextPathname === "/assessment" || nextPathname === "/curator/assessment") ||
          isAssessmentModulePath(nextPathname) ||
          isAssessmentPracticePath(nextPathname))
      ) {
        if (!nextContext) {
          router.replace(nextPathname.startsWith("/curator/") ? "/curator/evaluate" : "/assessment/setup");
          return;
        }
        if (
          !routeContext ||
          (nextContext.campaignId ? nextContext.campaignId !== routeContext.campaignId : nextContext.draftId !== routeContext.draftId)
        ) {
          window.location.reload();
          return;
        }

        const contextHref = replaceAssessmentPathContext(
          nextPathname,
          nextContext
        );
        if (`${nextPathname}${window.location.search}` !== contextHref) {
          router.replace(contextHref, { scroll: false });
        }
      }
    };

    window.addEventListener("popstate", handleHistoryNavigation);
    return () => window.removeEventListener("popstate", handleHistoryNavigation);
  }, [maturityModel, routeContext, router]);

  const markReviewedFieldsUpdated = (fields: ReadonlySet<string>) => {
    if (!changesRequested) return;

    setRespondentUpdatedResponseKeys((current) => {
      const next = new Set(current);
      fields.forEach((field) => {
        const evaluation =
          loadedAssessment?.questionEvaluations?.[field];
        if (isEditableReviewStatus(evaluation?.validationStatus)) {
          next.add(field);
        }
      });
      return next.size === current.size ? current : next;
    });
  };

  const isLockedResponseField = (field: string) => !capabilities.canEvaluate && practiceSteps.some((step) =>
    modulePrerequisiteStates.get(step.module)?.locked && step.practice.questions.some((question) =>
      field === getFieldName(step, question) || field === `${getFieldName(step, question)}_justification`));

  const handleInputChange = (field: string, value: QuestionResponseValue) => {
    if (!canChangeResponses || acceptedResponseKeys.has(field) || isLockedResponseField(field)) return;

    const { formData: nextFormData, removedFields } = pruneDisabledQuestionData(
      activePracticeStep ? [activePracticeStep] : [],
      {
        ...formData,
        [field]: value,
      }
    );
    const removedAcceptedField = Array.from(removedFields).find((removed) =>
      acceptedResponseKeys.has(removed)
    );
    if (removedAcceptedField) {
      setReviewError(
        { key: "acceptedAnswerLocked" }
      );
      return;
    }

    if (
      hasPopulatedDependentFields(removedFields, formData, evidenceFiles) &&
      !window.confirm(
        dependencyRemovalConfirmation(ta, removedFields, formData, evidenceFiles)
      )
    ) {
      return;
    }

    setReviewError(null);
    markReviewedFieldsUpdated(new Set([field, ...removedFields]));
    setFormData(nextFormData);
    setChangeRevision((current) => current + 1);
  };

  const handleEvidenceItemsChange = (
    field: string,
    items: AssessmentEvidenceInputItem[]
  ) => {
    if (!canChangeResponses) return;
    setReviewError(null);
    const practiceStep = practiceSteps.find((step) => getPracticeEvidenceField(step.practice.id) === field);
    if (practiceStep?.practice.id !== shared.lease?.practiceId) return;
    if (practiceStep && modulePrerequisiteStates.get(practiceStep.module)?.locked) return;
    if (hasEvidenceContentChanges(evidenceFiles.get(field) || [], items)) {
      markReviewedFieldsUpdated(new Set(practiceStep
        ? practiceStep.practice.questions.map((question) => getFieldName(practiceStep, question))
        : [field]));
    }
    setChangeRevision((current) => current + 1);
    setEvidenceRevision((current) => current + 1);
    setEvidenceFiles((prev) => {
      const next = new Map(prev);
      if (items.length > 0) {
        next.set(field, items);
      } else {
        next.delete(field);
      }
      return next;
    });
  };

  const handleClearAnswer = (field: string) => {
    if (!canChangeResponses || acceptedResponseKeys.has(field) || isLockedResponseField(field)) return;
    const next = { ...formData };
    delete next[field];
    delete next[`${field}_justification`];

    const { formData: nextFormData, removedFields } = pruneDisabledQuestionData(
      activePracticeStep ? [activePracticeStep] : [],
      next
    );
    const removedAcceptedField = Array.from(removedFields).find((removed) =>
      acceptedResponseKeys.has(removed)
    );
    if (removedAcceptedField) {
      setReviewError(
        { key: "acceptedAnswerLocked" }
      );
      return;
    }

    if (
      hasPopulatedDependentFields(removedFields, formData, evidenceFiles) &&
      !window.confirm(
        dependencyRemovalConfirmation(ta, removedFields, formData, evidenceFiles)
      )
    ) {
      return;
    }

    setReviewError(null);
    removedFields.add(field);
    markReviewedFieldsUpdated(removedFields);

    setFormData(nextFormData);
    setChangeRevision((current) => current + 1);
    setEvidenceRevision((current) => current + 1);
  };

  const openPractice = (nextStep: AssessmentPracticeStep) => {
    if (enforceNavigationPrerequisites && modulePrerequisiteStates.get(nextStep.module)?.locked) return;
    if (nextStep.key === activePracticeStep?.key) return;

    setEvaluationFocus(null);
    setReviewError(null);
    router.push(buildAssessmentPracticeHref(nextStep, capabilities.canEvaluate ? { ...routeContext, tab: "evaluation" } : routeContext), {
      scroll: false,
    });
  };

  const openEvaluationQuestion = (responseKey: string) => {
    const step = practiceSteps.find(step => step.practice.questions.some(q => getFieldName(step, q) === responseKey));
    if (!step) return;
    setEvaluationFocus({ responseKey });
    router.push(`${buildAssessmentPracticeHref(step, { ...routeContext, tab: "evaluation" })}#evaluation-question-${encodeURIComponent(responseKey)}`, { scroll: false });
  };
  useEffect(() => {
    if (!capabilities.canEvaluate || !activePracticeStep) return;
    let frame = 0;
    let attempts = 0;
    const focusQuestion = () => {
      let id: string;
      try { id = evaluationFocus ? `evaluation-question-${evaluationFocus.responseKey}` : decodeURIComponent(window.location.hash.slice(1)); } catch { return; }
      if (!id.startsWith("evaluation-question-")) return;
      const element = document.getElementById(id);
      if (element && !element.closest('[aria-hidden="true"]')) {
        element.scrollIntoView({ block: "start" }); element.focus({ preventScroll: true });
      } else if (attempts++ < 30) frame = requestAnimationFrame(focusQuestion);
    };
    frame = requestAnimationFrame(focusQuestion);
    window.addEventListener("hashchange", focusQuestion);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("hashchange", focusQuestion); };
  }, [pathname, searchParams, activePracticeStep, capabilities.canEvaluate, evaluationFocus]);

  const openPracticeByKey = (practiceKey: string) => {
    const nextStep = modulePracticeSteps.find(
      (step) => step.key === practiceKey
    );
    if (nextStep) openPractice(nextStep);
  };

  const openModule = (dimension: Dimension, module: Module) => {
    setEvaluationFocus(null);
    setReviewError(null);
    router.push(
      buildAssessmentModuleHref(dimension, module, capabilities.canEvaluate ? { ...routeContext, tab: "evaluation" } : routeContext),
      { scroll: false }
    );
  };

  // The contents menu reaches every module and practice, not just the open module's.
  const openAnyPracticeByKey = (practiceKey: string) => {
    const step = practiceSteps.find((item) => item.key === practiceKey);
    if (step) openPractice(step);
  };

  const openAnyModuleByKey = (moduleKey: string) => {
    for (const [dimensionIndex, dimension] of (maturityModel?.dimensions ?? []).entries()) {
      const maturityModule = dimension.modules.find(
        (module, index) => getModuleKey(dimensionIndex, index, module.code) === moduleKey
      );
      if (maturityModule) {
        openModule(dimension, maturityModule);
        return;
      }
    }
  };

  const openOverview = () => {
    setEvaluationFocus(null);
    setDashboardTab(capabilities.canEvaluate ? "evaluation" : "overview");
    setAssessmentStep("dashboard");
    router.push(buildAssessmentOverviewHref({ ...routeContext, step: undefined, tab: capabilities.canEvaluate ? "evaluation" : "overview" }), { scroll: false });
  };

  const prepareToGoHome = async () => {
    if (isSavingAndLeaving || isPreparingReview || isSubmitting) return false;

    setIsSavingAndLeaving(true);
    try {
      if (!await shared.leave()) return false;
      if (capabilities.canEditEvaluation && !await evaluation.flush()) return false;
      return true;
    } finally {
      setIsSavingAndLeaving(false);
    }
  };

  const saveDraftBeforeReview = useCallback(async (origin: ReviewOrigin, navigate = true) => {
    if (!loadedAssessment || !capabilities.canSubmit || isSavingAndLeaving || reviewBusy.current || submissionBusy.current) return;
    const id = loadedAssessment.id;
    const startingRoute = reviewNavigation.current;
    reviewBusy.current = true; setIsPreparingReview(true); setReviewError(null);
    try {
      if (!await leaveForReview()) { setReviewError({ key: "sharedRecoverBeforeSubmit" }); return; }
      const { data } = await apiClient.get<SubmissionReview>(`/api/v1/assessments/${id}/submission-review`);
      if (reviewNavigation.current !== startingRoute) return;
      setSubmissionReview(data); setReviewEditors(data.activeEditors);
      setReviewStale(false); setEditorsAcknowledged(false);
      setReviewOrigin(origin);
      setReviewReturnStep(origin === "assessment" ? activePracticeStep : null);
      setAssessmentStep("review");
      if (navigate) router.push(buildAssessmentOverviewHref({ ...routeContext, draftId: id, step: "submission-review" }), { scroll: false });
    } catch (error) {
      setReviewError(getApiErrorMessage(error, { key: "assessmentReviewSave" }));
    } finally {
      reviewBusy.current = false; setIsPreparingReview(false);
    }
  }, [loadedAssessment, capabilities.canSubmit, isSavingAndLeaving, leaveForReview, routeContext, activePracticeStep, router]);

  // A bookmark/reload prepares a fresh review; a failed load waits for an explicit retry.
  useEffect(() => {
    if (!isAssessmentRoot || searchParams.get("step") !== "submission-review" || isLoadingDraft || !loadedAssessment) return;
    const key = String(loadedAssessment.id);
    if (submissionReview || reviewLoadAttempt.current === key || reviewBusy.current) return;
    reviewLoadAttempt.current = key;
    if (!capabilities.canSubmit) { setReviewError({ key: "actionNotAllowed" }); return; }
    void saveDraftBeforeReview("dashboard", false);
  }, [isAssessmentRoot, searchParams, isLoadingDraft, loadedAssessment, capabilities.canSubmit, submissionReview, saveDraftBeforeReview]);

  // Poll freshness without replacing the snapshot the coordinator is reading.
  useEffect(() => {
    if (!submissionReview || !isAssessmentRoot || assessmentStep !== "review") return;
    let active = true;
    const check = async () => {
      try {
        const { data } = await apiClient.get<SubmissionReview>(`/api/v1/assessments/${submissionReview.assessment.id}/submission-review`);
        if (!active) return;
        setReviewEditors(data.activeEditors);
        if (data.reviewToken !== submissionReview.reviewToken) { setReviewStale(true); setEditorsAcknowledged(false); }
      } catch (error) { if (active) { setReviewStale(true); setEditorsAcknowledged(false); setReviewError(getApiErrorMessage(error, { key: "assessmentReviewSave" })); } }
    };
    const timer = setInterval(() => void check(), 8000);
    return () => { active = false; clearInterval(timer); };
  }, [submissionReview, isAssessmentRoot, assessmentStep]);

  const handleBackFromReview = () => {
    setReviewError(null);
    if (reviewOrigin === "dashboard") {
      setDashboardTab("overview");
      setAssessmentStep("dashboard");
      router.push(buildAssessmentOverviewHref({ ...routeContext, step: undefined }), { scroll: false });
      return;
    }

    if (reviewReturnStep) {
      router.push(
        buildAssessmentPracticeHref(reviewReturnStep, routeContext),
        { scroll: false }
      );
      return;
    }

    openOverview();
  };

  const startAssessmentTour = useCallback((view: AssessmentTourView) => {
    tourInvitationOfferedRef.current.add(view);
    setTourInvitationView(null);
    if (view === "dashboard") setDashboardTab("overview");
    setRequestedTour(view);
  }, []);

  useEffect(() => {
    if (user?.helpBalloonsEnabled === false) setTourInvitationView(null);
    if (
      !currentTourView ||
      activeTour ||
      requestedTour ||
      tourInvitationView
    ) {
      return;
    }

    const steps = getTourSteps(currentTourView);
    const shouldOffer = shouldOfferAssessmentTour({
      view: currentTourView,
      viewer: tourViewer,
      loading: isLoadingDraft,
      error: draftLoadError,
      viewReady: Boolean(maturityModel && loadedAssessment),
      tourAvailable: steps.length > 0,
      obstructionOpen:
        profilingOpen ||
        isPreparingReview ||
        isSavingAndLeaving ||
        isSubmitting,
      alreadyOffered:
        tourInvitationOfferedRef.current.has(currentTourView),
    });

    if (shouldOffer) {
      tourInvitationOfferedRef.current.add(currentTourView);
      setTourInvitationView(currentTourView);
    }
  }, [
    activeTour,
    currentTourView,
    draftLoadError,
    getTourSteps,
    isLoadingDraft,
    isPreparingReview,
    isSavingAndLeaving,
    isSubmitting,
    loadedAssessment,
    maturityModel,
    profilingOpen,
    requestedTour,
    tourInvitationView,
    tourViewer,
    user?.helpBalloonsEnabled,
  ]);

  useEffect(() => {
    if (!requestedTour || activeTour) return;
    if (currentTourView !== requestedTour) {
      setRequestedTour(null);
      return;
    }

    const steps = getTourSteps(requestedTour);
    if (steps.length === 0) {
      setRequestedTour(null);
      return;
    }

    let frame = 0;
    let attempts = 0;
    let cancelled = false;
    const openWhenTargetsAreReady = () => {
      if (cancelled) return;

      const targetsReady = steps.every((step) =>
        document.querySelector(`[data-help-tour~="${step.target}"]`)
      );
      if (!targetsReady && attempts < 30) {
        attempts += 1;
        frame = window.requestAnimationFrame(openWhenTargetsAreReady);
        return;
      }
      if (!targetsReady) {
        setRequestedTour(null);
        return;
      }

      setActiveTour({ view: requestedTour, pathname });
      setRequestedTour((current) =>
        current === requestedTour ? null : current
      );
    };

    frame = window.requestAnimationFrame(openWhenTargetsAreReady);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [
    activeTour,
    currentTourView,
    getTourSteps,
    pathname,
    requestedTour,
  ]);

  useEffect(() => {
    if (
      activeTour &&
      (currentTourView !== activeTour.view ||
        pathname !== activeTour.pathname)
    ) {
      setActiveTour(null);
    }
  }, [activeTour, currentTourView, pathname]);

  useEffect(() => {
    if (
      tourInvitationView &&
      currentTourView !== tourInvitationView
    ) {
      setTourInvitationView(null);
    }
  }, [currentTourView, tourInvitationView]);

  const dismissAssessmentTourInvitation = useCallback(() => {
    const dismissedView = tourInvitationView;
    setTourInvitationView(null);

    if (!dismissedView || campaignId) return;

    const identity = ASSESSMENT_TOUR_IDENTITIES[dismissedView];
    void dismissHelpTourPrompt(identity.key, identity.version).catch(
      (dismissalError) => {
        console.error(
          `Failed to save ${dismissedView} tour invitation preference:`,
          dismissalError
        );
      }
    );
  }, [campaignId, dismissHelpTourPrompt, tourInvitationView]);

  const exitAssessmentTour = useCallback(() => {
    const finishedTour = activeTour;
    setActiveTour(null);

    if (!finishedTour || campaignId) return;

    const identity = ASSESSMENT_TOUR_IDENTITIES[finishedTour.view];
    void completeHelpTour(identity.key, identity.version).catch(
      (completionError) => {
        console.error(
          `Failed to save ${finishedTour.view} assessment tour progress:`,
          completionError
        );
      }
    );
  }, [activeTour, campaignId, completeHelpTour]);

  const submitAssessment = async () => {
    if (!submissionReview || !maturityModel || !capabilities.canSubmit || reviewStale || submissionBusy.current || reviewBusy.current ||
        !buildSubmissionReview(maturityModel, submissionReview.assessment).ready || (reviewEditors.length > 0 && !editorsAcknowledged)) return;
    submissionBusy.current = true; setIsSubmitting(true); setReviewError(null);
    try {
      const response = await apiClient.post<AssessmentResponse>(`/api/v1/assessments/${submissionReview.assessment.id}/submit`, {
        reviewToken: submissionReview.reviewToken, acknowledgeActiveEditors: editorsAcknowledged,
        acknowledgeMissingProfile: !hasTargetProfile(submissionReview.assessment),
      });
      router.push(`/dashboard?submitted=${response.data.isCompleted || response.data.status === "COMPLETED" ? "completed" : "pending"}&assessmentId=${response.data.id}`);
    } catch (error) {
      setReviewError(getApiErrorMessage(error, { key: "assessmentSubmit" }));
      const key = requestErrorKey(error, "assessmentSubmit");
      if (key === "assessmentReviewStale" || key === "sharedEditorsAcknowledgement") { setReviewStale(true); setEditorsAcknowledged(false); }
    } finally { submissionBusy.current = false; setIsSubmitting(false); }
  };
  const campaignDeadlinePassed = Boolean(loadedAssessment?.campaignEndsAt && loadedAssessment.status === "DRAFT" && Date.parse(loadedAssessment.campaignEndsAt) <= Date.now());
  const campaignNotice = loadedAssessment?.campaignEndsAt ? <div role="status" className="border-b border-slate-200 bg-slate-50 px-5 py-2 text-sm text-slate-700">
      <AssessmentCampaignContext assessment={loadedAssessment} />
      {loadedAssessment.status === "DRAFT" && Date.parse(loadedAssessment.campaignEndsAt) <= Date.now() && ta("deadlineReadOnly")}
      {loadedAssessment.status === "CHANGES_REQUESTED" && ta("deadlineCorrections")}
    </div> : null;
  const collaborationPanel = loadedAssessment && maturityModel ? <>
    {campaignNotice}
    <SharedAssessmentPanel assessment={loadedAssessment} user={user || null} activePractice={activePracticeStep} shared={shared} />
  </> : null;
  const answeredPracticeKeys = new Set(practiceSteps.filter(step => {
    const progress = getAssessmentPracticeProgress(step, formData, evidenceFiles);
    return progress.isRequiredComplete && progress.answeredCount > 0;
  }).map(step => step.key));
  const teamPanel = hasTeamTab && loadedAssessment && maturityModel ? <AssessmentTeamTab
    assessment={loadedAssessment} model={maturityModel} user={user || null} state={shared.state} sharedError={shared.error || shared.refreshError}
    practiceSteps={practiceSteps} answeredPracticeKeys={answeredPracticeKeys}
    practiceHref={step => buildAssessmentPracticeHref(step, routeContext ? { ...routeContext, tab: undefined } : null)}
    onRefresh={async snapshot => { if (snapshot) refreshSharedSnapshot(snapshot, shared.lease?.practiceId); else await shared.refresh(); }}
    onReview={() => void saveDraftBeforeReview("dashboard")} submitting={isPreparingReview || isSubmitting}
  /> : undefined;
  const reviewed = submissionReview && maturityModel ? buildSubmissionReview(maturityModel, submissionReview.assessment) : null;

  if (
    isAssessmentRoot &&
    assessmentStep === "dashboard" &&
    maturityModel &&
    loadedAssessment &&
    !isLoadingDraft
  ) {
    return (
      <>
        {(campaignDeadlinePassed || changesRequested) && campaignNotice}
        <AssessmentDashboard
          teamPanel={teamPanel}
          teamCount={capabilities.canManage ? shared.state?.eligiblePeople.length : undefined}
          collaboration={shared.state}
          viewerId={user?.id}
          routeContext={capabilities.canEvaluate ? { ...routeContext, tab: "evaluation" } : routeContext}
          model={maturityModel}
          onEditProfiling={!campaignId && maturityModel.targetProfiles && loadedAssessment.status === "DRAFT" && (capabilities.canManage && capabilities.canSubmit) ? () => { setProfilingAnswers(loadedAssessment.profiling?.answers ?? {}); setReferenceDate(loadedAssessment.referenceDate || evidenceToday()); setProfilingRevision(loadedAssessment.metadataRevision || 0); setProfilingOpen(true); } : undefined}
          lockedPracticeKeys={new Set(practiceSteps.filter((step) => enforceNavigationPrerequisites && modulePrerequisiteStates.get(step.module)?.locked).map((step) => step.key))}
          practiceSteps={practiceSteps}
          warningPracticeKeys={warningPracticeKeys}
          formData={formData}
          evidenceFiles={evidenceFiles}
          activeTab={visibleDashboardTab}
          readOnly={true}
          evaluationActive={capabilities.canEvaluate}
          evaluation={capabilities.canEvaluate ? evaluation : undefined}
          onEvaluationQuestion={openEvaluationQuestion}
          evaluationPanel={capabilities.canEvaluate ? <EvaluationPanel assessment={loadedAssessment} model={maturityModel} evaluation={evaluation} onQuestion={openEvaluationQuestion} /> : undefined}
          isPreparingReview={isPreparingReview}
          isSubmitting={isSubmitting}
          canReview={canReviewAssessment}
          requiredComplete={allRequiredItemsComplete}
          continueStep={continueStep}
          error={reviewError}
          saveStatus={capabilities.canEditEvaluation ? evaluation.status : autosave.status}
          saveError={capabilities.canEditEvaluation ? evaluation.error : autosave.error}
          changesRequested={
            loadedAssessment?.status === "CHANGES_REQUESTED"
          }
          completed={completedAssessment}
          assessment={loadedAssessment}
          referenceDate={referenceDate}
          onReferenceDateChange={date => { setReferenceDate(date); setChangeRevision(current => current + 1); }}
          freshnessError={freshnessError}
          evaluatorInsight={loadedAssessment?.evaluatorInsight}
          questionEvaluations={loadedAssessment?.questionEvaluations}
          respondentUpdatedResponseKeys={respondentUpdatedResponseKeys}
          tourInvitation={
            user?.helpBalloonsEnabled !== false && tourInvitationView === "dashboard"
              ? tourInvitationContent
              : null
          }
          onStartTour={() => startAssessmentTour("dashboard")}
          onDismissTourInvitation={dismissAssessmentTourInvitation}
          onTabChange={(tab) => {
            setDashboardTab(tab);
            router.push(buildAssessmentOverviewHref({ ...routeContext, tab }), { scroll: false });
          }}
          beforeNavigateHome={prepareToGoHome}
          onReview={() => saveDraftBeforeReview("dashboard")}
          onDetailsSaved={snapshot => refreshSharedSnapshot(snapshot, shared.lease?.practiceId)}
          onInputChange={handleInputChange}
          onClearAnswer={handleClearAnswer}
          onEvidenceItemsChange={handleEvidenceItemsChange}
          onRetrySave={() => {
            void (capabilities.canEditEvaluation ? evaluation.flush() : autosave.retry());
          }}
        />
        {!campaignId && maturityModel.targetProfiles && loadedAssessment.status === "DRAFT" && (capabilities.canManage && capabilities.canSubmit) && (
          <AssessmentProfilingDialog
            open={profilingOpen}
            config={maturityModel.targetProfiles}
            answers={profilingAnswers}
            saving={autosave.status === "saving"}
            error={reviewError}
            onChange={setProfilingAnswers}
            onSave={() => {
              {
                void apiClient.put<AssessmentResponse>(`/api/v1/assessments/${loadedAssessment.id}/details`, {
                  revision: profilingRevision, name: loadedAssessment.name, context: loadedAssessment.context,
                  referenceDate, profilingAnswers,
                }).then(result => { setLoadedAssessment(result.data); setProfilingOpen(false); setReviewError(null); })
                  .catch(error => setReviewError(getApiErrorMessage(error, { key: "sharedDetailsStale" })));
              }
            }}
            onDismiss={() => { setProfilingOpen(false); router.replace(buildAssessmentOverviewHref(routeContext), { scroll: false }); }}
          />
        )}
        <GuidedTour
          open={
            activeTour?.view === "dashboard" &&
            activeTour.pathname === pathname
          }
          steps={activeTour ? getTourSteps(activeTour.view) : []}
          onExit={exitAssessmentTour}
          label={ta("dashboardTourTitle")}
        />
      </>
    );
  }

  const assessmentBackHref =
    maturityModel
      ? buildAssessmentParentHref(maturityModel, pathname, routeContext) ??
        "/dashboard"
      : "/dashboard";
  const assessmentBackLabel = isPracticeWorkspace
    ? ta("backModule", { name: activePracticeStep?.module.name ?? ta("module") })
    : isModuleWorkspace
      ? ta("backOverview")
      : ta("backDashboard");

  const workspaceContext = capabilities.canEvaluate ? { ...routeContext, tab: "evaluation" as const } : routeContext;
  const overviewHref = buildAssessmentOverviewHref({ ...routeContext, tab: capabilities.canEvaluate ? "evaluation" : "overview" });
  const moduleHref = activeDimension && activeModule ? buildAssessmentModuleHref(activeDimension, activeModule, workspaceContext) : overviewHref;
  const assessmentTitle = loadedAssessment?.name?.trim() || (maturityModel ? formatAssessmentTitle(ta, maturityModel.name) : ta("assessment"));
  const showModulePage = isAssessmentModulePath(pathname) || (isAssessmentPracticePath(pathname) && activeModuleLocked);
  const activeModuleMine = Boolean(loadedAssessment && canEditModule(loadedAssessment,activeModule?.id));
  const reading = !capabilities.canEvaluate && (showModulePage
    ? Boolean(!activeModuleMine)
    : !canChangeResponses);
  const modulePracticeIndex = activePracticeStep ? modulePracticeSteps.findIndex((step) => step.key === activePracticeStep.key) : -1;
  const yourNext = continueStep && continueStep.key !== activePracticeStep?.key
    ? { name: continueStep.practice.name, detail: continueStep.module.name, onOpen: () => openPractice(continueStep) }
    : null;
  const back = capabilities.canEvaluate
    ? { href: "/curator/evaluate", label: nav("evaluations") }
    : { href: "/assessments", label: nav("myAssessments") };
  const tourView: AssessmentTourView = isPracticeWorkspace && !showModulePage ? "questions" : "module";
  const workspaceBar = isAssessmentWorkspace && maturityModel ? (
    <AssessmentTopBar
      title={activeModule?.name ?? assessmentTitle}
      titleHref={showModulePage ? undefined : moduleHref}
      backHref={back.href}
      backLabel={back.label}
      beforeNavigate={isSubmitting ? undefined : prepareToGoHome}
      crumbs={[{ label: assessmentTitle, href: overviewHref }]}
      subtitle={showModulePage || modulePracticeIndex < 0
        ? ta("workspace.modulePosition", { number: activeModuleIndex + 1, total: activeDimension?.modules.length ?? 0 })
        : ta("workspace.practicePosition", { number: modulePracticeIndex + 1, total: modulePracticeSteps.length })}
      mobileBack={showModulePage ? { href: overviewHref, label: ta("backOverviewShort") } : { href: moduleHref, label: ta("backModule", { name: activeModule?.name ?? ta("module") }) }}
      badge={reading ? <AssessmentReadingBadge label={ta("workspace.reading")} title={ta("workspace.readingHelp")} /> : undefined}
      presence={buildAssessmentPresence(shared.state?.practices, practiceSteps, user?.id)}
      actions={
        <>
          {/* Reading another practice must not hide work still being saved or retried. */}
          {(!reading || autosave.isDirty || autosave.status !== "saved") && (
            <AssessmentSaveIndicator variant="bar"
              status={capabilities.canEditEvaluation ? evaluation.status : autosave.status}
              error={capabilities.canEditEvaluation ? evaluation.error : autosave.error}
              onRetry={() => {
                void (capabilities.canEditEvaluation ? evaluation.flush() : autosave.retry());
              }}
            />
          )}
          {!capabilities.canEvaluate && (
            <AssessmentBarButton label={tourView === "questions" ? ta("questionsTour") : ta("moduleTour")}
              onClick={() => startAssessmentTour(tourView)}>
              <CircleHelp className="size-5" aria-hidden="true" />
            </AssessmentBarButton>
          )}
        </>
      }
    />
  ) : null;
  const contents = isAssessmentWorkspace && maturityModel ? (
    <AssessmentContents
      title={assessmentTitle}
      overview={{
        done: practiceSteps.filter((step) => isPracticeRequiredComplete(step, formData, evidenceFiles)).length,
        total: practiceSteps.length,
        onOpen: openOverview,
      }}
      groups={navigationGroups}
      activeModuleKey={activeModuleKey}
      activePracticeKey={showModulePage ? null : activePracticeStep?.key ?? null}
      liveEditors={buildLiveEditors(shared.state?.practices, practiceSteps, user?.id)}
      open={contentsOpen}
      onOpenChange={setContentsOpen}
      onModuleSelect={openAnyModuleByKey}
      onPracticeSelect={openAnyPracticeByKey}
    />
  ) : null;

  return (
    <div
      className={
        isAssessmentWorkspace
          ? "flex h-dvh flex-col overflow-hidden bg-slate-100"
          : "min-h-screen bg-gray-50"
      }
    >
      {workspaceBar ?? <TopNavbar
        beforeNavigateHome={prepareToGoHome}
        title={maturityModel?.name || ta("platformName")}
        subtitle={
          capabilities.canEvaluate
            ? ta("submittedHelp")
            : assessmentStep === "intro"
            ? ta("assessmentHelp")
            : assessmentStep === "review"
              ? ta("reviewHelp")
              : ta("answerHelp")
        }
        backButton={
          isSubmitting
            ? undefined
            : {
                href: assessmentBackHref,
                label: assessmentBackLabel,
              }
        }
        rightActions={
          !isLoadingDraft && maturityModel ? (
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <AssessmentSaveIndicator
                status={capabilities.canEditEvaluation ? evaluation.status : autosave.status}
                error={capabilities.canEditEvaluation ? evaluation.error : autosave.error}
                onRetry={() => {
                  void (capabilities.canEditEvaluation ? evaluation.flush() : autosave.retry());
                }}
              />
              {!capabilities.canEvaluate && (isModuleWorkspace || isPracticeWorkspace) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() =>
                    startAssessmentTour(
                      isPracticeWorkspace ? "questions" : "module"
                    )
                  }
                  disabled={
                    isPracticeWorkspace &&
                    questionTourModel.steps.length === 0
                  }
                  title={
                    isPracticeWorkspace
                      ? ta("questionsTour")
                      : ta("moduleTour")
                  }
                  aria-label={
                    isPracticeWorkspace
                      ? ta("questionsTour")
                      : ta("moduleTour")
                  }
                  className="text-slate-600"
                >
                  <CircleHelp className="h-4 w-4" aria-hidden="true" />
                </Button>
              )}
            </div>
          ) : null
        }
        showUserMenu={Boolean(user)}
        showNavigationMenu={!campaignId && assessmentStep === "intro"}
        sticky={
          isAssessmentPracticePath(pathname) ||
          isAssessmentModulePath(pathname)
        }
      />}
      {collaborationPanel}

      {user?.helpBalloonsEnabled !== false && tourInvitationView &&
        tourInvitationView !== "dashboard" &&
        tourInvitationContent && (
          <TourInvitation
            title={tourInvitationContent.title}
            description={tourInvitationContent.description}
            onAccept={() => startAssessmentTour(tourInvitationView)}
            onDismiss={dismissAssessmentTourInvitation}
          />
        )}

      {isLoadingDraft && (
        <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-10">
          <div className="rounded-lg border border-gray-200 bg-white p-8 text-center shadow-sm">
            <p className="text-sm font-medium text-gray-700"> {ta("loadingSaved")} </p>
          </div>
        </div>
      )}

      {!isLoadingDraft && draftLoadError && assessmentStep === "intro" && (
        <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-10">
          <div className="rounded-lg border border-red-200 bg-white p-8 text-center shadow-sm">
            <h2 className="text-xl font-semibold text-gray-950"> {ta("assessmentOpenFailed")} </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-red-700">
              {draftLoadError}
            </p>
            <div className="mt-5 flex flex-col justify-center gap-3 sm:flex-row">
              {campaignId ? (
                <>
                  <Button type="button" onClick={() => window.location.reload()}>{ta("tryAgain")}</Button>
                  <Button type="button" variant="outline" onClick={() => handleLogout(`/login?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`)}>{ta("anotherAccount")}</Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => router.push("/dashboard")}
                  > {ta("backDashboard")} </Button>
                  <Button
                    type="button"
                    onClick={() => router.push("/assessment/setup")}
                  > {ta("chooseModel")} </Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {isAssessmentWorkspace && reviewError && <div role="alert" className="border-b border-red-200 bg-red-50 px-5 py-3 text-red-800">
        {reviewError} <Button type="button" variant="outline" disabled={isPreparingReview} onClick={() => void saveDraftBeforeReview("assessment")}>{ta("tryAgain")}</Button>
      </div>}
      {isAssessmentWorkspace && (
        <div className="flex min-h-0 flex-1">
          {contents}
          {showModulePage && activeDimension && activeModule && (
            <AssessmentModuleOverview
              dimension={activeDimension}
              module={activeModule}
              readOnly={!activeModuleMine}
              moduleNumber={activeModuleIndex + 1}
              moduleCount={activeDimension.modules.length}
              navigationModules={navigationModules}
              activeModuleKey={activeModuleKey}
              answerers={loadedAssessment?.moduleAssignmentsEnabled
                ? getModuleAnswerers(shared.state?.assignments, activeModule.id, user?.id, activeModuleMine)
                : null}
              viewerName={user?.name ?? undefined}
              evidenceCount={modulePracticeSteps.reduce(
                (count, step) => count + (evidenceFiles.get(getPracticeEvidenceField(step.practice.id))?.length ?? 0), 0)}
              nextModule={nextModule && activeDimension && (capabilities.canEvaluate || !modulePrerequisiteStates.get(nextModule)?.locked)
                ? { name: nextModule.name, onOpen: () => openModule(activeDimension, nextModule) }
                : null}
              yourNext={yourNext}
              showNextBar={!capabilities.canEvaluate}
              onOverview={openOverview}
              onPracticeSelect={openPracticeByKey}
              onOpenContents={() => setContentsOpen(true)}
            />
          )}
          {!showModulePage && activePracticeStep && (
            <AssessmentStep
              assessmentContext={loadedAssessment ? { id: loadedAssessment.id, name: loadedAssessment.name, organizationName: loadedAssessment.assessedOrganizationName, moduleAssignmentsEnabled: loadedAssessment.moduleAssignmentsEnabled } : undefined}
              currentEvidenceFreshness={loadedAssessment?.currentEvidenceFreshness}
              historicalEvidenceValidity={loadedAssessment?.historicalEvidenceValidity}
              readOnly={!canChangeResponses || isPreparingReview || isSubmitting}
              evaluationController={capabilities.canEvaluate ? evaluation : undefined}
              maturityLevels={maturityModel?.levels}
              modelName={maturityModel?.name || ta("assessment")}
              modelMaxLevel={Math.max(2, maturityModel?.levels?.length || 5)}
              practiceSteps={modulePracticeSteps}
              activePracticeKey={activePracticeStep.key}
              formData={formData}
              nextModuleName={nextModule && (capabilities.canEvaluate || !modulePrerequisiteStates.get(nextModule)?.locked) ? nextModule.name : null}
              yourNext={reading ? yourNext : null}
              showNextBar={!capabilities.canEvaluate}
              onOpenContents={() => setContentsOpen(true)}
              onModuleOverview={() =>
                openModule(
                  activePracticeStep.dimension,
                  activePracticeStep.module
                )
              }
              onNextModule={
                nextModule && activeDimension && (capabilities.canEvaluate || !modulePrerequisiteStates.get(nextModule)?.locked)
                  ? () => openModule(activeDimension, nextModule)
                  : null
              }
              onPracticeSelect={openPracticeByKey}
              onInputChange={handleInputChange}
              onClearAnswer={handleClearAnswer}
              onEvidenceItemsChange={handleEvidenceItemsChange}
              evidenceFiles={evidenceFiles}
              questionEvaluations={loadedAssessment?.questionEvaluations}
              respondentUpdatedResponseKeys={
                respondentUpdatedResponseKeys
              }
              outstandingFlaggedCount={
                capabilities.canEvaluate ? 0 : reviewCounts.outstandingFlaggedCount
              }
              assistantEnabled={!campaignId && capabilities.canEditResponses}
              questionTourTargetIndexes={
                questionTourModel.targetIndexes
              }
              onOverview={openOverview}
              onReview={canReviewAssessment && activePracticeStep?.key === practiceSteps.at(-1)?.key ? () => void saveDraftBeforeReview("assessment") : undefined}
              preparingReview={isPreparingReview}
              submissionHandoff={allRequiredItemsComplete && !capabilities.canSubmit && activePracticeStep?.key === practiceSteps.at(-1)?.key}
            />
          )}
        </div>
      )}

      {capabilities.canEvaluate && isAssessmentWorkspace && !isLoadingDraft && (
        <EvaluationNavigation evaluation={evaluation} onSummary={openOverview} onNext={() => {
          const currentIndex = evaluation.questions.findIndex(q => `#evaluation-question-${encodeURIComponent(q.responseKey)}` === window.location.hash);
          const next = evaluation.outstanding.find(q => evaluation.questions.indexOf(q) > currentIndex) || evaluation.outstanding[0];
          if (next) openEvaluationQuestion(next.responseKey);
        }} />
      )}

      {isAssessmentRoot &&
        assessmentStep === "review" &&
        maturityModel && (
          <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-10">
            {reviewError && (
              <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                {reviewError}
              </div>
            )}
            {!submissionReview || !reviewed ? <div className="space-y-4 rounded-lg border bg-white p-5"><p>{isPreparingReview ? ta("preparingReview") : ta("reviewBeforeSubmit")}</p>
              <Button type="button" disabled={isPreparingReview} onClick={() => void saveDraftBeforeReview("dashboard", false)}>{ta("tryAgain")}</Button>
              <Button type="button" variant="outline" onClick={openOverview}>{ta("backOverviewShort")}</Button>
            </div> : <ReviewStep
              assessment={submissionReview.assessment}
              activeEditors={reviewEditors}
              acknowledged={editorsAcknowledged}
              onAcknowledge={setEditorsAcknowledged}
              stale={reviewStale}
              refreshing={isPreparingReview}
              canSubmit={capabilities.canSubmit}
              onRefresh={() => void saveDraftBeforeReview(reviewOrigin, false)}
              onEdit={step => { setSubmissionReview(null); openPractice(step); }}
              onEditProfile={!campaignId && maturityModel.targetProfiles && loadedAssessment?.status === "DRAFT" && capabilities.canManage ? () => {
                router.push(`${buildAssessmentOverviewHref({ ...routeContext, step: undefined })}&profiling=setup`);
                setProfilingAnswers(loadedAssessment.profiling?.answers ?? {}); setProfilingRevision(loadedAssessment.metadataRevision || 0); setProfilingOpen(true);
              } : undefined}
              maturityModel={maturityModel}
              practiceSteps={reviewed.steps}
              formData={reviewed.formData}
              evidenceFiles={reviewed.evidenceFiles}
              questionEvaluations={submissionReview.assessment.questionEvaluations}
              respondentUpdatedResponseKeys={
                reviewed.respondentUpdatedResponseKeys
              }
              changesRequested={changesRequested}
              isSubmitting={isSubmitting}
              backLabel={
                reviewOrigin === "dashboard"
                  ? ta("backOverviewShort")
                  : ta("backAssessment")
              }
              onBack={handleBackFromReview}
              onSubmit={submitAssessment}
            />}
          </div>
        )}

      <GuidedTour
        open={
          activeTour?.pathname === pathname &&
          (activeTour.view === "module" ||
            activeTour.view === "questions")
        }
        steps={activeTour ? getTourSteps(activeTour.view) : []}
        onExit={exitAssessmentTour}
        label={
          activeTour?.view === "questions"
            ? ta("questionsTourTitle")
            : ta("moduleTourTitle")
        }
      />
    </div>
  );
}

function buildDimensionNavigationModules(
  dimension: Dimension | null,
  dimensionIndex: number,
  practiceSteps: AssessmentPracticeStep[],
  formData: AssessmentData,
  evidenceFiles: AssessmentEvidenceByField,
  questionEvaluations: AssessmentResponse["questionEvaluations"],
  respondentUpdatedResponseKeys: ReadonlySet<string>,
  warningPracticeKeys: ReadonlySet<string>
): AssessmentNavigationModule[] {
  if (!dimension || dimensionIndex < 0) return [];

  return dimension.modules.map((module, moduleIndex) => {
    const moduleSteps = practiceSteps.filter(
      (step) => step.dimension === dimension && step.module === module
    );
    const practices = buildModuleNavigationItems(
      moduleSteps,
      formData,
      evidenceFiles,
      questionEvaluations,
      respondentUpdatedResponseKeys,
      warningPracticeKeys
    );

    return {
      ...sumAssessmentCompletionIssues(practices),
      warningIssues: sumAssessmentCompletionIssues(practices.map(practice => practice.warningIssues!)),
      key: getModuleKey(dimensionIndex, moduleIndex, module.code),
      name: module.name,
      number: moduleIndex + 1,
      answeredCount: practices.reduce(
        (count, practice) => count + practice.answeredCount,
        0
      ),
      totalQuestions: practices.reduce(
        (count, practice) => count + practice.totalEnabledQuestions,
        0
      ),
      completedPracticeCount: practices.filter(
        (practice) => practice.isRequiredComplete
      ).length,
      totalPractices: practices.length,
      isRequiredComplete:
        practices.length > 0 &&
        practices.every((practice) => practice.isRequiredComplete),
      isFullyAnswered:
        practices.length > 0 &&
        practices.every((practice) => practice.isFullyAnswered),
      outstandingFlaggedCount: practices.reduce(
        (count, practice) =>
          count + practice.outstandingFlaggedCount,
        0
      ),
      practices,
    };
  });
}

function buildModuleNavigationItems(
  moduleSteps: AssessmentPracticeStep[],
  formData: AssessmentData,
  evidenceFiles: AssessmentEvidenceByField,
  questionEvaluations: AssessmentResponse["questionEvaluations"],
  respondentUpdatedResponseKeys: ReadonlySet<string>,
  warningPracticeKeys: ReadonlySet<string>
): AssessmentNavigationPractice[] {
  return moduleSteps.map((step, index) => {
    const progress = getAssessmentPracticeProgress(
      step,
      formData,
      evidenceFiles
    );
    const review = getPracticeReviewCounts(
      step,
      questionEvaluations,
      respondentUpdatedResponseKeys
    );

    return {
      key: step.key,
      name: step.practice.name,
      description: step.practice.description,
      order: index,
      ...progress,
      warningIssues: getAssessmentCompletionWarnings(progress, warningPracticeKeys.has(step.key)),
      outstandingFlaggedCount: review.outstandingFlaggedCount,
    };
  });
}

function populatedDependentFieldCount(
  removedFields: Set<string>,
  formData: AssessmentData,
  evidenceFiles: AssessmentEvidenceByField
) {
  let count = 0;
  removedFields.forEach((field) => {
    if (
      isAnswered(formData[field]) ||
      isAnswered(formData[`${field}_justification`])
    ) {
      count += 1;
    }
  });
  return count;
}

function hasPopulatedDependentFields(
  removedFields: Set<string>,
  formData: AssessmentData,
  evidenceFiles: AssessmentEvidenceByField
) {
  return populatedDependentFieldCount(removedFields, formData, evidenceFiles) > 0;
}

function dependencyRemovalConfirmation(ta: AssessmentTranslator,
  removedFields: Set<string>,
  formData: AssessmentData,
  evidenceFiles: AssessmentEvidenceByField
) {
  const count = populatedDependentFieldCount(
    removedFields,
    formData,
    evidenceFiles
  );
  return ta("confirmDisableQuestions", { count });
}

function getMultipartAuthHeaders() {
  if (typeof window === "undefined") return {};

  const token = localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

class AssessmentLoadError extends Error { constructor(readonly issue: RequestIssue) { super(issue.key); } }
function getApiErrorMessage(error: unknown, fallback: RequestIssue): RequestIssue { return error instanceof AssessmentLoadError ? error.issue : { key: requestErrorKey(error, fallback.key) }; }
