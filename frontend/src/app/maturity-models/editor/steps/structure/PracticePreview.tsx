import { useFormatter, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Ban, CircleCheck, CircleMinus, Flag, GitBranch, Paperclip, RotateCcw } from "lucide-react";
import type { MaturityModelEditorDocument, ModelEditorPractice, Question } from "@/api/types";
import AssessmentQuestionCard from "@/app/assessment/AssessmentQuestionCard";
import { isAnswered, pruneDisabledPracticeData } from "@/app/assessment/assessmentFlowUtils";
import type { QuestionResponseValue } from "@/components/assessment/question-card";
import { evidenceIndicatorActive, resolveQuestionVisibility } from "@/lib/questionBranching";
import { cn } from "@/lib/utils";
import { practiceOutcomes, type PracticeOutcome } from "../../model/practiceOutcomes";

const TONES: Record<PracticeOutcome["tone"], { Icon: typeof Ban; className: string }> = {
  score: { Icon: CircleCheck, className: "text-portal-700" },
  withheld: { Icon: Ban, className: "text-slate-700" },
  flag: { Icon: Flag, className: "text-amber-700" },
  shown: { Icon: GitBranch, className: "text-sky-700" },
  notApplicable: { Icon: CircleMinus, className: "text-slate-600" },
};

/**
 * The practice as respondents see it, answered with test answers that are never saved, beside
 * the results its settings allow. Questions use the questionnaire's own card and visibility
 * rules; scores are not calculated here (see docs/plans/model-editor-redesign.md, Preview).
 */
export default function PracticePreview({ document, practice }: {
  document: MaturityModelEditorDocument;
  practice: ModelEditorPractice;
}) {
  const t = useTranslations("editor");
  const format = useFormatter();
  const number = (value: number) => format.number(value, { maximumFractionDigits: 8 });
  const [answers, setAnswers] = useState<Record<string, QuestionResponseValue>>({});

  // The questionnaire's components expect saved questions; draft questions get stand-in ids.
  const questions = useMemo<Question[]>(
    () => practice.questions.map((question, index) => ({ ...question, id: -(index + 1) })),
    [practice.questions]
  );
  const field = (question: Question) => `preview-${question.clientKey}`;
  const visibility = resolveQuestionVisibility(questions, (question) => answers[field(question)]);
  const visible = (question: Question) => visibility.get(question) === true;
  const shown = questions.filter(visible);
  const answered = shown.filter((question) => isAnswered(answers[field(question)])).length;
  const evidence = practice.evidenceRequirements ?? [];
  const activeEvidence = evidence.filter((requirement) => evidenceIndicatorActive(requirement, questions, visible));
  const outcomes = practiceOutcomes(document, practice, t, number);

  const setAnswer = (name: string, value: QuestionResponseValue) =>
    setAnswers((current) => {
      const next = { ...current };
      if (value === undefined) delete next[name];
      else next[name] = value;
      return pruneDisabledPracticeData(questions, next, field).formData;
    });

  return (
    <div className="grid items-start gap-6 @3xl:grid-cols-[minmax(0,1fr)_20rem]">
      <section aria-labelledby="practice-preview-title" className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 id="practice-preview-title" className="text-[17px] font-semibold tracking-tight text-slate-900">{t("previewTitle")}</h3>
            <p className="mt-1 max-w-2xl text-[13px] leading-5 text-slate-600">{t("previewHelp")}</p>
          </div>
          <button type="button" onClick={() => setAnswers({})} disabled={!Object.keys(answers).length}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400 disabled:opacity-40 disabled:hover:bg-transparent">
            <RotateCcw className="size-3.5" aria-hidden="true" />{t("previewClear")}
          </button>
        </div>
        <p role="status" className="text-[13px] font-medium text-slate-700">
          {t("previewShown", { shown: shown.length, count: questions.length })} · {t("previewAnswered", { count: answered })}
        </p>
        <div className="space-y-3">
          {questions.map((question, index) => {
            const name = field(question);
            return (
              <AssessmentQuestionCard
                key={name}
                question={question}
                practiceQuestions={questions}
                fieldName={name}
                number={index + 1}
                value={answers[name]}
                disabled={!visible(question)}
                respondentUpdated={false}
                onInputChange={setAnswer}
                onClearAnswer={(cleared) => setAnswer(cleared, undefined)}
              />
            );
          })}
        </div>
        {evidence.length > 0 && (
          <div className="space-y-2">
            {activeEvidence.map((requirement) => (
              <div key={requirement.code} className="flex items-start gap-2.5 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3 text-[13px] text-slate-700">
                <Paperclip className="mt-0.5 size-4 shrink-0 text-slate-500" aria-hidden="true" />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <span className="font-semibold text-slate-900">{t("previewEvidence", { name: requirement.name || t("evidenceUntitled") })}</span>
                  {" · "}{requirement.required ? t("required") : t("optional")}
                  {requirement.instructions && <span className="mt-0.5 block text-slate-600">{requirement.instructions}</span>}
                </span>
              </div>
            ))}
            {activeEvidence.length < evidence.length && (
              <p className="text-xs text-slate-500">{t("previewEvidenceHidden", { count: evidence.length - activeEvidence.length })}</p>
            )}
          </div>
        )}
      </section>

      <aside aria-labelledby="practice-outcomes-title" className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm @3xl:sticky @3xl:top-4">
        <h3 id="practice-outcomes-title" className="text-[15px] font-semibold text-slate-900">{t("outcomesTitle")}</h3>
        <ul className="space-y-1">
          {outcomes.map((outcome, index) => {
            const { Icon, className } = TONES[outcome.tone];
            return (
              <li key={index} className="flex gap-2.5 rounded-lg px-1 py-2">
                <Icon className={cn("mt-0.5 size-4 shrink-0", className)} aria-hidden="true" />
                <div className="min-w-0 flex-1 text-[13px] leading-5">
                  <p className="font-semibold text-slate-900 [overflow-wrap:anywhere]">{outcome.title}</p>
                  {outcome.details.map((detail, detailIndex) => (
                    <p key={detailIndex} className="mt-0.5 text-slate-600 [overflow-wrap:anywhere]">{detail}</p>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="border-t border-slate-100 pt-3 text-xs leading-5 text-slate-500">{t("previewNoScore")}</p>
      </aside>
    </div>
  );
}
