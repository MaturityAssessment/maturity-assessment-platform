"use client";

import { useTranslations } from "next-intl";

import { useState } from "react";
import { inputClass } from "./FormFields";

export default function WeightInput({ id, value, onChange, className = "", allowZero = false }: {
  id: string;
  value: number;
  onChange: (value: number) => void;
  className?: string;
  allowZero?: boolean;
}) {
  const t = useTranslations("editor");
  const [focused, setFocused] = useState(false);
  const invalid = !Number.isFinite(value) || (allowZero ? value < 0 : value <= 0);
  const showError = invalid && !focused;

  return (
    <span className={className}>
      <input
        id={id}
        type="number"
        min={allowZero ? "0" : "0.01"}
        step="0.01"
        aria-required="true"
        aria-invalid={showError}
        aria-describedby={showError ? `${id}-error` : undefined}
        className={`${inputClass} ${showError ? "border-red-500 ring-1 ring-red-500" : ""}`}
        value={Number.isFinite(value) ? value : ""}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(event) => onChange(event.target.value === "" ? NaN : Number(event.target.value))}
      />
      {showError && (
        <span id={`${id}-error`} role="alert" className="mt-1 block text-xs font-normal text-red-600">
          {allowZero ? t("weightNonnegative") : t("weightPositive")}
        </span>
      )}
    </span>
  );
}
