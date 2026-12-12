"use client";
import { useId } from "react";

/** Compact single-choice toggle: native radios styled as a segmented control. */
export function Segmented<T extends string>({ label, value, options, onChange, disabled }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; disabled?: boolean;
}) {
  const name = useId();
  return <fieldset disabled={disabled} className="inline-flex w-fit gap-0.5 rounded-lg bg-slate-100 p-[3px]">
    <legend className="sr-only">{label}</legend>
    {options.map(option => <label key={option.value} className="relative">
      <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} className="peer sr-only" />
      <span className="flex min-h-8 cursor-pointer items-center rounded-md px-3 text-[13px] font-semibold text-slate-600 transition hover:text-slate-900 peer-checked:bg-white peer-checked:text-slate-950 peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-portal-300">{option.label}</span>
    </label>)}
  </fieldset>;
}
