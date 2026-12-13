"use client";
import { useFormatter } from "next-intl";

import type { AssessmentTranslator } from "@/app/assessment/assessmentMessages";
import { useTranslations } from "next-intl";

import { getSingleChoiceIndex } from "./singleChoiceResponse";

import type {
  AssessmentData,
  AssessmentResponse,
  MaturityModel,
  Question,
  QuestionEvaluationResponse,
} from "@/api/types";
import EvidenceUpload from "@/components/assessment/EvidenceUpload";
import QuestionEvidence from "@/components/assessment/QuestionEvidence";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  CheckCircle2,
  Flag,
  LockKeyhole,
  PencilLine,
  Send,
} from "lucide-react";
import { AssessmentPracticeStep } from "./AssessmentStep";
import type { AssessmentEvidenceByField } from "./assessmentEvidence";
import { getPracticeEvidenceField } from "./assessmentEvidence";
import {
  getAssessmentCompletionIssueLabel,
  getFieldName,
  isAnswered,
  isDependentQuestionDisabled,
} from "./assessmentFlowUtils";
import { buildSubmissionReview } from "./assessmentSubmissionReview";
import { canEditModule, type CollaborationState } from "./sharedAssessments";

interface ReviewStepProps {
  assessment: AssessmentResponse;
  activeEditors: CollaborationState["practices"];
  acknowledged: boolean;
  onAcknowledge: (value: boolean) => void;
  stale: boolean;
  refreshing: boolean;
  canSubmit: boolean;
  onRefresh: () => void;
  onEdit: (step: AssessmentPracticeStep) => void;
  onEditProfile?: () => void;
  maturityModel: MaturityModel;
  practiceSteps: AssessmentPracticeStep[];
  formData: AssessmentData;
  evidenceFiles: AssessmentEvidenceByField;
  questionEvaluations?: Record<string, QuestionEvaluationResponse>;
  respondentUpdatedResponseKeys: ReadonlySet<string>;
  changesRequested: boolean;
  isSubmitting: boolean;
  backLabel?: string;
  onBack: () => void;
  onSubmit: () => void;
}

export default function ReviewStep({
  assessment, activeEditors, acknowledged, onAcknowledge, stale, refreshing, canSubmit, onRefresh, onEdit, onEditProfile,
  maturityModel,
  practiceSteps,
  formData,
  evidenceFiles,
  questionEvaluations,
  respondentUpdatedResponseKeys,
  changesRequested,
  isSubmitting,
  backLabel,
  onBack,
  onSubmit,
}: ReviewStepProps) {
  const ta = useTranslations("assessment");
  const review = buildSubmissionReview(maturityModel, assessment);
  const profileName = assessment.campaignId ? assessment.targetProfile?.name
    : assessment.profiling?.complete && assessment.profiling.profileId ? assessment.profiling.profileName : undefined;
  const dimensions = maturityModel.dimensions.map((dimension) => ({
    dimension,
    steps: practiceSteps.filter((step) => step.dimension === dimension),
  }));

  return (
    <section className="space-y-5">
      <div className="rounded-lg border border-blue-100 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
              <CheckCircle2 className="h-4 w-4" />
              {ta("reviewAndSubmit")}
            </div>
            <h1 className="mt-3 text-2xl font-semibold text-gray-950">
              {changesRequested
                ? ta("reviewYourUpdates")
                : ta("reviewYourAssessment")}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-600">
              {changesRequested
                ? ta("reviewBeforeResubmit")
                : ta("reviewBeforeSubmit")}
            </p>
          </div>
          <div className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
            <span className="font-semibold text-gray-950">
              {maturityModel.name}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-lg border bg-white p-5">
        <p className="font-semibold">{assessment.name} {assessment.assessedOrganizationName && `· ${assessment.assessedOrganizationName}`}</p>
        <p>{ta(maturityModel.autoEvaluated !== false ? "submissionAutomatic" : "submissionManual")}</p>
        <p>{profileName ? ta("submissionProfile", { name: profileName }) : ta("submissionNoProfile")}</p>
        {!profileName && onEditProfile && <Button variant="outline" onClick={onEditProfile}>{ta("submissionChooseProfile")}</Button>}
        {stale && <div role="alert" className="rounded-lg bg-amber-50 p-3"><p>{ta("submissionChanged")}</p><Button type="button" onClick={onRefresh} disabled={refreshing}>{ta("reviewUpdatedAnswers")}</Button></div>}
        {!review.ready && <div role="alert" className="rounded-lg bg-amber-50 p-3"><p className="font-semibold">{ta("submissionBlocked")}</p><ul className="mt-2 space-y-2">{review.blockers.map(({ step, issues, outstanding, locked }) => <li key={step.key}>
          <button type="button" className="font-semibold underline" onClick={() => onEdit(step)}>{step.practice.name}</button>
          <p>{[getAssessmentCompletionIssueLabel(ta, issues), outstanding ? ta("flaggedRemaining", { count: outstanding }) : "", locked ? ta("submissionPrerequisite") : ""].filter(Boolean).join(" · ")}</p>
        </li>)}</ul></div>}
        {activeEditors.length > 0 && <div className="rounded-lg border border-amber-300 bg-amber-50 p-3"><p>{ta("submissionEditors", { names: [...new Set(activeEditors.map(editor => editor.editorName))].join(", ") })}</p>
          <label className="mt-3 flex items-start gap-3"><input type="checkbox" checked={acknowledged} disabled={isSubmitting || refreshing || stale} onChange={event => onAcknowledge(event.target.checked)} className="mt-1" /><span>{ta("submissionEditorsAcknowledge")}</span></label>
        </div>}
      </div>

      <div className="space-y-4">
        {dimensions.map(({ dimension, steps }) => (
          <div
            key={dimension.id || dimension.name}
            className="rounded-lg border border-gray-200 bg-white shadow-sm"
          >
            <div className="border-b border-gray-100 px-5 py-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-600"> {ta("dimension")} </p>
              <h2 className="mt-1 text-lg font-semibold text-gray-950">
                {dimension.name}
              </h2>
            </div>

            <div className="divide-y divide-gray-100">
              {dimension.modules.map((module) => {
                const moduleSteps = steps.filter((step) => step.module === module);
                if (moduleSteps.length === 0) return null;

                return (
                  <div key={module.code || module.name} className="px-5 py-4">
                    <h3 className="text-sm font-semibold text-gray-900">
                      {module.name}
                    </h3>

                    <div className="mt-3 space-y-3">
                      {moduleSteps.map((step) => (
                        <div
                          key={step.key}
                          className="rounded-lg border border-gray-200 bg-gray-50"
                        >
                          <div className="border-b border-gray-200 px-4 py-3">
                            <p className="text-sm font-semibold text-gray-950">
                              {step.practice.name}
                            </p>
                            {canEditModule(assessment, step.module.id) && <Button type="button" variant="outline" disabled={isSubmitting || refreshing} onClick={() => onEdit(step)}>{ta("submissionEditPractice")}</Button>}
                          </div>

                          {step.practice.id != null && (
                            <div className="p-4">
                              <p className="mb-2 text-sm font-semibold">{ta("practiceEvidence")}</p>
                              <EvidenceUpload practiceId={step.practice.id} readOnly
                                questions={step.practice.questions}
                                inactiveQuestionIds={new Set(step.practice.questions.filter(question => isDependentQuestionDisabled(step, question, formData)).map(question => question.id!))}
                                items={evidenceFiles.get(getPracticeEvidenceField(step.practice.id)) || []}
                                onItemsChange={() => undefined} />
                            </div>
                          )}
                          <div className="divide-y divide-gray-200">
                            {step.practice.questions.length === 0 ? (
                              <p className="px-4 py-3 text-sm text-gray-500"> {ta("noQuestionsPractice")} </p>
                            ) : (
                              step.practice.questions.map((question) => (
                                <QuestionReviewRow
                                  key={`${step.key}-${question.id || question.text}`}
                                  step={step}
                                  question={question}
                                  formData={formData}
                                  evidenceFiles={evidenceFiles}
                                  evaluation={
                                    question.id == null
                                      ? undefined
                                      : questionEvaluations?.[
                                          getFieldName(step, question)
                                        ]
                                  }
                                  respondentUpdatedResponseKeys={
                                    respondentUpdatedResponseKeys
                                  }
                                />
                              ))
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          disabled={isSubmitting || refreshing}
        >
          <ArrowLeft className="h-4 w-4" />
          {backLabel ?? ta("backAssessment")}
        </Button>
        <Button type="button" onClick={onSubmit} disabled={isSubmitting || refreshing || stale || !canSubmit || !review.ready || activeEditors.length > 0 && !acknowledged}>
          <Send className="h-4 w-4" />
          {isSubmitting
            ? ta("submitting")
            : changesRequested
              ? ta("resubmitAssessment")
              : ta("submitAssessment")}
        </Button>
      </div>
    </section>
  );
}

function QuestionReviewRow({
  step,
  question,
  formData,
  evidenceFiles,
  evaluation,
  respondentUpdatedResponseKeys,
}: {
  step: AssessmentPracticeStep;
  question: Question;
  formData: AssessmentData;
  evidenceFiles: AssessmentEvidenceByField;
  evaluation?: QuestionEvaluationResponse;
  respondentUpdatedResponseKeys: ReadonlySet<string>;
}) {
  const format = useFormatter();
  const ta = useTranslations("assessment");
  if (!question.id) return null;

  const fieldName = getFieldName(step, question);
  const disabled = isDependentQuestionDisabled(step, question, formData);
  const respondentUpdated = Boolean(
    evaluation?.respondentUpdated ||
      respondentUpdatedResponseKeys.has(fieldName)
  );
  const answer = disabled
    ? ta("notApplicable")
    : formatAnswer(ta, question, formData[fieldName], format);

  return (
    <div
      className={cn(
        "grid gap-3 px-4 py-3 text-sm md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]",
        disabled && "bg-gray-100 text-gray-500"
      )}
    >
      <div>
        <p className={cn("font-medium", disabled ? "text-gray-500" : "text-gray-900")}>
          {question.text}
        </p>
        {evaluation?.validationStatus && (
          <ReviewStatus
            evaluation={evaluation}
            respondentUpdated={respondentUpdated}
          />
        )}
        {question.required && !disabled && (
          <p className="mt-1 text-xs font-medium text-blue-600">{ta("required")}</p>
        )}
      </div>

      <div className="space-y-2">
        <p className={cn("text-gray-700", disabled && "text-gray-500")}>
          {answer}
        </p>
        {step.practice.id != null && <QuestionEvidence readOnly questionId={question.id} practiceId={step.practice.id}
          items={evidenceFiles.get(getPracticeEvidenceField(step.practice.id)) || []}
          questions={step.practice.questions} inactive={disabled}
          inactiveQuestionIds={new Set(step.practice.questions.filter(candidate => isDependentQuestionDisabled(step, candidate, formData)).map(candidate => candidate.id!))} />}
      </div>
    </div>
  );
}

function ReviewStatus({
  evaluation,
  respondentUpdated,
}: {
  evaluation: QuestionEvaluationResponse;
  respondentUpdated: boolean;
}) {
  const ta = useTranslations("assessment");
  const status = evaluation.validationStatus;
  const accepted = status === "ACCEPTED";
  const flagged = status === "FLAGGED";
  const Icon = accepted ? LockKeyhole : flagged ? Flag : PencilLine;

  return (
    <div className="mt-1.5">
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
          accepted
            ? "bg-emerald-50 text-emerald-700"
            : flagged
              ? respondentUpdated
                ? "bg-emerald-50 text-emerald-700"
                : "bg-orange-50 text-orange-700"
              : "bg-cyan-50 text-cyan-700"
        )}
      >
        <Icon className="h-3 w-3" aria-hidden="true" />
        {accepted
          ? ta("accepted")
          : flagged
            ? respondentUpdated
              ? ta("updated")
              : ta("changesRequested")
            : ta("adjusted")}
      </span>
      {evaluation.reviewerNote?.trim() && (
        <p className="mt-1 text-xs leading-5 text-gray-500">
          {evaluation.reviewerNote}
        </p>
      )}
    </div>
  );
}

function formatAnswer(ta: AssessmentTranslator, question: Question, value: unknown, format: ReturnType<typeof useFormatter>) {
  if (!isAnswered(value)) return ta("noAnswer");

  if (question.type === "boolean") {
    return Number(value) === 1 ? ta("booleanYes") : ta("booleanNo");
  }

  if (question.type === "percentage") {
    return format.number(Number(value) / 100, { style: "percent", maximumFractionDigits: 20 });
  }

  if (question.type === "multiple_selection" && Array.isArray(value)) {
    return value.length === 0 ? ta("noneAbove") : value.map((index) => question.choices?.[index]?.label ?? ta("unknownOption")).join("; ");
  }
  if (question.type === "multiple_choice") {
    return (
      question.choices?.[getSingleChoiceIndex(question, value) ?? -1]?.label ||
      String(value)
    );
  }

  return typeof value === "number" ? format.number(value, { maximumFractionDigits: 20 }) : String(value);
}
