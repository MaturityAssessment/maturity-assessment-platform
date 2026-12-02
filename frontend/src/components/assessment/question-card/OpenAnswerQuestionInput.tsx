"use client";
import { useFormatter } from "next-intl";

import { useTranslations } from "next-intl";

import type { QuestionInputProps } from "./types";

export interface OpenAnswerQuestionInputProps
  extends QuestionInputProps<string | undefined> {
  maxLength: number;
  placeholder?: string;
  helperText?: string;
}

export function OpenAnswerQuestionInput({
  value,
  disabled = false,
  name,
  maxLength,
  placeholder,
  helperText,
  onChange,
}: OpenAnswerQuestionInputProps) {
  const format = useFormatter();
  const ta = useTranslations("assessment");
  const length = String(value ?? "").length;

  return (
    <div>
      <textarea
        name={name}
        value={value ?? ""}
        disabled={disabled}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-36 w-full resize-y rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm leading-6 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-100"
        placeholder={placeholder ?? ta("textPlaceholder")}
      />
      <div className="mt-1.5 flex items-center justify-between gap-3 text-xs text-slate-500">
        <span>{helperText}</span>
        <span>
          {format.number(length)} / {format.number(maxLength)}
        </span>
      </div>
    </div>
  );
}
