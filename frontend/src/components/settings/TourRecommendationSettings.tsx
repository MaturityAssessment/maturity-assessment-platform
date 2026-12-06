"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/context";
import { cn } from "@/lib/utils";

export default function TourRecommendationSettings({ onPendingChange }: {
  onPendingChange?: (pending: boolean) => void;
}) {
  const { user, setTourRecommendationsEnabled } = useAuth();
  const t = useTranslations("settings.tours");
  const actions = useTranslations("common.actions");
  const errors = useTranslations("errors");
  const id = useId();
  const savedEnabled = user?.helpBalloonsEnabled !== false;
  const [enabled, setEnabled] = useState(savedEnabled);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  const submitting = useRef(false);

  useEffect(() => setEnabled(savedEnabled), [savedEnabled]);

  const toggle = async () => {
    if (!user || submitting.current) return;
    const next = !enabled;
    submitting.current = true;
    setEnabled(next);
    setPending(true);
    setError(false);
    setSaved(false);
    onPendingChange?.(true);
    try {
      await setTourRecommendationsEnabled(next);
      setSaved(true);
    } catch {
      setEnabled(savedEnabled);
      setError(true);
    } finally {
      submitting.current = false;
      setPending(false);
      onPendingChange?.(false);
    }
  };

  return (
    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4" aria-busy={pending}>
      <div className="flex items-start justify-between gap-5">
        <div>
          <p id={`${id}-label`} className="text-sm font-semibold text-slate-900">{t("label")}</p>
          <p id={`${id}-description`} className="mt-1 text-sm leading-5 text-slate-600">{t("description")}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-labelledby={`${id}-label`}
          aria-describedby={`${id}-description`}
          onClick={() => void toggle()}
          disabled={pending || !user}
          className="-my-2 inline-flex h-11 w-11 shrink-0 items-center rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
        >
          <span className={cn("inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-colors motion-reduce:transition-none", enabled ? "bg-portal-action" : "bg-slate-300")}>
            <span className={cn("h-5 w-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none", enabled ? "translate-x-5" : "translate-x-0")} />
          </span>
        </button>
      </div>
      <p className="mt-3 text-xs leading-5 text-slate-500">{t("manual")}</p>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{errors("tourPreferencesSaveFailed")}</p>}
      <p role="status" className="mt-1 text-xs text-slate-600">{pending ? actions("saving") : saved ? t("saved") : ""}</p>
    </div>
  );
}
