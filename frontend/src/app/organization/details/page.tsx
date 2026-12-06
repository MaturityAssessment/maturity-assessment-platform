"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import axios from "axios";
import apiClient from "@/api/axios";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { useAuth } from "@/context/AuthContext";
import OrganizationShell, { Notice } from "../components/OrganizationShell";
import useOrganizationPeople from "../useOrganizationPeople";
import WorkspacePageTour from "@/components/guided-tour/WorkspacePageTour";

export default function OrganizationDetailsPage() {
  const t = useTranslations("organization");
  const errorText = useTranslations("errors");
  const { user, refreshUserData } = useAuth();
  const people = useOrganizationPeople();
  const saved = user?.organizationName || "";
  const [name, setName] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  useEffect(() => setName(saved), [saved]);
  const changed = name.trim() !== saved.trim() && name.trim().length > 0;

  useEffect(() => {
    if (!changed) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed]);

  return (
    <OrganizationShell tab="details" subtitle={t("detailsSubtitle")}
      waitingCount={people.members.filter(member => member.access === "REQUESTED").length}>
      <WorkspacePageTour page="organizationDetails" ready={people.administrator && !people.loading && !people.error} blocked={busy || changed} />
      {error && <Notice tone="error">{errorText(error)}</Notice>}
      {savedNotice && <Notice tone="success">{t("nameUpdated")}</Notice>}
      <section aria-labelledby="details-heading" className="max-w-2xl rounded-xl border border-slate-200 bg-white p-6">
        <h2 id="details-heading" className="text-[17px] font-bold text-slate-900">{t("detailsTitle")}</h2>
        <form className="mt-4" onSubmit={async event => {
          event.preventDefault(); setError(null); setSavedNotice(false);
          if (!name.trim() || name.trim().length > 255) { setError("organizationNameInvalid"); return; }
          setBusy(true);
          try { await apiClient.put("/api/v1/organizations/me", { name: name.trim() }); await refreshUserData(); setSavedNotice(true); }
          catch (saveError) {
            // Renaming uses REQUEST_REJECTED/409 for both duplicate-name checks and unique-key races.
            setError(requestErrorKey(saveError, axios.isAxiosError(saveError) && saveError.response?.status === 409
              ? "organizationNameInUse" : "organizationDetailsSave"));
          }
          finally { setBusy(false); }
        }}>
          <label htmlFor="organization-name" className="text-sm font-semibold text-slate-800">{t("name")}</label>
          <input data-help-tour="organization-name" id="organization-name" required maxLength={255} value={name} onChange={event => setName(event.target.value)}
            className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
          <p className="mt-1.5 text-sm text-slate-600">{t("nameHelp")}</p>
          <div className="mt-5 flex justify-end gap-2">
            {changed && <button type="button" onClick={() => setName(saved)} className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">{t("discard")}</button>}
            <button data-help-tour="organization-save" type="submit" disabled={busy || !changed} className="inline-flex min-h-10 items-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">{t("saveName")}</button>
          </div>
        </form>
        <dl data-help-tour="organization-reference" className="mt-6 grid gap-x-6 gap-y-2 border-t border-slate-100 pt-5 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-slate-600">{t("reference")}</dt><dd className="font-medium text-slate-900">{user?.organizationId ?? "—"}</dd>
          <dt className="text-slate-600">{t("accounts")}</dt><dd className="text-slate-900">{t("affiliationHelp")}</dd>
        </dl>
      </section>
    </OrganizationShell>
  );
}
