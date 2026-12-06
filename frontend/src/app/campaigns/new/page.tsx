"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { requestErrorKey, type RequestIssue, type RequestErrorKey } from "@/i18n/requestError";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, Search, X } from "lucide-react";
import apiClient from "@/api/axios";
import type { CampaignDetail, CampaignMode, MaturityModel, MaturityModelSummary } from "@/api/types";
import { PageLoading, SideNavbar } from "@/components";
import { useAuth } from "@/context";
import { cn } from "@/lib/utils";
import { headerButton, primaryButton } from "@/app/organization/components/OrganizationShell";
import CampaignProfileEditor, { type CampaignProfileSelection } from "../CampaignProfileEditor";
import { buildCreateCampaignRequest, parseParticipantEmails, toLocalDateTimeInput, type CampaignDraftField } from "../campaignForm";
import { deadlinePhrase, formatDateTime } from "../[id]/campaignFormat";
import useTourNavigationGuard from "@/components/guided-tour/useTourNavigationGuard";

const DAY = 86_400_000;
const inputClass = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-slate-50";

/** Full-page campaign setup; the primary action stays in a bar fixed to the bottom of the page. */
export default function NewCampaignPage() {
  const t = useTranslations("campaigns");
  const common = useTranslations("common");
  const errorText = useTranslations("errors");
  const locale = useLocale();
  const router = useRouter();
  const { isAuthenticated, user } = useAuth();
  const [models, setModels] = useState<MaturityModelSummary[]>([]);
  const [organizations, setOrganizations] = useState<{ id: number; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<RequestErrorKey | null>(null);

  const [name, setName] = useState("");
  const [maturityModelId, setMaturityModelId] = useState("");
  const [model, setModel] = useState<MaturityModel | null>(null);
  const [mode, setMode] = useState<CampaignMode>("SHARED_ORGANIZATION");
  const [organizationIds, setOrganizationIds] = useState<number[]>([]);
  const [organizationQuery, setOrganizationQuery] = useState("");
  const [emails, setEmails] = useState("");
  const [initialEndsAt] = useState(() => toLocalDateTimeInput(new Date(Date.now() + 14 * DAY)));
  const [endsAt, setEndsAt] = useState(initialEndsAt);
  const [profile, setProfile] = useState<CampaignProfileSelection>(null);
  const [error, setError] = useState<(RequestIssue & { field?: CampaignDraftField }) | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const sections = useRef<Partial<Record<CampaignDraftField, HTMLElement | null>>>({});

  useEffect(() => {
    if (isAuthenticated === null) return;
    if (!isAuthenticated || !user) { router.replace("/dashboard"); return; }
    Promise.all([
      apiClient.get<MaturityModelSummary[]>("/api/v1/maturity-model"),
      apiClient.get<{ id: number; name: string }[]>("/api/v1/auth/organizations"),
    ]).then(([modelResponse, organizationResponse]) => {
      const active = modelResponse.data.filter(item => item.isActive).sort((left, right) => left.name.localeCompare(right.name));
      setModels(active);
      setMaturityModelId(current => current || String(active[0]?.id ?? ""));
      setOrganizations([...organizationResponse.data].sort((left, right) => left.name.localeCompare(right.name)));
    }).catch((failure: any) => setLoadError(requestErrorKey(failure, "campaignLoadSetup")))
      .finally(() => setLoading(false));
  }, [isAuthenticated, router, user]);

  useEffect(() => {
    let active = true;
    setModel(null);
    if (maturityModelId) apiClient.get<MaturityModel>(`/api/v1/maturity-model/${maturityModelId}`).then(response => { if (active) setModel(response.data); }).catch(() => undefined);
    return () => { active = false; };
  }, [maturityModelId]);

  const selectedModel = models.find(item => String(item.id) === maturityModelId) ?? null;
  const dirty = name !== "" || emails !== "" || organizationIds.length > 0 || profile !== null
    || mode !== "SHARED_ORGANIZATION" || endsAt !== initialEndsAt
    || (maturityModelId !== "" && maturityModelId !== String(models[0]?.id ?? ""));
  useTourNavigationGuard(dirty, submitting);
  const parsedEmails = useMemo(() => parseParticipantEmails(emails), [emails]);
  const shared = mode === "SHARED_ORGANIZATION";
  const targetCount = shared ? organizationIds.length : parsedEmails.emails.length;
  const targetNames = shared ? organizations.filter(item => organizationIds.includes(item.id)).map(item => item.name) : parsedEmails.emails;
  const visibleOrganizations = useMemo(() => {
    const query = organizationQuery.trim().toLocaleLowerCase();
    return organizations.filter(item => !query || item.name.toLocaleLowerCase().includes(query));
  }, [organizationQuery, organizations]);

  const edit = <T,>(setter: (value: T) => void) => (value: T) => { setter(value); setError(null); };

  const create = async () => {
    const result = buildCreateCampaignRequest({ name, maturityModelId, endsAt, mode, emails, organizationIds, profile });
    if ("error" in result) {
      setError({ ...result.error, field: result.field });
      sections.current[result.field]?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSubmitting(true); setError(null);
    try {
      const response = await apiClient.post<CampaignDetail>("/api/v1/campaigns", result.request);
      router.push(`/campaigns/${response.data.id}`);
    } catch (failure: any) {
      setError({ key: requestErrorKey(failure, "campaignCreate") });
      setSubmitting(false);
    }
  };

  if (loading || isAuthenticated === null) {
    return (
      <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row [&>aside]:sticky [&>aside]:top-0">
        <SideNavbar />
        <main className="min-w-0 flex-1"><PageLoading message={common("loading")} /></main>
      </div>
    );
  }

  const fieldError = (field: CampaignDraftField) => error?.field === field
    ? <p role="alert" className="mt-2 text-sm font-medium text-red-700">{errorText(error.key, error.values)}</p> : null;
  const deadlineIso = (() => { const date = new Date(endsAt); return Number.isNaN(date.getTime()) ? null : date.toISOString(); })();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row [&>aside]:sticky [&>aside]:top-0">
      <SideNavbar />
      <main className="relative flex min-w-0 flex-1 flex-col">
        <div className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
          <Link href="/campaigns" className="inline-flex items-center gap-1.5 rounded text-sm font-semibold text-indigo-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />{t("title")}
          </Link>
          <header className="mt-3">
            <p className="mb-2 text-sm font-semibold uppercase tracking-[0.16em] text-indigo-600">{t("new")}</p>
            <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">{t("createTitle")}</h1>
            <p className="mt-2 text-sm text-slate-600 sm:text-base">
              {t("createHelp")}
            </p>
          </header>

          {loadError && <p role="alert" className="mt-6 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{errorText(loadError)}</p>}
          {models.length === 0 && !loadError && (
            <p className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{t("activateModel")}</p>
          )}

          <div className="mt-7 flex flex-col gap-6 lg:flex-row lg:items-start">
            <form id="new-campaign-form" className="min-w-0 flex-1 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white" onSubmit={event => { event.preventDefault(); void create(); }} noValidate>
              <Step number={1} title={t("nameModel")} refSetter={element => { sections.current.name = element; sections.current.model = element; }}>
                <div className="grid gap-4 min-[1360px]:grid-cols-2">
                  <label className="block text-sm font-semibold text-slate-800">{t("name")}
                    <input value={name} maxLength={150} onChange={event => edit(setName)(event.target.value)} placeholder={t("namePlaceholder")} className={cn(inputClass, "mt-1.5 font-normal")} aria-invalid={error?.field === "name"} />
                  </label>
                  <label className="block text-sm font-semibold text-slate-800">{t("maturityModel")}
                    <select value={maturityModelId} onChange={event => { edit(setMaturityModelId)(event.target.value); setProfile(null); }} disabled={models.length === 0} className={cn(inputClass, "mt-1.5 font-normal")}>
                      {models.map(item => <option key={item.id} value={item.id}>{t("modelVersion", { name: item.name, version: item.version ?? 1 })}{item.domainName ? ` · ${item.domainName}` : ""}</option>)}
                    </select>
                  </label>
                </div>
                {selectedModel && <p className="mt-2 text-sm text-slate-500">{t("modelStructure", { dimensions: selectedModel.dimensionCount, modules: selectedModel.moduleCount, questions: selectedModel.totalQuestions })}</p>}
                {fieldError("name")}{fieldError("model")}
              </Step>

              <Step number={2} title={t("answerMode")} help={t("modeFixed")}>
                <div role="radiogroup" aria-label={t("answerMode")} className="grid gap-3 min-[1360px]:grid-cols-2">
                  {([
                    ["SHARED_ORGANIZATION", t("teamChoice"), t("teamChoiceHelp")],
                    ["INDIVIDUAL", t("individualChoice"), t("individualChoiceHelp")],
                  ] as const).map(([value, title, description]) => (
                    <label key={value} className={cn("flex cursor-pointer gap-3 rounded-lg border p-4 transition", mode === value ? "border-indigo-600 bg-indigo-50/40 ring-1 ring-indigo-600" : "border-slate-300 hover:border-slate-400")}>
                      <input type="radio" name="mode" value={value} checked={mode === value} onChange={() => edit(setMode)(value)} className="mt-0.5 h-[18px] w-[18px] accent-indigo-600" />
                      <span><span className="block text-[15px] font-semibold text-slate-900">{title}</span><span className="mt-0.5 block text-[13px] leading-relaxed text-slate-600">{description}</span></span>
                    </label>
                  ))}
                </div>
              </Step>

              <Step number={3} title={t(shared ? "organizations" : "people")} refSetter={element => { sections.current.targets = element; }}
                help={t(shared ? "organizationTargetsHelp" : "peopleTargetsHelp")}>
                {shared ? (
                  <>
                    {organizationIds.length > 0 && (
                      <div className="mb-3 flex flex-wrap gap-2">
                        {organizationIds.length <= 30 ? organizations.filter(item => organizationIds.includes(item.id)).map(item => (
                          <span key={item.id} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 py-1 pl-3 pr-1 text-[13px] font-semibold text-indigo-900">
                            {item.name}
                            <button type="button" aria-label={t("removeTarget", { name: item.name })} onClick={() => edit(setOrganizationIds)(organizationIds.filter(id => id !== item.id))} className="inline-flex h-6 w-6 items-center justify-center rounded-full text-indigo-700 hover:bg-indigo-100"><X className="h-3.5 w-3.5" aria-hidden="true" /></button>
                          </span>
                        )) : <span className="text-sm font-semibold text-slate-700">{t("organizationsSelected", { count: organizationIds.length })}</span>}
                      </div>
                    )}
                    <div className="overflow-hidden rounded-lg border border-slate-300">
                      <label className="relative block border-b border-slate-200">
                        <span className="sr-only">{t("findOrganizations")}</span>
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                        <input type="search" value={organizationQuery} onChange={event => setOrganizationQuery(event.target.value)} placeholder={t("findOrganizationsPlaceholder")} className="min-h-11 w-full pl-9 pr-3 text-sm focus:outline-none" />
                      </label>
                      <fieldset className="max-h-64 overflow-y-auto">
                        <legend className="sr-only">{t("organizations")}</legend>
                        {visibleOrganizations.length === 0 && <p className="p-4 text-sm text-slate-500">{t("noOrganizations")}</p>}
                        {visibleOrganizations.map(item => (
                          <label key={item.id} className="flex min-h-11 cursor-pointer items-center gap-3 border-t border-slate-100 px-4 py-2 text-sm text-slate-800 first:border-t-0 hover:bg-slate-50">
                            <input type="checkbox" className="h-[18px] w-[18px] accent-indigo-600" checked={organizationIds.includes(item.id)}
                              onChange={event => edit(setOrganizationIds)(event.target.checked ? [...organizationIds, item.id] : organizationIds.filter(id => id !== item.id))} />
                            {item.name}
                          </label>
                        ))}
                      </fieldset>
                    </div>
                  </>
                ) : (
                  <label className="block text-sm font-semibold text-slate-800">{t("emailAddresses")}
                    <textarea rows={6} value={emails} onChange={event => edit(setEmails)(event.target.value)} placeholder={t("emailsPlaceholder")}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 font-mono text-sm font-normal focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" aria-invalid={error?.field === "targets"} />
                    <span className="mt-1 block text-[13px] font-normal text-slate-500">
                      {t("emailSummary", { valid: parsedEmails.emails.length, invalid: parsedEmails.invalidEmails.length, duplicates: parsedEmails.duplicateEmails.length })}
                    </span>
                  </label>
                )}
                {fieldError("targets")}
              </Step>

              <Step number={4} title={t("deadline")} help={t("deadlineHelp")} refSetter={element => { sections.current.deadline = element; }}>
                <div className="flex flex-wrap items-end gap-3">
                  <label className="flex flex-col text-sm font-semibold text-slate-800">{t("endsOn")}
                    <input type="datetime-local" value={endsAt} min={toLocalDateTimeInput(new Date())} onChange={event => edit(setEndsAt)(event.target.value)} className={cn(inputClass, "mt-1.5 w-auto font-normal")} aria-invalid={error?.field === "deadline"} />
                  </label>
                  {([{ id: "inTwoWeeks", days: 14 }, { id: "inOneMonth", days: 30 }] as const).map(({ id, days }) => (
                    <button key={id} type="button" className={headerButton} onClick={() => edit(setEndsAt)(toLocalDateTimeInput(new Date(Date.now() + days * DAY)))}>{t(id)}</button>
                  ))}
                </div>
                {fieldError("deadline")}
              </Step>

              <Step number={5} title={t("targetProfile")} optional help={t("profileHelp")}>
                <CampaignProfileEditor model={model} value={profile} onChange={edit(setProfile)} disabled={!model} />
              </Step>
            </form>

            <aside aria-labelledby="new-campaign-summary" className="w-full rounded-xl border border-slate-200 bg-white p-5 sm:p-6 lg:sticky lg:top-6 lg:w-80 lg:shrink-0 min-[1360px]:w-96">
              <h2 id="new-campaign-summary" className="text-[17px] font-bold text-slate-950">{t("summary")}</h2>
              <p className="mt-3 text-xl font-bold text-slate-950">{t(shared ? "requestedShared" : "requestedIndividual", { count: targetCount })}</p>
              <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="text-slate-500">{t("model")}</dt><dd className="min-w-0 break-words font-semibold text-slate-900">{selectedModel ? `${selectedModel.name} v${selectedModel.version ?? 1}` : "–"}</dd>
                <dt className="text-slate-500">{t("deadline")}</dt><dd className="font-semibold text-slate-900">{deadlineIso ? `${formatDateTime(deadlineIso, locale)} · ${deadlinePhrase(deadlineIso, undefined, t, locale)}` : "–"}</dd>
                <dt className="text-slate-500">{t("target")}</dt><dd className="font-semibold text-slate-900">{profile?.customProfile?.name || (profile?.existingProfileId ? model?.targetProfiles?.profiles?.find(item => item.id === profile.existingProfileId)?.name ?? t("modelProfile") : t("none"))}</dd>
              </dl>
              {targetNames.length > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <p className="text-sm font-semibold text-slate-900">{t("whoAsked")}</p>
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {targetNames.slice(0, 8).map(target => <li key={target} className="max-w-full truncate rounded-full bg-indigo-50 px-2.5 py-0.5 text-[13px] font-semibold text-indigo-900">{target}</li>)}
                    {targetNames.length > 8 && <li className="px-1 py-0.5 text-[13px] text-slate-500">{t("moreTargets", { count: targetNames.length - 8 })}</li>}
                  </ul>
                </div>
              )}
              <div className="mt-4 border-t border-slate-100 pt-4">
                <p className="text-sm font-semibold text-slate-900">{t("whatNext")}</p>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-slate-700">
                  {shared ? (
                    <>
                      <li>{t("nextSharedRequest")}</li>
                      <li>{t("nextSharedStart")}</li>
                    </>
                  ) : (
                    <>
                      <li>{t("nextIndividualRequest")}</li>
                      <li>{t("nextIndividualStart")}</li>
                    </>
                  )}
                  <li>{t("nextResults")}</li>
                </ol>
              </div>
              {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{errorText(error.key, error.values)}</p>}
              <div className="mt-5 flex flex-col gap-2">
                <button type="submit" form="new-campaign-form" className={primaryButton} disabled={submitting || models.length === 0}>
                  {submitting ? t("creating") : t("createSend", { count: targetCount })}
                </button>
                <Link href="/campaigns" className="inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">{common("actions.cancel")}</Link>
              </div>
              <p className="mt-3 text-center text-[13px] text-slate-500">{t("fixedHelp")}</p>
            </aside>
          </div>
        </div>
      </main>
    </div>
  );
}

function Step({ number, title, help, optional, refSetter, children }: {
  number: number; title: string; help?: string; optional?: boolean; refSetter?: (element: HTMLElement | null) => void; children: ReactNode;
}) {
  const t = useTranslations("campaigns");
  return (
    <section ref={refSetter} aria-labelledby={`campaign-step-${number}`} className="grid gap-4 p-5 sm:grid-cols-[40px_minmax(0,1fr)] sm:p-6">
      <span aria-hidden="true" className="hidden h-8 w-8 items-center justify-center rounded-full bg-indigo-50 text-sm font-bold text-indigo-800 sm:inline-flex">{number}</span>
      <div className="min-w-0">
        <h2 id={`campaign-step-${number}`} className="text-base font-bold text-slate-950">{title}{optional && <span className="ml-2 text-sm font-normal text-slate-500">{t("optional")}</span>}</h2>
        {help && <p className="mt-1 text-sm leading-relaxed text-slate-500">{help}</p>}
        <div className="mt-4">{children}</div>
      </div>
    </section>
  );
}
