"use client";

import { useTranslations } from "next-intl";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("common");
  return (
    <div role="alert" className="mx-auto max-w-lg px-6 py-20 text-center">
      <h1 className="text-2xl font-semibold text-slate-900">{t("errors.unexpectedTitle")}</h1>
      <p className="mt-3 text-slate-600">{t("errors.unexpectedDescription")}</p>
      <button type="button" onClick={reset} className="mt-6 rounded-md bg-indigo-700 px-4 py-2 text-white">
        {t("actions.retry")}
      </button>
    </div>
  );
}
