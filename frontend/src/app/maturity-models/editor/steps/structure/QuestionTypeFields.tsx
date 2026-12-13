import { useTranslations, useFormatter } from "next-intl";
import { TrashIcon } from "@heroicons/react/24/outline";
import type {
  ModelEditorQuestion,
  QuestionChoice,
} from "@/api/types";
import { inputClass, labelClass } from "../../components/FormFields";
import { TEXT_LIMITS } from "@/config/textLimits";

type QuestionTypeFieldProps = {
  question: ModelEditorQuestion;
  maxLevel: number;
  onChange: (question: ModelEditorQuestion) => void;
};

export function ScaleConfigurationFields({
  question,
  onChange,
}: QuestionTypeFieldProps) {
  const t = useTranslations("editor");
  const format = useFormatter();
  if (question.type !== "likert") return null;

  return (
    <div className="grid gap-3 md:col-span-2 md:grid-cols-2">
      <label className={labelClass}>
        {t("pointCount")}
        <input
          type="number"
          min={2}
          max={100}
          className={inputClass}
          id={`question-${question.clientKey}-scale-point-count`}
          value={Number.isFinite(question.scalePointCount) ? question.scalePointCount : ""}
          onChange={(event) =>
            onChange({
              ...question,
              scalePointCount: event.target.value === "" ? NaN : Number(event.target.value),
            })
          }
        />
      </label>
      <label className={labelClass}>
        {t("scaleMaximum")}
        <select
          className={inputClass}
          value={question.scaleHighPointIsMaximum ? "high" : "low"}
          onChange={(event) =>
            onChange({
              ...question,
              scaleHighPointIsMaximum: event.target.value === "high",
            })
          }
        >
          <option value="high">
            {t("highestPoint", { number: question.scalePointCount ? format.number(question.scalePointCount) : "N" })}
          </option>
          <option value="low">{t("lowestPoint")}</option>
        </select>
      </label>
      <label className={labelClass}>
        {t("minimumTag")}
        <input
          className={inputClass}
          id={`question-${question.clientKey}-scale-min-label`}
          value={question.scaleMinLabel}
          maxLength={TEXT_LIMITS.scaleLabel}
          placeholder={t("minimumTagPlaceholder")}
          onChange={(event) =>
            onChange({ ...question, scaleMinLabel: event.target.value })
          }
        />
      </label>
      <label className={labelClass}>
        {t("maximumTag")}
        <input
          className={inputClass}
          id={`question-${question.clientKey}-scale-max-label`}
          value={question.scaleMaxLabel}
          maxLength={TEXT_LIMITS.scaleLabel}
          placeholder={t("maximumTagPlaceholder")}
          onChange={(event) =>
            onChange({ ...question, scaleMaxLabel: event.target.value })
          }
        />
      </label>
      <p className="text-xs text-gray-500 md:col-span-2">
        {t("scaleEndpointHelp")}
      </p>
    </div>
  );
}

export default function QuestionTypeFields({
  question,
  onChange,
}: QuestionTypeFieldProps) {
  const t = useTranslations("editor");
  const format = useFormatter();
  const setChoices = (choices: QuestionChoice[]) =>
    onChange({ ...question, choices });

  if (question.type === "boolean") {
    return (
      <div className="md:col-span-2">
        <label className={labelClass}>
          {t("correctAnswer")}
          <select
            className={inputClass}
            value={question.booleanCorrectAnswer ? "true" : "false"}
            onChange={(event) =>
              onChange({
                ...question,
                booleanCorrectAnswer: event.target.value === "true",
              })
            }
          >
            <option value="true">{t("yes")}</option>
            <option value="false">{t("no")}</option>
          </select>
        </label>
        <p className="mt-1 text-xs text-gray-500">
          {t("correctAnswerHelp")}
        </p>
      </div>
    );
  }

  if (question.type === "multiple_choice" || question.type === "multiple_selection") {
    const multipleSelection = question.type === "multiple_selection";
    return (
      <div className="md:col-span-2">
        <div className="mb-2 flex items-center justify-between">
          <p className={labelClass}>{t("answerOptions")}</p>
          <button
            type="button"
            disabled={(question.choices?.length ?? 0) >= 100}
            onClick={() =>
              setChoices([
                ...(question.choices ?? []),
                {
                  id: crypto.randomUUID(),
                  label: "",
                  score: 0,
                  rawValue: 0,
                },
              ])
            }
            className="text-sm font-medium text-portal-600 disabled:opacity-40"
          >
            {t("addOption")}
          </button>
        </div>
        <div id={`question-${question.clientKey}-choices`} tabIndex={-1} className="space-y-2">
          <div className="grid grid-cols-[1fr_7rem_auto] gap-2 px-1 text-xs font-medium text-gray-500">
            <span>{t("optionLabel")}</span>
            <span>{multipleSelection ? t("rawValue") : t("optionScore")}</span>
            <span className="w-8" aria-hidden="true" />
          </div>
          {(question.choices ?? []).map((choice, choiceIndex) => (
            <div
              key={choiceIndex}
              className="grid grid-cols-[1fr_7rem_auto] gap-2"
            >
              <input
                aria-label={t("optionNumber", { number: choiceIndex + 1 })}
                className={inputClass.replace("mt-1 ", "")}
                value={choice.label}
                maxLength={TEXT_LIMITS.name}
                placeholder={t("optionLabel")}
                onChange={(event) =>
                  setChoices(
                    (question.choices ?? []).map((item, index) =>
                      index === choiceIndex
                        ? { ...item, label: event.target.value }
                        : item
                    )
                  )
                }
              />
              <input
                type="number"
                min={0}
                max={multipleSelection ? undefined : 1}
                step={multipleSelection ? "any" : "0.01"}
                aria-label={t(multipleSelection ? "optionRawValue" : "optionNormalizedScore", { number: choiceIndex + 1 })}
                className={inputClass.replace("mt-1 ", "")}
                value={multipleSelection ? (Number.isFinite(choice.rawValue) ? choice.rawValue : "") : (Number.isFinite(choice.score) ? choice.score : "")}
                onChange={(event) =>
                  setChoices(
                    (question.choices ?? []).map((item, index) =>
                      index === choiceIndex
                        ? { ...item, [multipleSelection ? "rawValue" : "score"]: event.target.value === "" ? NaN : Number(event.target.value) }
                        : item
                    )
                  )
                }
              />
              <button
                type="button"
                aria-label={t("removeOption", { number: choiceIndex + 1 })}
                disabled={(question.choices?.length ?? 0) <= 1}
                onClick={() =>
                  setChoices(
                    (question.choices ?? []).filter(
                      (_, index) => index !== choiceIndex
                    )
                  )
                }
                className="rounded-md p-2 text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-gray-500">
          {multipleSelection
            ? t("multipleSelectionHelp")
            : t("optionScoreHelp")}
        </p>
      </div>
    );
  }

  if (question.type !== "numeric" && question.type !== "percentage") {
    return null;
  }

  return (
    <div className="grid gap-3 md:col-span-2 md:grid-cols-3">
      <label className={labelClass}>
        {t("minimumValue")}
        <input
          type="number"
          step={1}
          className={inputClass}
          id={`question-${question.clientKey}-range-min`}
          value={Number.isFinite(question.rangeMin) ? question.rangeMin : ""}
          onChange={(event) =>
            onChange({ ...question, rangeMin: event.target.value === "" ? NaN : Number(event.target.value) })
          }
        />
      </label>
      <label className={labelClass}>
        {t("maximumValue")}
        <input
          type="number"
          step={1}
          className={inputClass}
          id={`question-${question.clientKey}-range-max`}
          value={Number.isFinite(question.rangeMax) ? question.rangeMax : ""}
          onChange={(event) =>
            onChange({ ...question, rangeMax: event.target.value === "" ? NaN : Number(event.target.value) })
          }
        />
      </label>
      <label className={labelClass}>
        {t("rangeMaximum")}
        <select
          className={inputClass}
          value={question.rangeHighValueIsMaximum ? "high" : "low"}
          onChange={(event) =>
            onChange({
              ...question,
              rangeHighValueIsMaximum: event.target.value === "high",
            })
          }
        >
          <option value="high">{t("rangeHigh", { value: Number.isFinite(question.rangeMax) ? format.number(question.rangeMax) : "…" })}</option>
          <option value="low">{t("rangeLow", { value: Number.isFinite(question.rangeMin) ? format.number(question.rangeMin) : "…" })}</option>
        </select>
      </label>
      <p className="text-xs text-gray-500 md:col-span-3">
        {t("rangeHelp", { minimum: Number.isFinite(question.rangeMin) ? format.number(question.rangeMin) : "…", maximum: Number.isFinite(question.rangeMax) ? format.number(question.rangeMax) : "…" })}
      </p>
    </div>
  );
}
