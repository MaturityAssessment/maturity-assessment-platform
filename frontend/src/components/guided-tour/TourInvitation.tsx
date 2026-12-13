"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { ArrowRight, Compass, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface TourInvitationProps {
  title: string;
  description: string;
  onAccept: () => void;
  onDismiss: () => void;
  onDisableRecommendations?: () => Promise<void>;
  acceptLabel?: string;
  dismissLabel?: string;
  note?: string;
}

/** A nonmodal recommendation: stays available at the bottom without moving page content. */
export default function TourInvitation({
  title,
  description,
  onAccept,
  onDismiss,
  onDisableRecommendations,
  acceptLabel,
  dismissLabel,
  note,
}: TourInvitationProps) {
  const t = useTranslations("tours");
  const actions = useTranslations("common.actions");
  const errors = useTranslations("errors");
  const id = useId();
  const [mounted, setMounted] = useState(false);
  const [disabling, setDisabling] = useState(false);
  const [disableError, setDisableError] = useState(false);
  const submitting = useRef(false);
  useEffect(() => setMounted(true), []);

  const disableRecommendations = async () => {
    if (!onDisableRecommendations || submitting.current) return;
    submitting.current = true;
    setDisabling(true);
    setDisableError(false);
    try {
      await onDisableRecommendations();
    } catch {
      setDisableError(true);
    } finally {
      submitting.current = false;
      setDisabling(false);
    }
  };

  if (!mounted) return null;

  return createPortal(
    <section
      data-tour-recommendation=""
      aria-label={t("optional")}
      aria-describedby={`${id}-description`}
      aria-busy={disabling}
      className="fixed inset-x-4 bottom-[max(6.5rem,calc(env(safe-area-inset-bottom)+5.5rem))] z-40 mx-auto max-w-lg motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-3 motion-safe:duration-300 sm:bottom-6"
    >
      <p role="status" className="sr-only">{t("recommendationAnnouncement", { title })}</p>
      <div className="relative max-h-[calc(100dvh-8rem)] overflow-y-auto rounded-2xl border border-indigo-100 bg-white shadow-[0_16px_48px_-16px_rgba(15,23,42,0.35)] ring-1 ring-slate-950/5 sm:max-h-[calc(100dvh-3rem)]">
        <div className="h-1 bg-gradient-to-r from-indigo-600 via-violet-500 to-indigo-300" aria-hidden="true" />
        <div className="p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-100" aria-hidden="true">
              <Compass className="h-5 w-5" strokeWidth={1.7} />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-indigo-600">{t("recommendationLabel")}</p>
              <h2 className="mt-1 text-lg font-bold leading-6 tracking-tight text-slate-950">{title}</h2>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              disabled={disabling}
              aria-label={t("dismissRecommendation")}
              className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-wait disabled:opacity-50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <p id={`${id}-description`} className="mt-3 text-sm leading-6 text-slate-600">{description}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button type="button" onClick={onAccept} disabled={disabling} className="min-h-11 gap-2 rounded-xl bg-indigo-600 px-4 font-semibold hover:bg-indigo-700">
              {acceptLabel ?? t("accept")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            <button type="button" onClick={onDismiss} disabled={disabling} className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-slate-500 transition hover:bg-slate-50 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-wait disabled:opacity-50">
              {dismissLabel ?? t("later")}
            </button>
          </div>
          <p className="mt-4 border-t border-slate-100 pt-3 text-xs leading-5 text-slate-500">{note ?? t(onDisableRecommendations ? "disableRecommendationsNote" : "note")}</p>
          {onDisableRecommendations && (
            <button
              type="button"
              onClick={() => void disableRecommendations()}
              disabled={disabling}
              className="-ml-2 mt-1 inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-semibold text-slate-600 underline decoration-slate-300 underline-offset-4 transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-wait disabled:opacity-50"
            >
              {disabling ? actions("saving") : t("disableRecommendations")}
            </button>
          )}
          {disableError && <p role="alert" className="mt-2 text-sm text-red-700">{errors("tourPreferencesSaveFailed")}</p>}
        </div>
      </div>
    </section>,
    document.body,
  );
}
