"use client";
import { useTranslations } from "next-intl";

import type { AssessmentProfiling } from "@/api/types";
import { ArrowUpRight, Target } from "lucide-react";

export default function AssessmentTargetProfileSummary({ profiling, onEdit, campaignOwned = false }: {
  campaignOwned?: boolean;
  profiling?: AssessmentProfiling | null;
  onEdit?: () => void;
}) {
  const ta = useTranslations("assessment");
  const complete = Boolean(profiling?.complete);
  const hasAnswers = Object.keys(profiling?.answers ?? {}).length > 0;

  return (
    <div className="mt-4 border-t border-slate-100 pt-4">
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
        <Target className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" /> {ta("profile")} </div>
      <p className="mt-1.5 break-words text-sm font-medium leading-5 text-slate-800">{complete ? profiling?.profileName || ta("noProfileApplies") : hasAnswers ? ta("profileInProgress") : ta("profileNotStarted")}</p>
      <p className="mt-1 text-xs leading-5 text-slate-500">{complete ? profiling?.profileId ? ta("profileExpectations") : ta("noProfileComparison") : onEdit ? ta("profileOptional") : ta("profileIncomplete")}</p>
      {campaignOwned && <p className="mt-1 text-xs text-slate-500">{ta("campaignProfile")}</p>}
      {onEdit && (
        <button type="button" onClick={onEdit} className="mt-2 inline-flex items-center gap-1 rounded text-xs font-medium text-portal-action transition hover:text-portal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-portal-500 focus-visible:ring-offset-2">
          {complete ? ta("reviewAnswers") : hasAnswers ? ta("continueSetup") : ta("setupProfile")}
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
