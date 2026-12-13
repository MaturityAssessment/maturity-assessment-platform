"use client";

import { useTranslations } from "next-intl";
import TopNavbar from "@/components/navigation/TopNavbar";
import { Button } from "@/components/ui/button";
import type { AssessmentLoadIssue } from "./assessmentLoadError";

export default function AssessmentLoadFailure({ issue, onHome, onSwitchAccount }: {
  issue: AssessmentLoadIssue; onHome: () => void; onSwitchAccount: () => void;
}) {
  const t = useTranslations("assessment");
  const errors = useTranslations("errors");
  return <main className="min-h-screen bg-slate-50">
    <TopNavbar title={t("platformName")} />
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:py-10">
      <div role="alert" className="rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <h2 className="text-xl font-semibold text-slate-950">{t("assessmentOpenFailed")}</h2>
        <p className="mt-3 text-sm leading-6 text-slate-700">{errors(issue.key, issue.values)}</p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
          <Button type="button" onClick={onHome}>{t("backHome")}</Button>
          {issue.retryable && <Button type="button" variant="outline" onClick={() => window.location.reload()}>{t("tryAgain")}</Button>}
          {issue.switchAccount && <Button type="button" variant="outline" onClick={onSwitchAccount}>{t("anotherAccount")}</Button>}
        </div>
      </div>
    </div>
  </main>;
}
