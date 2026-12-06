"use client";
import { useFormatter } from "next-intl";

import { useTranslations } from "next-intl";

import type { QuestionResponseValue } from "@/components/assessment/question-card";

import type {
  AssessmentData,
  AssessmentEvidenceInputItem,
  AssessmentResponse,
} from "@/api/types";
import QuestionEvidence from "@/components/assessment/QuestionEvidence";
import { cn } from "@/lib/utils";
import {
  Check,
  ChevronRight,
  Flag,
  MapPinned,
  PencilLine,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getPracticeEvidenceField, type AssessmentEvidenceByField } from "./assessmentEvidence";
import { isDependentQuestionDisabled } from "./assessmentFlowUtils";
import AssessmentQuestionCard from "./AssessmentQuestionCard";
import {
  buildAssessmentFeedbackReviewItems,
  isReviewedItemUpdated,
} from "./assessmentReviewFeedback";
import type { AssessmentRouteContext } from "./assessmentRoutes";
import { buildAssessmentModuleHref, buildAssessmentOverviewHref, buildAssessmentPracticeHref } from "./assessmentRoutes";
import type { AssessmentPracticeStep } from "./AssessmentStep";

type AssessmentFeedbackReviewTabProps = {
  readOnly?: boolean;
  lockedPracticeKeys?: ReadonlySet<string>;
  practiceSteps: AssessmentPracticeStep[];
  formData: AssessmentData;
  routeContext?: AssessmentRouteContext | null;
  questionEvaluations?: AssessmentResponse["questionEvaluations"];
  respondentUpdatedResponseKeys: ReadonlySet<string>;
  onInputChange: (field: string, value: QuestionResponseValue) => void;
  onClearAnswer: (field: string) => void;
  evidenceFiles?: AssessmentEvidenceByField;
  onEvidenceItemsChange?: (field: string, items: AssessmentEvidenceInputItem[]) => void;
};

export default function AssessmentFeedbackReviewTab({
  readOnly = false,
  lockedPracticeKeys,
  practiceSteps,
  formData,
  routeContext = null,
  questionEvaluations,
  respondentUpdatedResponseKeys,
  onInputChange,
  onClearAnswer,
  evidenceFiles = new Map(),
  onEvidenceItemsChange,
}: AssessmentFeedbackReviewTabProps) {
  const ta = useTranslations("assessment");
  const items = useMemo(
    () =>
      buildAssessmentFeedbackReviewItems(
        practiceSteps,
        questionEvaluations
      ),
    [practiceSteps, questionEvaluations]
  );
  const itemRefs = useRef(new Map<string, HTMLElement>());
  const scrollFrameRef = useRef<number | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const flaggedCount = items.filter(
    ({ evaluation }) => evaluation.validationStatus === "FLAGGED"
  ).length;
  const outstandingCount = items.filter(
    ({ evaluation }) =>
      evaluation.validationStatus === "FLAGGED" &&
      !isReviewedItemUpdated(evaluation, respondentUpdatedResponseKeys)
  ).length;
  const completedFlaggedCount = flaggedCount - outstandingCount;

  const updateActiveItem = useCallback(() => {
    if (items.length === 0) return;

    const pageAnchor = window.innerHeight * 0.5;
    let closestIndex = 0;
    let closestDistance = Number.POSITIVE_INFINITY;

    items.forEach((item, index) => {
      const element = itemRefs.current.get(item.fieldName);
      if (!element) return;
      const bounds = element.getBoundingClientRect();
      const distance =
        bounds.top <= pageAnchor && bounds.bottom >= pageAnchor
          ? 0
          : Math.min(
              Math.abs(bounds.top - pageAnchor),
              Math.abs(bounds.bottom - pageAnchor)
            );
      if (distance < closestDistance) {
        closestDistance = distance;
        closestIndex = index;
      }
    });

    setActiveIndex(closestIndex);
  }, [items]);

  useEffect(() => {
    const handleViewportChange = () => {
      if (scrollFrameRef.current !== null) return;
      scrollFrameRef.current = window.requestAnimationFrame(() => {
        scrollFrameRef.current = null;
        updateActiveItem();
      });
    };

    updateActiveItem();
    window.addEventListener("scroll", handleViewportChange, { passive: true });
    window.addEventListener("resize", handleViewportChange);
    return () => {
      window.removeEventListener("scroll", handleViewportChange);
      window.removeEventListener("resize", handleViewportChange);
      if (scrollFrameRef.current !== null) {
        window.cancelAnimationFrame(scrollFrameRef.current);
      }
    };
  }, [updateActiveItem]);

  const scrollToItem = (fieldName: string, index: number) => {
    setActiveIndex(index);
    itemRefs.current.get(fieldName)?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
      block: "center",
    });
  };

  if (items.length === 0) return null;

  return (
    <main
      id="assessment-panel-review"
      role="tabpanel"
      aria-labelledby="assessment-tab-review"
      className="mx-auto w-full max-w-5xl px-4 pb-16 pt-7 sm:px-6 lg:pt-9"
    >
      <header>
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-portal-50 text-portal-action">
            <MapPinned className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-950"> {ta("reviewFeedback")} </h1>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600"> {ta("reviewFeedbackHelp")} </p>
          </div>
        </div>
      </header>

      <ReviewProgressMap
        items={items}
        activeIndex={activeIndex}
        outstandingCount={outstandingCount}
        completedFlaggedCount={completedFlaggedCount}
        flaggedCount={flaggedCount}
        respondentUpdatedResponseKeys={respondentUpdatedResponseKeys}
        onItemSelect={scrollToItem}
      />

      <div className="mt-7 space-y-8">
        {items.map((item, index) => {
          const moduleLocked = lockedPracticeKeys?.has(item.step.key) ?? false;
          const respondentUpdated = isReviewedItemUpdated(
            item.evaluation,
            respondentUpdatedResponseKeys
          );

          return (
            <section
              key={item.fieldName}
              ref={(node) => {
                if (node) {
                  itemRefs.current.set(item.fieldName, node);
                } else {
                  itemRefs.current.delete(item.fieldName);
                }
              }}
              className="scroll-mt-44"
              aria-label={ta("reviewedItemPosition", { number: index + 1, total: items.length })}
            >
              <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <nav
                  className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500"
                  aria-label={ta("reviewedItemLocation", { number: index + 1 })}
                >
                  <Link href={`${buildAssessmentOverviewHref({ ...routeContext, tab: "overview" })}#assessment-dimension-${encodeURIComponent(item.step.dimension.id ?? "")}`} className="rounded font-semibold text-slate-700 hover:text-portal-700 hover:underline focus-visible:outline-portal-600">
                    {item.step.dimension.name}
                  </Link>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  <Link href={buildAssessmentModuleHref(item.step.dimension, item.step.module, routeContext)} className="rounded hover:text-portal-700 hover:underline focus-visible:outline-portal-600">{item.step.module.name}</Link>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  <Link href={buildAssessmentPracticeHref(item.step, routeContext)} className="rounded text-slate-700 hover:text-portal-700 hover:underline focus-visible:outline-portal-600">
                    {item.step.practice.name}
                  </Link>
                </nav>
                <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-400">
                  {ta("itemPosition", { number: index + 1, total: items.length })}
                </span>
              </div>

              {moduleLocked && <p role="status" className="mb-3 rounded-lg bg-slate-100 p-3 text-sm text-slate-600">{ta("lockedAnswerRetained")}</p>}
              <AssessmentQuestionCard readOnly={readOnly || moduleLocked}
                responseDetails={item.step.practice.id != null && item.question.id != null ? <QuestionEvidence
                  questionId={item.question.id} practiceId={item.step.practice.id}
                  items={evidenceFiles.get(getPracticeEvidenceField(item.step.practice.id)) || []}
                  questions={item.step.practice.questions}
                  inactiveQuestionIds={new Set(item.step.practice.questions.filter(question => isDependentQuestionDisabled(item.step, question, formData)).map(question => question.id!))}
                  inactive={isDependentQuestionDisabled(item.step, item.question, formData)} readOnly={readOnly || moduleLocked}
                  onItemsChange={onEvidenceItemsChange ? items => onEvidenceItemsChange(getPracticeEvidenceField(item.step.practice.id), items) : undefined} /> : undefined}
                question={item.question}
                practiceQuestions={item.step.practice.questions}
                fieldName={item.fieldName}
                value={formData[item.fieldName]}
                disabled={isDependentQuestionDisabled(
                  item.step,
                  item.question,
                  formData
                )}
                evaluation={item.evaluation}
                respondentUpdated={respondentUpdated}
                onInputChange={onInputChange}
                onClearAnswer={onClearAnswer}
              />

            </section>
          );
        })}
      </div>
      <div
        aria-hidden="true"
        className="h-[40vh] min-h-72 max-h-[720px]"
      />
    </main>
  );
}

function ReviewProgressMap({
  items,
  activeIndex,
  outstandingCount,
  completedFlaggedCount,
  flaggedCount,
  respondentUpdatedResponseKeys,
  onItemSelect,
}: {
  items: ReturnType<typeof buildAssessmentFeedbackReviewItems>;
  activeIndex: number;
  outstandingCount: number;
  completedFlaggedCount: number;
  flaggedCount: number;
  respondentUpdatedResponseKeys: ReadonlySet<string>;
  onItemSelect: (fieldName: string, index: number) => void;
}) {
  const format = useFormatter();
  const ta = useTranslations("assessment");
  const currentItem = items[Math.min(activeIndex, items.length - 1)];
  const updateProgress =
    flaggedCount === 0 ? 100 : (completedFlaggedCount / flaggedCount) * 100;

  return (
    <section
      className="sticky top-0 z-20 mt-6 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-md shadow-slate-950/[0.06] backdrop-blur sm:p-5"
      aria-label={ta("reviewPosition")}
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 items-center gap-3 lg:w-[230px] lg:shrink-0">
          <span
            className={cn(
              "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
              outstandingCount > 0
                ? "bg-orange-100 text-orange-700"
                : "bg-emerald-100 text-emerald-700"
            )}
          >
            {outstandingCount > 0 ? (
              <Flag className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Check className="h-4 w-4" aria-hidden="true" />
            )}
          </span>
          <div>
            <p className="text-sm font-bold text-slate-950">
              {flaggedCount === 0
                ? ta("noChanges")
                : outstandingCount > 0
                  ? ta("changesLeft", { count: outstandingCount })
                  : ta("requiredUpdatesComplete")}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {flaggedCount > 0
                ? ta("flaggedUpdated", { count: completedFlaggedCount, total: flaggedCount })
                : ta("adjustmentsContext")}
            </p>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-semibold text-slate-600"> {ta("updateProgress")} </span>
            <span className="font-semibold tabular-nums text-slate-500">
              {format.number(Math.round(updateProgress) / 100, { style: "percent" })}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className={cn(
                "h-full rounded-full transition-[width] duration-300",
                outstandingCount > 0 ? "bg-orange-500" : "bg-emerald-500"
              )}
              style={{ width: `${updateProgress}%` }}
            />
          </div>
          <p className="mt-2 truncate text-xs text-slate-500">
            <span className="font-semibold text-slate-700">
              {ta("itemPosition", { number: activeIndex + 1, total: items.length })}
            </span>
            {currentItem && (
              <>
                {" · "}
                {currentItem.step.dimension.name}
                {" / "}
                {currentItem.step.module.name}
                {" / "}
                {currentItem.step.practice.name}
              </>
            )}
          </p>
        </div>
      </div>

      <div
        className="mt-4 p-2 flex gap-1.5 overflow-x-auto pb-1"
        aria-label={ta("reviewedMap")}
      >
        {items.map((item, index) => {
          const updated = isReviewedItemUpdated(
            item.evaluation,
            respondentUpdatedResponseKeys
          );
          const adjusted = item.evaluation.validationStatus === "ADJUSTED";
          const statusLabel = adjusted
            ? ta("adjustedByEvaluatorLower")
            : updated
              ? "updated"
              : ta("needsChangesLower");

          return (
            <button
              key={item.fieldName}
              type="button"
              onClick={() => onItemSelect(item.fieldName, index)}
              aria-label={ta("goToReviewedItem", { number: index + 1, status: statusLabel })}
              aria-current={index === activeIndex ? "step" : undefined}
              title={ta("reviewedItemStatus", { number: index + 1, status: statusLabel })}
              className={cn(
                "flex h-7 min-w-7 shrink-0 items-center justify-center rounded-md border px-1.5 text-[11px] font-bold tabular-nums transition focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400 focus-visible:ring-offset-2",
                adjusted
                  ? "border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100"
                  : updated
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    : "border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100",
                index === activeIndex &&
                  "ring-2 ring-portal-500 ring-offset-2"
              )}
            >
              {adjusted ? (
                <PencilLine className="h-3 w-3" aria-hidden="true" />
              ) : (
                index + 1
              )}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-medium text-slate-500">
        {outstandingCount > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-orange-500" /> {ta("needsUpdate")} </span>
        )}
        {completedFlaggedCount > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> {ta("updated")} </span>
        )}
        {items.some(
          ({ evaluation }) => evaluation.validationStatus === "ADJUSTED"
        ) && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-cyan-500" /> {ta("adjustedByEvaluator")} </span>
        )}
        <span className="ml-auto hidden text-slate-400 sm:inline"> {ta("selectItem")} </span>
      </div>
    </section>
  );
}
