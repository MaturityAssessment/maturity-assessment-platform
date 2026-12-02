"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { isNotApplicableAnswer } from "@/lib/notApplicable";
import {
  Check,
  Edit3,
  Flag,
  MessageSquarePlus,
} from "lucide-react";
import Tippy from "@tippyjs/react";
import type { QuestionEvaluationStatus } from "@/api/types";
import { TEXT_LIMITS } from "@/config/textLimits";
import { cn } from "@/lib/utils";
import type { EvaluationQuestion, QuestionReviewDraft } from "./types";

interface QuestionEvaluationControlsProps {
  part?: "all" | "actions" | "score" | "note";
  question: EvaluationQuestion;
  review: QuestionReviewDraft;
  scoreOptions: Array<{ value: number; label: string }>;
  onChange: (responseKey: string, review: QuestionReviewDraft) => void;
}

export default function QuestionEvaluationControls({
  part = "all",
  question,
  review,
  scoreOptions,
  onChange,
}: QuestionEvaluationControlsProps) {
  const t = useTranslations("evaluation");
  const format = useFormatter();
  const tc = useTranslations("assessment");
  const [noteExpanded, setNoteExpanded] = useState(
    Boolean(review.reviewerNote)
  );
  const needsScore =
    question.requiresManualScore || review.validationStatus === "ADJUSTED";
  const needsNote =
    review.validationStatus === "ADJUSTED" ||
    review.validationStatus === "FLAGGED";
  const showNote = noteExpanded || needsNote || Boolean(review.reviewerNote);
  const notApplicable = isNotApplicableAnswer(question.responseValue);
  const isBoolean = question.question.type === "boolean";
  const isScale = question.question.type === "likert";
  const isMultipleChoice = question.question.type === "multiple_choice";
  const isMultipleSelection = question.question.type === "multiple_selection";
  const usesNormalizedInput = notApplicable || isMultipleSelection ||
    question.question.type === "numeric" ||
    question.question.type === "percentage";
  const isRangeQuestion =
    question.question.type === "numeric" ||
    question.question.type === "percentage";
  const scalePointCount = question.question.scalePointCount ?? 5;
  const manualScoreOptions = isBoolean
    ? [
        { value: 0, label: t("incorrect") },
        { value: 1, label: t("correct") },
      ]
    : isScale
      ? Array.from({ length: scalePointCount }, (_, index) => {
          const point = index + 1;
          const ascendingScore = index / (scalePointCount - 1);
          const value = question.question.scaleHighPointIsMaximum ?? true
            ? ascendingScore
            : 1 - ascendingScore;
          const endpointLabel =
            point === 1
              ? question.question.scaleMinLabel
              : point === scalePointCount
                ? question.question.scaleMaxLabel
                : undefined;
          return {
            value,
            label: endpointLabel?.trim() ? t("pointWithLabel", { point, label: endpointLabel }) : t("point", { point }),
          };
        })
    : isMultipleChoice
      ? (question.question.choices ?? []).map((choice) => ({
          value: choice.score,
          label: choice.label,
        }))
      : scoreOptions;

  const update = (patch: Partial<QuestionReviewDraft>) => {
    onChange(question.responseKey, { ...review, ...patch });
  };
  const toggleStatus = (status: QuestionEvaluationStatus) => {
    const nextStatus =
      review.validationStatus === status ? undefined : status;
    update({
      validationStatus: nextStatus,
      manualScore:
        nextStatus === "ADJUSTED" || question.requiresManualScore
          ? review.manualScore
          : undefined,
    });
  };

  return (
    <>
      {(part === "all" || part === "actions") && (

      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex flex-wrap shrink-0 items-center gap-2">
          <button
            type="button"
            aria-pressed={review.validationStatus === "ACCEPTED"}
            onClick={() => toggleStatus("ACCEPTED")}
            className={cn(
              "inline-flex h-9 items-center gap-1 rounded-md border px-3 text-xs font-semibold",
              review.validationStatus === "ACCEPTED"
                ? "border-emerald-600 bg-emerald-600 text-white"
                : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
            )}
          >
            <Check className="h-3.5 w-3.5" />
            {t("accept")}
          </button>
          <button
            type="button"
            aria-pressed={review.validationStatus === "ADJUSTED"}
            onClick={() => toggleStatus("ADJUSTED")}
            className={cn(
              "inline-flex h-9 items-center gap-1 rounded-md border px-3 text-xs font-semibold",
              review.validationStatus === "ADJUSTED"
                ? "border-amber-600 bg-amber-600 text-white"
                : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
            )}
          >
            <Edit3 className="h-3.5 w-3.5" />
            {t("adjust")}
          </button>
          <Tippy content={t("flagHelp")}>
            <button
              type="button"
              aria-pressed={review.validationStatus === "FLAGGED"}
              onClick={() => toggleStatus("FLAGGED")}
              className={cn(
                "inline-flex h-9 items-center justify-center gap-1 rounded-md border px-3 text-xs font-semibold",
                review.validationStatus === "FLAGGED"
                  ? "border-red-600 bg-red-600 text-white"
                  : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
              )}
              aria-label={t("flagLabel")}
            >
              <Flag className="h-4 w-4" />
              {t("flag")}
            </button>
          </Tippy>
        </div>
      </div>
      )}

      {(part === "all" || part === "score") && <>
        <p className="mt-2 text-xs font-medium text-gray-600">
          {question.initialScore != null
            ? notApplicable
              ? t("initialNaScore", { score: format.number(question.initialScore, { maximumFractionDigits: 20 }) })
              : isBoolean
              ? t("initialBoolean", { score: question.initialScore === 1 ? "correct" : "incorrect" })
              : isScale
                ? t("initialScale")
              : isMultipleChoice
                ? t("initialChoice")
              : isMultipleSelection
                ? t("initialCumulative", { score: format.number(question.initialScore, { maximumFractionDigits: 20 }) })
              : isRangeQuestion
                ? t("initialNumeric")
              : t("initialScore", { score: format.number(question.initialScore, { maximumFractionDigits: 20 }) })
            : t("notAutomaticallyScored")}
        </p>

          {needsScore && (
          <section className="mt-3 max-w-sm">
            <div className="mb-2 flex items-center justify-between gap-2">
              <label
                htmlFor={`score-${question.responseKey}`}
                className="text-sm font-semibold text-gray-900"
              >
                {notApplicable
                  ? t("manualNormalized")
                  : isBoolean
                  ? t("manualResult")
                  : isScale
                    ? t("manualPoint")
                    : isMultipleChoice
                      ? t("manualOption")
                    : usesNormalizedInput
                      ? t("manualNormalized")
                    : t("manualScore")}
              </label>
              <span className="text-xs font-medium text-red-600">
                {tc("required")}
              </span>
            </div>
            {usesNormalizedInput ? (
              <input
                id={`score-${question.responseKey}`}
                type="number"
                min={0}
                max={1}
                step="0.01"
                value={review.manualScore ?? ""}
                onChange={(event) =>
                  update({
                    manualScore: event.target.value
                      ? Number(event.target.value)
                      : undefined,
                  })
                }
                placeholder={t("normalizedPlaceholder")}
                className="h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            ) : (
              <select
                id={`score-${question.responseKey}`}
                value={review.manualScore ?? ""}
                onChange={(event) =>
                  update({
                    manualScore: event.target.value
                      ? Number(event.target.value)
                      : undefined,
                  })
                }
                className="h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">
                  {isBoolean
                    ? t("selectResult")
                    : isScale
                      ? t("selectPoint")
                      : isMultipleChoice
                        ? t("selectOption")
                        : t("selectLevel")}
                </option>
                {manualScoreOptions.map((score, index) => (
                  <option key={`${score.value}-${index}`} value={score.value}>
                    {score.label}
                  </option>
                ))}
              </select>
            )}
          </section>
          )}

      </>}
      {(part === "all" || part === "note") && <section className="border-t border-slate-200/80 bg-slate-50/80 px-5 py-4 sm:px-6">
            {!showNote ? (
              <button
                type="button"
                onClick={() => setNoteExpanded(true)}
                className="inline-flex h-9 items-center gap-2 rounded-md border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                <MessageSquarePlus className="h-4 w-4" />
                {t("addNote")}
              </button>
            ) : (
              <>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label
                    htmlFor={`note-${question.responseKey}`}
                    className="text-sm font-semibold text-gray-900"
                  >
                    {t("reviewerNote")}
                  </label>
                  {needsNote && (
                    <span className="text-xs font-medium text-red-600">
                      {tc("required")}
                    </span>
                  )}
                </div>
                <textarea
                  id={`note-${question.responseKey}`}
                  value={review.reviewerNote}
                  maxLength={TEXT_LIMITS.description}
                  onChange={(event) =>
                    update({ reviewerNote: event.target.value })
                  }
                  rows={3}
                  className="w-full resize-y border-0 border-b border-gray-300 bg-transparent px-0 py-2 text-sm text-gray-900 outline-none focus:border-blue-600 focus:ring-0"
                  placeholder={t("notePlaceholder")}
                />
              </>
            )}
          </section>}
    </>
  );
}
