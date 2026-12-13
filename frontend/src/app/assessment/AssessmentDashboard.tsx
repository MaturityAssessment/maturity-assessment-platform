"use client";
import { canEditModule } from "./sharedAssessments";
import { useFormatter, useTranslations } from "next-intl";

import type { QuestionResponseValue } from "@/components/assessment/question-card";

import type {
  AssessmentData,
  AssessmentEvidenceInputItem,
  AssessmentResponse,
  MaturityModel,
} from "@/api/types";
import EvidenceLifecyclePanel from "@/components/assessment/EvidenceLifecyclePanel";
import TourInvitation from "@/components/guided-tour/TourInvitation";
import { ArrowRight, CircleHelp } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import AssessmentFeedbackReviewTab from "./AssessmentFeedbackReviewTab";
import AssessmentAnswersExportMenu from "./AssessmentAnswersExportMenu";
import AssessmentLogsTab from "./AssessmentLogsTab";
import AssessmentOverviewTab, { aboutRows, continueLabel, type ModuleTeam, type OverviewAction } from "./AssessmentOverviewTab";
import AssessmentResultsTab from "./AssessmentResultsTab";
import AssessmentSaveIndicator from "./AssessmentSaveIndicator";
import type { AssessmentPracticeStep } from "./AssessmentStep";
import { DetailsDialog } from "./AssessmentTeamTab";
import AssessmentTargetProfileSummary from "./AssessmentTargetProfileSummary";
import AssessmentTopBar, { AssessmentBarButton, AssessmentBarTab, type AssessmentPresence } from "./AssessmentTopBar";
import type { AssessmentSaveStatus } from "./assessmentAutosave";
import {
  buildAssessmentDashboardSummary,
  buildDashboardDimensions,
  formatAssessmentTitle,
  getAssessmentStage,
  getDashboardWarningModules,
} from "./assessmentDashboard";
import type { AssessmentEvidenceByField } from "./assessmentEvidence";
import { sumAssessmentCompletionIssues } from "./assessmentFlowUtils";
import { buildAssessmentModuleHref, buildAssessmentPracticeHref, type AssessmentRouteContext } from "./assessmentRoutes";
import { buildTeamModules, isSharedWorkEditable } from "./assessmentTeam";
import type { AssessmentTourInvitationContent } from "./assessmentTour";
import EvaluatorOverview from "./evaluation/EvaluatorOverview";
import type { EvaluationController } from "./evaluation/useEvaluation";
import type { CollaborationState } from "./sharedAssessments";

export type AssessmentDashboardTab =
  | "evaluation"
  | "overview"
  | "team"
  | "review"
  | "results"
  | "logs";

type AssessmentDashboardProps = {
  onEditProfiling?: () => void;
  routeContext?: AssessmentRouteContext | null;
  evaluationPanel?: React.ReactNode;
  /** Team tab content; the tab is hidden when absent. */
  teamPanel?: React.ReactNode;
  teamCount?: number;
  /** Who answers each module and who is working now, on team assessments. */
  collaboration?: CollaborationState | null;
  viewerId?: number;
  evaluation?: EvaluationController;
  onEvaluationQuestion?: (responseKey: string) => void;
  evaluationActive?: boolean;
  readOnly?: boolean;
  lockedPracticeKeys?: ReadonlySet<string>;
  model: MaturityModel;
  practiceSteps: AssessmentPracticeStep[];
  formData: AssessmentData;
  evidenceFiles: AssessmentEvidenceByField;
  activeTab: AssessmentDashboardTab;
  isPreparingReview: boolean;
  isSubmitting?: boolean;
  canReview: boolean;
  /** Every required answer and item of evidence is in. */
  requiredComplete?: boolean;
  /** The practice the Next up bar continues with; absent when there is nothing to continue. */
  continueStep?: AssessmentPracticeStep | null;
  error: string | null;
  saveStatus: AssessmentSaveStatus;
  saveError: string | null;
  changesRequested: boolean;
  completed: boolean;
  assessment: AssessmentResponse;
  referenceDate?: string;
  onReferenceDateChange?: (date: string) => void;
  freshnessError?: string | null;
  evaluatorInsight?: string | null;
  questionEvaluations?: AssessmentResponse["questionEvaluations"];
  respondentUpdatedResponseKeys: ReadonlySet<string>;
  warningPracticeKeys?: ReadonlySet<string>;
  tourInvitation: AssessmentTourInvitationContent | null;
  onStartTour: () => void;
  onDismissTourInvitation: () => void;
  onDisableTourRecommendations?: () => Promise<void>;
  onTabChange: (tab: AssessmentDashboardTab) => void;
  beforeNavigateHome?: () => Promise<boolean>;
  onReview: () => void;
  /** A team assessment's details changed in the About dialog. */
  onDetailsSaved?: (assessment: AssessmentResponse) => void;
  onRetrySave: () => void;
  onInputChange: (field: string, value: QuestionResponseValue) => void;
  onClearAnswer: (field: string) => void;
  onEvidenceItemsChange: (
    field: string,
    items: AssessmentEvidenceInputItem[]
  ) => void;
};

export default function AssessmentDashboard({
  routeContext,
  onEditProfiling,
  evaluationPanel,
  teamPanel,
  teamCount,
  collaboration,
  viewerId,
  evaluation,
  onEvaluationQuestion,
  evaluationActive = false,
  readOnly = false,
  lockedPracticeKeys,
  model,
  practiceSteps,
  formData,
  evidenceFiles,
  activeTab,
  isPreparingReview,
  isSubmitting = false,
  canReview,
  requiredComplete = false,
  continueStep,
  error,
  saveStatus,
  saveError,
  changesRequested,
  completed,
  assessment,
  referenceDate,
  onReferenceDateChange,
  freshnessError,
  evaluatorInsight,
  questionEvaluations,
  respondentUpdatedResponseKeys,
  warningPracticeKeys,
  tourInvitation,
  onStartTour,
  onDismissTourInvitation,
  onDisableTourRecommendations,
  onTabChange,
  beforeNavigateHome,
  onReview,
  onDetailsSaved,
  onRetrySave,
  onInputChange,
  onClearAnswer,
  onEvidenceItemsChange,
}: AssessmentDashboardProps) {
  const ta = useTranslations("assessment");
  const nav = useTranslations("navigation");
  const format = useFormatter();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [exportError, setExportError] = useState(false);
  const summary = useMemo(
    () =>
      buildAssessmentDashboardSummary(
        model,
        practiceSteps,
        formData,
        evidenceFiles,
        questionEvaluations,
        respondentUpdatedResponseKeys,
        warningPracticeKeys
      ),
    [
      evidenceFiles,
      formData,
      model,
      practiceSteps,
      questionEvaluations,
      respondentUpdatedResponseKeys,
      warningPracticeKeys,
    ]
  );
  const dimensions = useMemo(
    () => buildDashboardDimensions(model, practiceSteps, formData, evidenceFiles, questionEvaluations, respondentUpdatedResponseKeys),
    [evidenceFiles, formData, model, practiceSteps, questionEvaluations, respondentUpdatedResponseKeys]
  );
  const modules = dimensions.flatMap(dimension => dimension.modules);
  const stage = getAssessmentStage(assessment, requiredComplete);
  const title = assessment.name?.trim() || formatAssessmentTitle(ta, model.name);
  const permissions = assessment.permissions;
  const manages = Boolean(permissions?.canManage) && isSharedWorkEditable(assessment);
  const teamModules = collaboration
    ? buildTeamModules(modules.flatMap(module => module.module.id == null ? [] : [{
        moduleId: module.module.id, name: module.module.name, dimensionName: module.dimension.name,
        practiceIds: module.steps.flatMap(step => step.practice.id == null ? [] : [step.practice.id]),
        answeredPractices: module.answeredPractices,
      }]), collaboration, Boolean(permissions?.canManage))
    : null;
  const team = assessment.moduleAssignmentsEnabled && teamModules
    ? new Map<number, ModuleTeam>(teamModules.map(module => [module.moduleId, { assignees: module.assignees, activeEditorName: module.activeEditorName }]))
    : null;
  const presence = useMemo<AssessmentPresence[]>(() => {
    const people = new Map<number, AssessmentPresence>();
    for (const practice of collaboration?.practices ?? []) {
      if (practice.editorId === viewerId || people.has(practice.editorId)) continue;
      const where = practiceSteps.find(step => step.practice.id === practice.practiceId)?.module.name;
      people.set(practice.editorId, { id: practice.editorId, name: practice.editorName, where });
    }
    return [...people.values()];
  }, [collaboration?.practices, practiceSteps, viewerId]);
  const lockedModules = new Set(modules
    .filter(module => module.steps.every(step => lockedPracticeKeys?.has(step.key)))
    .map(module => module.module));

  const feedbackItemCount = summary.flaggedCount + summary.adjustedCount;
  const freshness = assessment.currentEvidenceFreshness;
  const hasOutdatedEvidence = (freshness?.outdatedIndicatorCount ?? 0) > 0 ||
    Boolean(freshness?.indicators.some(indicator => indicator.status === "OUTDATED"));
  const evidenceLifecycle = hasOutdatedEvidence ? (
    <EvidenceLifecyclePanel assessment={assessment} referenceDate={referenceDate} onReferenceDateChange={onReferenceDateChange}
      readOnly={readOnly} practiceSteps={practiceSteps} routeContext={routeContext} refreshingError={freshnessError} pending={saveStatus !== "saved"} />
  ) : null;
  const hasTargetProfiles = Boolean(assessment.campaignId || model.targetProfiles);
  const profiling = assessment.profiling;
  const targetProfileContent = hasTargetProfiles ? (
    <AssessmentTargetProfileSummary profiling={profiling} onEdit={onEditProfiling} campaignOwned={Boolean(assessment.campaignId)} />
  ) : null;
  const showTarget = hasTargetProfiles && (Boolean(onEditProfiling) || Boolean(profiling?.complete) || Object.keys(profiling?.answers ?? {}).length > 0);

  const answeredPractices = dimensions.reduce((sum, dimension) => sum + dimension.answeredPractices, 0);
  const totalPractices = dimensions.reduce((sum, dimension) => sum + dimension.totalPractices, 0);
  const actions: OverviewAction[] = [];
  const unassigned = assessment.moduleAssignmentsEnabled ? teamModules?.filter(module => module.assignees.length === 0) ?? [] : [];
  if (manages && unassigned.length > 0) {
    actions.push({ kind: "assign", moduleNames: unassigned.map(module => module.name), onAssign: () => onTabChange("team") });
  }
  if (stage === "ready" && permissions?.canSubmit) {
    actions.push({ kind: "ready", answered: answeredPractices, total: totalPractices, team: true, busy: isPreparingReview || Boolean(isSubmitting), label: ta("reviewAndSubmit"), onClick: onReview });
  } else if (stage === "changes") {
    actions.push({
      kind: "changes", note: evaluatorInsight,
      changed: summary.flaggedCount - summary.outstandingFlaggedCount, total: summary.flaggedCount,
      resubmit: permissions?.canSubmit && requiredComplete && summary.outstandingFlaggedCount === 0
        ? { label: ta("reviewAndResubmit"), busy: isPreparingReview || isSubmitting, onClick: onReview } : undefined,
    });
  } else if (stage === "review") {
    actions.push({ kind: "review" });
  } else if (stage === "results") {
    actions.push({ kind: "results", onOpen: () => onTabChange("results") });
  }
  const showProgress = stage === "answering" || (stage === "changes" && !requiredComplete) ||
    (stage === "ready" && !actions.some(action => action.kind === "ready"));
  // Returned work has already been submitted: show its blockers even after a reload,
  // when the local record of visited practices is empty.
  const progressIssues = stage === "changes" ? sumAssessmentCompletionIssues(summary.dimensions) : summary.warningIssues;
  const warningModules = getDashboardWarningModules(modules, formData, evidenceFiles, stage === "changes" ? undefined : warningPracticeKeys ?? new Set());
  const showNextUp = activeTab === "overview" && !evaluationActive && Boolean(continueStep);
  const back = evaluationActive
    ? { href: "/curator/evaluate", label: nav("evaluations") }
    : { href: "/assessments", label: nav("myAssessments") };

  return (
    <div className="flex min-h-screen flex-col bg-slate-100">
      <AssessmentTopBar
        title={title}
        stage={stage}
        backHref={back.href}
        backLabel={back.label}
        beforeNavigate={beforeNavigateHome}
        tabsLabel={ta("dashboard")}
        presence={presence}
        actions={
          <>
            {!completed && saveStatus !== "saved" && (
              <AssessmentSaveIndicator status={saveStatus} error={saveError} onRetry={onRetrySave}
                className="order-last mb-2 w-full justify-center sm:order-none sm:mb-0 sm:w-auto" />
            )}
            {!evaluationActive && (
              <AssessmentAnswersExportMenu assessmentId={assessment.id} model={model} practiceSteps={practiceSteps}
                disabled={saveStatus !== "saved"} onError={setExportError} />
            )}
            {!evaluationActive && (
              <AssessmentBarButton label={ta("dashboardTour")} onClick={onStartTour}>
                <CircleHelp className="size-5" aria-hidden="true" />
              </AssessmentBarButton>
            )}
          </>
        }
        tabs={
          <>
            <AssessmentBarTab id="overview" label={ta("overview")} active={activeTab === "overview"} onSelect={() => onTabChange("overview")} />
            {teamPanel && <AssessmentBarTab id="team" label={ta("team")} count={teamCount} active={activeTab === "team"} onSelect={() => onTabChange("team")} />}
            {evaluationPanel && <AssessmentBarTab id="evaluation" label={ta("evaluation")} active={activeTab === "evaluation"} onSelect={() => onTabChange("evaluation")} />}
            {!completed && feedbackItemCount > 0 && (
              <AssessmentBarTab id="review" label={ta("feedback")} count={feedbackItemCount} active={activeTab === "review"} onSelect={() => onTabChange("review")} />
            )}
            {completed && <AssessmentBarTab id="results" label={ta("results")} active={activeTab === "results"} onSelect={() => onTabChange("results")} />}
            <AssessmentBarTab id="logs" label={ta("activity")} active={activeTab === "logs"} onSelect={() => onTabChange("logs")} />
          </>
        }
      />

      {tourInvitation && (
        <TourInvitation
          title={tourInvitation.title}
          description={tourInvitation.description}
          onAccept={onStartTour}
          onDismiss={onDismissTourInvitation}
          onDisableRecommendations={onDisableTourRecommendations}
        />
      )}

      {error && (
        <div role="alert" className="mx-auto w-full max-w-[1280px] px-4 pt-5 sm:px-6 lg:px-8">
          <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {error}
          </p>
        </div>
      )}

      {exportError && (
        <div role="alert" className="mx-auto w-full max-w-[1280px] px-4 pt-5 sm:px-6 lg:px-8">
          <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {ta("exportAnswersFailed")}
          </p>
        </div>
      )}

      {activeTab === "evaluation" ? evaluationPanel : activeTab === "team" && teamPanel ? teamPanel : activeTab === "overview" ? (
        evaluationActive && evaluation && onEvaluationQuestion ? (
          <EvaluatorOverview model={model} evaluation={evaluation} onQuestion={onEvaluationQuestion} sidebarContent={evidenceLifecycle} targetProfileContent={targetProfileContent} />
        ) : <AssessmentOverviewTab
          title={title}
          dimensions={dimensions}
          stage={stage}
          moduleHref={completed ? undefined : module => buildAssessmentModuleHref(module.dimension, module.module, routeContext ?? null)}
          team={team}
          viewerId={viewerId}
          myModuleIds={assessment.moduleAssignmentsEnabled ? new Set(practiceSteps.filter(step => canEditModule(assessment,step.module.id)).map(step => step.module.id!)) : undefined}
          lockedModules={lockedModules}
          actions={actions}
          sidebarContent={evidenceLifecycle}
          progress={showProgress ? {
            answered: answeredPractices, total: totalPractices, issues: progressIssues,
            modules: warningModules.map(module => ({ name: module.module.name, href: buildAssessmentModuleHref(module.dimension, module.module, routeContext ?? null) })),
            submitLine: permissions?.canSubmit ? ta("teamSubmitYou") : ta("teamSubmitAdmin"),
          } : null}
          target={showTarget ? { profiling, campaignOwned: Boolean(assessment.campaignId), onEdit: onEditProfiling } : null}
          activity={{
            assessmentId: assessment.id, campaignId: routeContext?.draftId ? undefined : routeContext?.campaignId ?? undefined, model,
            refreshKey: `${assessment.id}-${assessment.updatedAt ?? ""}`,
          }}
          about={{
            campaign: assessment,
            rows: aboutRows(ta, format, assessment, model, referenceDate ?? assessment.referenceDate),
            context: assessment.context?.trim() || undefined,
            onEdit: manages && onDetailsSaved ? () => setDetailsOpen(true) : undefined,
          }}
        />
      ) : activeTab === "review" ? (
        feedbackItemCount > 0 ? (
          <AssessmentFeedbackReviewTab
            lockedPracticeKeys={lockedPracticeKeys}
            evidenceFiles={evidenceFiles}
            onEvidenceItemsChange={onEvidenceItemsChange}
            readOnly={readOnly}
            practiceSteps={practiceSteps}
            formData={formData}
            routeContext={routeContext}
            questionEvaluations={questionEvaluations}
            respondentUpdatedResponseKeys={respondentUpdatedResponseKeys}
            onInputChange={onInputChange}
            onClearAnswer={onClearAnswer}
          />
        ) : null
      ) : activeTab === "results" ? (
        completed ? (
          <AssessmentResultsTab
            assessment={assessment}
            model={model}
            practiceSteps={practiceSteps}
          />
        ) : null
      ) : (
        <AssessmentLogsTab key={`${assessment?.id}-${assessment?.updatedAt}-${saveStatus}`} assessmentId={assessment?.id}
          campaignId={routeContext?.draftId ? undefined : routeContext?.campaignId} model={model} />
      )}

      {showNextUp && continueStep && (
        <div role="region" aria-label={ta("nextUp")} data-help-tour="assessment-dashboard-journey"
          className="sticky bottom-0 z-20 border-t border-slate-200 bg-white shadow-[0_-4px_16px_rgba(16,24,40,0.06)]">
          <div className="mx-auto flex w-full max-w-[1280px] items-center gap-3 px-4 py-2.5 sm:gap-4 sm:px-6 lg:px-8 lg:py-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-portal-700">{ta("nextUp")}</p>
              <p className="truncate text-sm font-bold text-slate-950 sm:text-[15px]">
                {continueLabel(continueStep)}
                <span className="hidden font-normal text-slate-500 sm:inline"> · {continueStep.module.name}</span>
              </p>
            </div>
            <Link href={buildAssessmentPracticeHref(continueStep, routeContext ?? null)}
              className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg bg-portal-action px-4 text-sm font-semibold text-white transition hover:bg-portal-action-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300 focus-visible:ring-offset-2">
              {ta("continue")} <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}

      {detailsOpen && onDetailsSaved && (
        <DetailsDialog assessment={assessment} onClose={() => setDetailsOpen(false)}
          onSaved={updated => { setDetailsOpen(false); onDetailsSaved(updated); }} />
      )}
    </div>
  );
}
