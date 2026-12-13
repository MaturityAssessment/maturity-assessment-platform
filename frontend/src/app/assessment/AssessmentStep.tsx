"use client";

import type { QuestionResponseValue } from "@/components/assessment/question-card";

import type {
  AssessmentData,
  AssessmentEvidenceInputItem,
  Dimension,
  MaturityLevel,
  Module,
  Practice,
  Question,
  QuestionEvaluationResponse,
  QuestionLastEditor,
} from "@/api/types";
import { AgentChatModal } from "@/components";
import PracticeEvidence from "@/components/assessment/PracticeEvidence";
import QuestionEvidence from "@/components/assessment/QuestionEvidence";
import { cn } from "@/lib/utils";
import { Flag, List } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { buildAssessmentAssistantContext } from "./assessmentAssistantContext";
import type { AssessmentEvidenceByField } from "./assessmentEvidence";
import { getPracticeEvidenceField, hydrateEvidenceByField } from "./assessmentEvidence";
import {
  getAssessmentPracticeProgress,
  getAssessmentPracticeRouteChangeAction,
  getFieldName,
  isDependentQuestionDisabled,
} from "./assessmentFlowUtils";
import AssessmentNextBar, { type AssessmentNextAction } from "./AssessmentNextBar";
import AssessmentQuestionCard from "./AssessmentQuestionCard";
import type { AssessmentQuestionTourTargetIndexes } from "./assessmentTour";
import QuestionEvaluationControls from "./evaluation/QuestionEvaluationControls";
import type { EvaluationController } from "./evaluation/useEvaluation";

export interface AssessmentPracticeStep {
  key: string;
  dimension: Dimension;
  module: Module;
  practice: Practice;
}

interface AssessmentStepProps {
  assessmentContext?: import("./assessmentAssistantContext").AssessmentAssistantContextInput["assessment"];
  currentEvidenceFreshness?: import("@/api/types").EvidenceFreshnessSummary;
  historicalEvidenceValidity?: import("@/api/types").EvidenceFreshnessSummary;
  readOnly?: boolean;
  evaluationController?: EvaluationController;
  maturityLevels?: MaturityLevel[];
  modelName: string;
  modelMaxLevel: number;
  /** The module's practices, in order. */
  practiceSteps: AssessmentPracticeStep[];
  activePracticeKey: string;
  formData: AssessmentData;
  evidenceFiles: AssessmentEvidenceByField;
  questionEvaluations?: Record<string, QuestionEvaluationResponse>;
  questionLastEditors?: Record<string, QuestionLastEditor>;
  respondentUpdatedResponseKeys: ReadonlySet<string>;
  outstandingFlaggedCount: number;
  assistantEnabled: boolean;
  questionTourTargetIndexes: AssessmentQuestionTourTargetIndexes;
  nextModuleName: string | null;
  /** Someone reading a practice they do not answer: their own next practice, offered in the bar. */
  yourNext?: { name: string; detail?: string; onOpen: () => void } | null;
  /** Reviewers keep their own bar. */
  showNextBar?: boolean;
  /** Small screens: opens the contents drawer. */
  onOpenContents?: () => void;
  onModuleOverview: () => void;
  onNextModule: (() => void) | null;
  onPracticeSelect: (practiceKey: string) => void;
  onInputChange: (field: string, value: QuestionResponseValue) => void;
  onClearAnswer: (field: string) => void;
  onEvidenceItemsChange: (
    field: string,
    items: AssessmentEvidenceInputItem[]
  ) => void;
  onOverview: () => void;
  onReview?: () => void;
  preparingReview?: boolean;
  submissionHandoff?: boolean;
}

export default function AssessmentStep({
  assessmentContext,
  readOnly = false,
  currentEvidenceFreshness,
  historicalEvidenceValidity,
  evaluationController,
  maturityLevels = [],
  modelName,
  modelMaxLevel,
  practiceSteps,
  activePracticeKey,
  formData,
  evidenceFiles,
  questionEvaluations,
  questionLastEditors,
  respondentUpdatedResponseKeys,
  outstandingFlaggedCount,
  assistantEnabled,
  questionTourTargetIndexes,
  nextModuleName,
  yourNext,
  showNextBar = true,
  onOpenContents,
  onModuleOverview,
  onNextModule,
  onPracticeSelect,
  onInputChange,
  onClearAnswer,
  onEvidenceItemsChange,
  onOverview,
  onReview,
  preparingReview,
  submissionHandoff,
}: AssessmentStepProps) {
  const ta = useTranslations("assessment");
  const practiceSectionRefs = useRef(new Map<string, HTMLElement>());
  const pendingPracticeKeyRef = useRef<string | null>(null);
  const historyNavigationRef = useRef(false);
  const activePracticeKeyRef = useRef(activePracticeKey);
  const [visiblePracticeKey, setVisiblePracticeKey] =
    useState(activePracticeKey);
  const [animatePracticeTransition, setAnimatePracticeTransition] =
    useState(false);
  const [assistantContext, setAssistantContext] = useState<string | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const assistant = useTranslations("assistant");

  activePracticeKeyRef.current = activePracticeKey;

  const scrollToPractice = useCallback(
    (practiceKey: string, behavior: ScrollBehavior) => {
      const targetSection = practiceSectionRefs.current.get(practiceKey);
      if (!targetSection) return;

      targetSection.scrollTop = 0;
      setAnimatePracticeTransition(behavior === "smooth");
      setVisiblePracticeKey(practiceKey);
    },
    []
  );

  const selectPractice = useCallback(
    (practiceKey: string) => {
      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      pendingPracticeKeyRef.current =
        practiceKey === activePracticeKeyRef.current ? null : practiceKey;
      scrollToPractice(practiceKey, reducedMotion ? "auto" : "smooth");
      onPracticeSelect(practiceKey);
    },
    [onPracticeSelect, scrollToPractice]
  );

  useEffect(() => {
    if (historyNavigationRef.current) {
      historyNavigationRef.current = false;
      pendingPracticeKeyRef.current = null;
    } else {
      const routeAction = getAssessmentPracticeRouteChangeAction(
        activePracticeKey,
        null,
        pendingPracticeKeyRef.current
      );

      if (routeAction === "acknowledge-explicit") {
        pendingPracticeKeyRef.current = null;
        return;
      }
      if (routeAction === "await-internal-route") return;
    }

    const frame = window.requestAnimationFrame(() => {
      scrollToPractice(activePracticeKey, "auto");
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activePracticeKey, scrollToPractice]);

  useEffect(() => {
    const handleHistoryNavigation = () => {
      historyNavigationRef.current = true;
    };

    window.addEventListener("popstate", handleHistoryNavigation);
    return () =>
      window.removeEventListener("popstate", handleHistoryNavigation);
  }, []);

  const moduleName = practiceSteps[0]?.module.name ?? ta("module");
  const displayedEvidence = evaluationController
    ? hydrateEvidenceByField(evaluationController.evidence, practiceSteps) : evidenceFiles;
  const visiblePracticeIndex = Math.max(
    0,
    practiceSteps.findIndex((step) => step.key === visiblePracticeKey)
  );

  const openAssistant = (
    step: AssessmentPracticeStep,
    question: Question,
    evaluation?: QuestionEvaluationResponse
  ) => {
    setAssistantOpen(true);
    setAssistantContext(
      buildAssessmentAssistantContext({
        assessment: assessmentContext,
        modelName,
        dimensionName: step.dimension.name,
        moduleName: step.module.name,
        practiceName: step.practice.name,
        practiceDescription: step.practice.description,
        question,
        modelMaxLevel,
        evaluation,
      })
    );
  };

  const visibleStep = practiceSteps[visiblePracticeIndex];
  const nextBar = showNextBar && visibleStep ? buildNextBar(visibleStep, visiblePracticeIndex) : null;

  function buildNextBar(step: AssessmentPracticeStep, index: number) {
    if (readOnly && yourNext) {
      return {
        label: ta("workspace.yourNextPractice"), title: yourNext.name, detail: yourNext.detail,
        action: { label: ta("workspace.continue"), onClick: yourNext.onOpen } as AssessmentNextAction,
      };
    }
    const progress = getAssessmentPracticeProgress(step, formData, displayedEvidence);
    const issues = [
      progress.missingRequiredAnswerCount > 0 && ta("workspace.requiredLeft", { count: progress.missingRequiredAnswerCount }),
      progress.invalidAnswerCount > 0 && ta("invalidAnswers", { count: progress.invalidAnswerCount }),
      progress.missingEvidenceCount > 0 && ta("missingEvidence", { count: progress.missingEvidenceCount }),
    ].filter(Boolean).join(" · ");
    const nextPractice = practiceSteps[index + 1];
    const action: AssessmentNextAction = nextPractice
      ? { label: ta("workspace.nextPractice"), hint: nextPractice.practice.name, onClick: () => selectPractice(nextPractice.key) }
      : nextModuleName && onNextModule
        ? { label: ta("workspace.nextModule"), hint: nextModuleName, onClick: onNextModule }
        : onReview
          ? { label: ta("reviewAndSubmit"), onClick: onReview, disabled: preparingReview }
          : { label: ta("backOverviewShort"), icon: "overview", onClick: onOverview };
    return {
      label: ta("workspace.thisPractice"),
      title: ta("workspace.answeredOf", { answered: progress.answeredCount, total: progress.totalEnabledQuestions }),
      detail: outstandingFlaggedCount > 0
        ? <span className="font-semibold text-orange-700">{ta("flaggedRemaining", { count: outstandingFlaggedCount })}</span>
        : !readOnly && issues
          ? <span className="font-semibold text-amber-700">{issues}</span>
          : submissionHandoff ? ta("submissionHandoff") : undefined,
      action,
    };
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div
        data-practice-pager
        className="relative min-h-0 min-w-0 flex-1 overflow-clip"
        aria-label={ta("modulePractices", { name: moduleName })}
      >
        {practiceSteps.map((step, practiceIndex) => {
          const headingId = `practice-${practiceIndex}-heading`;
          const isVisible = step.key === visiblePracticeKey;
          const evidenceRequired = Boolean(step.practice.requiresEvidence || step.practice.evidenceRequirements?.some(item => item.required)) &&
            step.practice.questions.some((question) => !isDependentQuestionDisabled(step, question, formData));
          const inactiveQuestionIds = new Set(step.practice.questions
            .filter(question => isDependentQuestionDisabled(step, question, formData)).map(question => question.id!));
          const practiceEvidence = displayedEvidence.get(getPracticeEvidenceField(step.practice.id)) || [];
          const stepProgress = getAssessmentPracticeProgress(step, formData, displayedEvidence);

          return (
            <section
              key={step.key}
              ref={(node) => {
                if (node) {
                  // React 18 does not serialize the boolean inert attribute.
                  node.inert = !isVisible;
                  practiceSectionRefs.current.set(step.key, node);
                } else {
                  practiceSectionRefs.current.delete(step.key);
                }
              }}
              data-practice-key={step.key}
              data-practice-scroll
              className={cn(
                "absolute inset-0 h-full min-h-0 overflow-y-auto overscroll-y-contain px-4 pb-10 pt-4 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-slate-300 hover:scrollbar-thumb-slate-400 sm:px-10 sm:pt-7",
                animatePracticeTransition &&
                  "transform-gpu transition-transform duration-500 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                practiceIndex < visiblePracticeIndex && "-translate-y-full",
                practiceIndex === visiblePracticeIndex && "translate-y-0",
                practiceIndex > visiblePracticeIndex && "translate-y-full"
              )}
              aria-labelledby={headingId}
              aria-hidden={!isVisible}
            >
              <div className="mx-auto flex min-h-full w-full max-w-[800px] flex-col">
                <header className="pb-5 sm:pb-6">
                  {onOpenContents && (
                    <button type="button" onClick={onOpenContents}
                      className="mb-3 inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400 lg:hidden">
                      <List className="size-4" aria-hidden="true" />{ta("workspace.allPractices")}
                    </button>
                  )}
                  <p className="hidden text-[13px] font-semibold text-portal-700 lg:block">
                    {ta("workspace.practicePosition", { number: practiceIndex + 1, total: practiceSteps.length })}
                    {" · "}
                    <button type="button" onClick={onModuleOverview}
                      className="rounded font-semibold hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300">
                      {step.module.name}
                    </button>
                  </p>
                  <h2
                    id={headingId}
                    className="mt-1 text-[22px] font-bold leading-tight tracking-tight text-slate-950 sm:text-[26px]"
                  >
                    {step.practice.name}
                  </h2>
                  {step.practice.description && (
                    <p className="mt-1.5 max-w-[680px] whitespace-pre-wrap break-words text-sm leading-6 text-slate-600 sm:text-[15px]">
                      {step.practice.description}
                    </p>
                  )}
                  {stepProgress.totalEnabledQuestions > 0 && (
                    <div className="mt-3.5 flex max-w-[320px] items-center gap-2.5">
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-portal-100" aria-hidden="true">
                        <span className="block h-full rounded-full bg-portal-600 transition-[width]"
                          style={{ width: `${(stepProgress.answeredCount / stepProgress.totalEnabledQuestions) * 100}%` }} />
                      </span>
                      <span className="whitespace-nowrap text-[13px] text-slate-500">
                        {ta("workspace.answeredOf", { answered: stepProgress.answeredCount, total: stepProgress.totalEnabledQuestions })}
                      </span>
                    </div>
                  )}
                  {outstandingFlaggedCount > 0 && (
                    <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-800">
                      <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                      {ta("flaggedRemaining", { count: outstandingFlaggedCount })}
                    </p>
                  )}
                </header>

                <div className="space-y-4">
                  {step.practice.questions.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600"> {ta("practiceNoQuestions")} </div>
                  ) : (
                    step.practice.questions.map((question, questionIndex) => {
                      const fieldName = getFieldName(step, question);
                      const disabled = isDependentQuestionDisabled(
                        step,
                        question,
                        formData
                      );
                      const evaluation = questionEvaluations?.[fieldName];
                      const helpTourTargets = isVisible
                        ? {
                            question:
                              questionTourTargetIndexes.question ===
                              questionIndex,
                            requirements:
                              questionTourTargetIndexes.requirements ===
                              questionIndex,
                            actions:
                              questionTourTargetIndexes.actions ===
                              questionIndex,
                            guidance:
                              questionTourTargetIndexes.guidance ===
                              questionIndex,
                          }
                        : undefined;

                      const reviewQuestion = evaluationController?.questions.find(q => q.responseKey === fieldName);
                      const reviewControls = (part: "actions" | "score" | "note") => reviewQuestion && evaluationController ? (
                        <fieldset disabled={!evaluationController.editable || evaluationController.busy}>
                          <QuestionEvaluationControls part={part} question={reviewQuestion}
                            review={evaluationController.reviews[fieldName] || { reviewerNote: "" }}
                            scoreOptions={Array.from({ length: modelMaxLevel }, (_, i) => ({ value: i + 1, label: ta("levelName", { level: i + 1, name: maturityLevels.find(l => l.number === i + 1)?.name ? `: ${maturityLevels.find(l => l.number === i + 1)!.name}` : "" }) }))}
                            onChange={evaluationController.updateReview} />
                        </fieldset>
                      ) : undefined;

                      return (
                        <div key={fieldName} id={`evaluation-question-${fieldName}`} tabIndex={-1}>
                        <AssessmentQuestionCard
                          readOnly={readOnly}
                          headerActions={reviewControls("actions")}
                          responseDetails={<>
                            {reviewControls("score")}
                            {step.practice.id != null && question.id != null && <QuestionEvidence part="links"
                              questionId={question.id} practiceId={step.practice.id} items={practiceEvidence} evidenceRequirements={step.practice.evidenceRequirements}
                              questions={step.practice.questions} inactiveQuestionIds={inactiveQuestionIds}
                              inactive={disabled} readOnly={readOnly || Boolean(evaluationController)}
                              onDownload={evaluationController?.download}
                              onItemsChange={items => onEvidenceItemsChange(getPracticeEvidenceField(step.practice.id), items)} />}
                          </>}
                          actions={step.practice.id != null && question.id != null && !readOnly && !evaluationController ? <QuestionEvidence part="add"
                            questionId={question.id} practiceId={step.practice.id} items={practiceEvidence} evidenceRequirements={step.practice.evidenceRequirements}
                            questions={step.practice.questions} inactiveQuestionIds={inactiveQuestionIds} inactive={disabled}
                            onItemsChange={items => onEvidenceItemsChange(getPracticeEvidenceField(step.practice.id), items)} /> : undefined}
                          number={questionIndex + 1}
                          footer={reviewControls("note")}
                          question={question}
                          practiceQuestions={step.practice.questions}
                          fieldName={fieldName}
                          value={formData[fieldName]}
                          disabled={disabled}
                          evaluation={evaluationController ? undefined : evaluation}
                          lastEditor={question.id == null ? undefined : questionLastEditors?.[question.id]}
                          respondentUpdated={Boolean(
                            evaluation?.respondentUpdated ||
                              respondentUpdatedResponseKeys.has(fieldName)
                          )}
                          helpTourTargets={helpTourTargets}
                          onAskAssistant={
                            assistantEnabled
                              ? () => openAssistant(step, question, evaluation)
                              : undefined
                          }
                          onInputChange={onInputChange}
                          onClearAnswer={onClearAnswer}
                        />

                        </div>
                      );
                    })
                  )}
                </div>

                {step.practice.id != null && (
                  <section aria-label={ta("practiceEvidence")} className="mt-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15px] font-bold text-slate-900">{ta("practiceEvidence")}</h3>
                      {evidenceRequired
                        ? <span className="rounded-full bg-portal-50 px-2 py-px text-xs font-semibold text-portal-800">{ta("required")}</span>
                        : <span className="rounded-full border border-slate-200 px-2 py-px text-xs font-semibold text-slate-600">{ta("workspace.optional")}</span>}
                    </div>
                    <p className="mb-3 mt-1 text-[13px] leading-5 text-slate-500">{ta("practiceEvidenceHelp")}</p>
                    <PracticeEvidence currentEvidenceFreshness={currentEvidenceFreshness} historicalEvidenceValidity={historicalEvidenceValidity} practice={step.practice} readOnly={readOnly || Boolean(evaluationController)}
                      questions={step.practice.questions} inactiveQuestionIds={inactiveQuestionIds}
                      items={practiceEvidence} required={evidenceRequired} onDownload={evaluationController?.download}
                      onItemsChange={items => onEvidenceItemsChange(getPracticeEvidenceField(step.practice.id), items)} />
                  </section>
                )}
              </div>
            </section>
          );
        })}
      </div>
      {nextBar && <AssessmentNextBar {...nextBar} />}

      {assistantEnabled && (
        <AgentChatModal
          isOpen={assistantOpen}
          onClose={() => setAssistantOpen(false)}
          context="assessment"
          contextDetails={assistantContext ?? undefined}
          title={assistant("itemHelp")}
        />
      )}
    </div>
  );
}
