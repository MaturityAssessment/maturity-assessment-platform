"use client";

import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { saveLocale, type SaveLocaleResult } from "@/i18n/actions";
import { LANGUAGE_NAMES, SUPPORTED_LOCALES, type Locale } from "@/i18n/config";
import { Button } from "@/components/ui/button";

interface LanguageSettingsProps {
  onSaved?: () => void;
  onCancel?: () => void;
  onPendingChange?: (pending: boolean) => void;
  /** Allows isolated previews to supply a persistence action. */
  saveAction?: (locale: Locale) => Promise<SaveLocaleResult>;
}

export default function LanguageSettings({
  onSaved,
  onCancel,
  onPendingChange,
  saveAction = saveLocale,
}: LanguageSettingsProps) {
  const locale = useLocale();
  const t = useTranslations("settings.language");
  const actions = useTranslations("common.actions");
  const errors = useTranslations("errors");
  const id = useId();
  const [draft, setDraft] = useState<Locale>(locale);
  const [error, setError] = useState<Extract<SaveLocaleResult, { success: false }>["error"] | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [transitionPending, startTransition] = useTransition();
  const submitting = useRef(false);
  const pending = saving || transitionPending;

  useEffect(() => setDraft(locale), [locale]);

  const cancel = () => {
    setDraft(locale);
    setError(null);
    setSaved(false);
    onCancel?.();
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current || pending || draft === locale) return;
    submitting.current = true;
    onPendingChange?.(true);
    setSaving(true);
    setError(null);
    setSaved(false);
    startTransition(() => {
      void (async () => {
        try {
          const result = await saveAction(draft);
          if (result.success) {
            setDraft(result.locale);
            setSaved(true);
            onSaved?.();
          } else {
            setError(result.error);
          }
        } catch {
          setError("localeSaveFailed");
        } finally {
          submitting.current = false;
          setSaving(false);
          onPendingChange?.(false);
        }
      })();
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4" aria-busy={pending}>
      <div className="space-y-2">
        <label htmlFor={id} className="block text-sm font-medium text-slate-900">{t("label")}</label>
        <select
          id={id}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value as Locale);
            setError(null);
            setSaved(false);
          }}
          disabled={pending}
          aria-describedby={error ? `${id}-error` : undefined}
          className="w-full rounded-md border-slate-300 text-sm text-slate-900 focus:border-portal-500 focus:ring-portal-500 disabled:opacity-50"
        >
          {SUPPORTED_LOCALES.map((value) => <option key={value} value={value} lang={value}>{LANGUAGE_NAMES[value]}</option>)}
        </select>
      </div>
      {error && <p id={`${id}-error`} role="alert" className="text-sm text-red-700">{errors(error)}</p>}
      <p role="status" className="text-sm text-slate-600">{pending ? actions("saving") : saved ? t("saved") : ""}</p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" disabled={pending} onClick={cancel}>{actions("cancel")}</Button>
        <Button type="submit" disabled={pending || draft === locale}>{pending ? actions("saving") : actions("save")}</Button>
      </div>
    </form>
  );
}
