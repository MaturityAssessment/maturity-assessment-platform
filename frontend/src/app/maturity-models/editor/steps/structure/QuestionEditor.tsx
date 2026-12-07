import { useTranslations } from "next-intl";
import { useContext, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FocusTrap, FocusTrapFeatures, Tab, TabGroup, TabList, TabPanel, TabPanels } from "@headlessui/react";
import { ChevronLeft, ChevronRight, Trash2, X } from "lucide-react";
import { QuestionSheetSlot } from "./questionSheetSlot";
import type {
  ModelEditorPractice,
  ModelEditorQuestion,
} from "@/api/types";
import {
  CodeField,
  inputClass,
  labelClass,
} from "../../components/FormFields";
import { suggestCode } from "../../model/editorDocument";
import { codePrefix } from "../../model/editorCodes";
import { changeQuestionType } from "../../model/editorMutations";
import QuestionDependencyField from "../../components/QuestionDependencyField";
import QuestionTypeFields, {
  ScaleConfigurationFields,
} from "./QuestionTypeFields";
import { TEXT_LIMITS } from "@/config/textLimits";

export default function QuestionEditor({
  question,
  issues = [],
  questionIndex,
  practice,
  maxLevel,
  onChange,
  onClose,
  onDelete,
  onPrevious,
  onNext,
  initialSection = "details",
  focusField,
}: {
  /** Opens the question before or after; missing at either end. */
  onPrevious?: () => void;
  onNext?: () => void;
  initialSection?: "details" | "dependencies";
  /** A Review issue's field, focused once the sheet is mounted. */
  focusField?: string;
  issues?: import("../../model/editorTypes").EditorIssue[];
  question: ModelEditorQuestion;
  questionIndex: number;
  practice: ModelEditorPractice;
  maxLevel: number;
  onChange: (question: ModelEditorQuestion) => void;
  onClose: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("editor");
  const slot = useContext(QuestionSheetSlot);
  const titleId = useId();
  const sheetRef = useRef<HTMLElement>(null);
  const initialFocus = useRef<HTMLElement | null>(null);
  const [fullScreen, setFullScreen] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 639px)");
    const change = () => setFullScreen(query.matches);
    change();
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  useLayoutEffect(() => {
    const defaultField = `question-${question.clientKey}-${initialSection === "dependencies" ? "dependency" : "text"}`;
    initialFocus.current = document.getElementById(focusField ?? defaultField) ?? sheetRef.current;
    initialFocus.current?.focus();
  }, [question.clientKey, initialSection, focusField, slot]);
  const branching = Boolean(question.branchingRule || question.dependsOnQuestionCode);
  const iconButton = "grid size-8 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400 disabled:opacity-30 disabled:hover:bg-transparent";
  const sheet = (
    <FocusTrap
      as="section"
      ref={sheetRef}
      initialFocus={initialFocus}
      initialFocusFallback={sheetRef}
      features={FocusTrapFeatures.InitialFocus | FocusTrapFeatures.RestoreFocus | (fullScreen ? FocusTrapFeatures.TabLock : FocusTrapFeatures.None)}
      role="dialog"
      aria-modal={fullScreen}
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) {
          event.stopPropagation();
          onClose();
        }
      }}
      className="fixed inset-0 z-40 flex min-h-0 flex-col bg-white sm:left-auto sm:w-[32.5rem] sm:border-l sm:border-slate-200 sm:shadow-2xl xl:static xl:z-auto xl:shrink-0 xl:shadow-[-8px_0_24px_rgba(15,23,42,0.06)]"
    >
            <div className="flex shrink-0 items-center gap-1.5 px-4 pb-2 pt-3.5 sm:pl-5">
              <span aria-hidden="true" className="grid size-[26px] shrink-0 place-items-center rounded-full bg-portal-700 text-xs font-bold text-white">{questionIndex + 1}</span>
              <h2 id={titleId} className="ml-1 min-w-0 flex-1 truncate text-base font-bold text-slate-900">
                {t("questionOf", { number: questionIndex + 1, count: practice.questions.length })}
              </h2>
              <button type="button" onClick={onPrevious} disabled={!onPrevious} aria-label={t("previousQuestion")} title={t("previousQuestion")} className={iconButton}>
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>
              <button type="button" onClick={onNext} disabled={!onNext} aria-label={t("nextQuestion")} title={t("nextQuestion")} className={iconButton}>
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
              <button type="button" onClick={onClose} aria-label={t("closeQuestion")} title={t("closeQuestion")} className={iconButton}>
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
            <TabGroup defaultIndex={initialSection === "dependencies" ? 1 : 0} className="flex min-h-0 flex-1 flex-col">
              <TabList aria-label={t("questionSettings")} className="flex shrink-0 gap-6 border-b border-slate-200 px-4 sm:px-5">
                {(["details", "dependencies"] as const).map(id => <Tab key={id}
                  className="group inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-slate-600 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-portal-400 data-[selected]:text-portal-800 data-[selected]:shadow-[inset_0_-2px_0_rgb(var(--portal-700))]">
                  {id === "details" ? t("questionTab") : t("showOnlyWhen")}
                  {id === "dependencies" && branching && <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-portal-50 px-1.5 text-[11px] font-bold text-portal-800">1</span>}
                </Tab>)}
              </TabList>
              <TabPanels className="min-h-0 flex-1 overflow-y-auto">
              <TabPanel className="grid gap-4 p-4 outline-none sm:grid-cols-2 sm:p-5">
            {issues.length > 0 && (
              <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 sm:col-span-2">
                <p className="font-semibold">{t("questionAttention")}</p>
                <ul className="mt-1 list-disc pl-5">{issues.map((issue) => <li key={issue.id}>{issue.message}</li>)}</ul>
              </div>
            )}
            <label className={`${labelClass} sm:col-span-2`}>
              {t("questionText")}
              <textarea
                id={`question-${question.clientKey}-text`}
                rows={3}
                aria-required="true"
                className={inputClass}
                value={question.text}
                maxLength={TEXT_LIMITS.questionText}
                onChange={(event) =>
                  onChange({
                    ...question,
                    text: event.target.value,
                    code:
                      question.codeLocked || question.text ||
                      question.code !== suggestCode("Q", questionIndex + 1, "Question")
                        ? question.code
                        : suggestCode(
                            "Q",
                            questionIndex + 1,
                            event.target.value
                          ),
                  })
                }
              />
            </label>
            <CodeField
              id={`question-${question.clientKey}-code`}
              value={question.code}
              prefix={codePrefix("Q", questionIndex + 1)}
              locked={question.codeLocked}
              onChange={(code) => onChange({ ...question, code })}
            />
            <label className={labelClass}>
              {t("answerType")}
              <select
                id={`question-${question.clientKey}-type`}
                className={inputClass}
                value={question.type}
                onChange={(event) =>
                  onChange(
                    changeQuestionType(
                      question,
                      event.target.value as ModelEditorQuestion["type"],
                      maxLevel
                    )
                  )
                }
              >
                {!question.type && <option value="">{t("selectAnswerType")}</option>}
                <option value="boolean">{t("answerType_boolean")}</option>
                <option value="likert">{t("answerType_likert")}</option>
                <option value="multiple_choice">{t("answerType_multiple_choice")}</option>
                <option value="multiple_selection">{t("answerType_multiple_selection")}</option>
                <option value="open_answer">{t("answerType_open_answer")}</option>
                <option value="numeric">{t("answerType_numeric")}</option>
                <option value="percentage">{t("answerType_percentage")}</option>
              </select>
            </label>

            <ScaleConfigurationFields
              question={question}
              maxLevel={maxLevel}
              onChange={onChange}
            />
            <label className={`${labelClass} sm:col-span-2`}>
              {t("guidance")}
              <textarea
                id={`question-${question.clientKey}-help`}
                rows={2}
                className={inputClass}
                value={question.help}
                maxLength={TEXT_LIMITS.shortGuidance}
                onChange={(event) =>
                  onChange({ ...question, help: event.target.value })
                }
              />
            </label>
            <QuestionTypeFields
              question={question}
              maxLevel={maxLevel}
              onChange={onChange}
            />
              <div className="flex flex-wrap gap-5 sm:col-span-2">
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={question.required}
                    onChange={(event) =>
                      onChange({ ...question, required: event.target.checked })
                    }
                    className="rounded border-slate-300 text-portal-700 focus:ring-portal-400"
                  />
                  {t("requiredAnswer")}
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={question.allowNotApplicable ?? false}
                    onChange={(event) => onChange({
                      ...question,
                      allowNotApplicable: event.target.checked,
                    })}
                    className="rounded border-slate-300 text-portal-700 focus:ring-portal-400"
                  />
                  {t("allowNa")}
                </label>
              </div>
              {question.allowNotApplicable && (
                <label className={labelClass}>
                  {t("naScore")}
                  <input
                    id={`question-${question.clientKey}-not-applicable-score`}
                    type="number"
                    min={0}
                    max={1}
                    step="any"
                    required
                    className={inputClass}
                    value={question.notApplicableScore ?? ""}
                    onChange={(event) => onChange({
                      ...question,
                      notApplicableScore: event.target.value === "" ? null : Number(event.target.value),
                    })}
                  />
                  <span className="text-xs font-normal text-gray-500">{t("naScoreHelp")}</span>
                </label>
              )}
              </TabPanel>
              <TabPanel className="p-4 outline-none sm:p-5">
                <QuestionDependencyField question={question} practice={practice} onChange={onChange} />
              </TabPanel>
              </TabPanels>
            </TabGroup>
            <div className="flex shrink-0 items-center gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
              <button type="button" onClick={onDelete} disabled={practice.questions.length <= 1}
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-30">
                <Trash2 className="size-4" aria-hidden="true" /> {t("deleteQuestion")}
              </button>
              <span className="hidden min-w-0 flex-1 text-right text-xs text-slate-500 sm:block">{t("questionDraftShort")}</span>
              <span className="flex-1 sm:hidden" />
              <button type="button" onClick={onClose}
                className="inline-flex h-9 items-center rounded-lg bg-portal-action px-4 text-sm font-semibold text-white hover:bg-portal-action-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400 focus-visible:ring-offset-2">{t("done")}</button>
            </div>
    </FocusTrap>
  );
  return slot ? createPortal(sheet, slot) : sheet;
}
