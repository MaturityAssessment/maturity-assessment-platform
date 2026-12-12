"use client";
import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import apiClient from "@/api/axios";
import { useLocale, useTranslations } from "next-intl";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";

import type { CampaignDetail, MaturityModel } from "@/api/types";
import { Modal } from "@/components/ui/modal";
import { headerButton, primaryButton } from "@/app/organization/components/OrganizationShell";
import CampaignProfileEditor, { type CampaignProfileSelection } from "../CampaignProfileEditor";
import { isCampaignExpired, toCampaignEndIso, toLocalDateTimeInput } from "../campaignForm";
import { formatDateTime, formatDay } from "./campaignFormat";
import CampaignLifecyclePanel from "./CampaignLifecyclePanel";
import useTourNavigationGuard from "@/components/guided-tour/useTourNavigationGuard";

export default function CampaignSettingsTab({ campaign, model, onChanged }: {
  campaign: CampaignDetail; model: MaturityModel; onChanged: () => Promise<void>;
}) {
  const t = useTranslations("campaigns");
  const common = useTranslations("common");
  const errorText = useTranslations("errors");
  const locale = useLocale();
  const router = useRouter();
  const ended = isCampaignExpired(campaign.endsAt);
  const [savedDeadline, setSavedDeadline] = useState(() => toLocalDateTimeInput(new Date(Math.max(Date.now(), Date.parse(campaign.endsAt)) + 7 * 86_400_000)));
  const [deadline, setDeadline] = useState(savedDeadline);
  const [savedProfile, setSavedProfile] = useState<CampaignProfileSelection>(() => campaign.targetProfile ? { customProfile: campaign.targetProfile } : null);
  const [profile, setProfile] = useState<CampaignProfileSelection>(savedProfile);
  const [busy, setBusy] = useState<"deadline" | "profile" | "delete" | null>(null);
  const [error, setError] = useState<{ section: string; key: RequestErrorKey } | null>(null);
  const [saved, setSaved] = useState<"deadlineSaved" | "profileSaved" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const started = campaign.participants.filter(participant => participant.assessmentId != null).length;
  const proposedEnd = toCampaignEndIso(deadline);
  const shared = campaign.mode === "SHARED_ORGANIZATION";
  const dirty = deadline !== savedDeadline || (!campaign.profileLocked && JSON.stringify(profile)
    !== JSON.stringify(savedProfile));
  useTourNavigationGuard(dirty, busy !== null);

  const run = async (section: "deadline" | "profile" | "delete", action: () => Promise<void>, success?: "deadlineSaved" | "profileSaved") => {
    setBusy(section); setError(null); setSaved(null);
    try { await action(); if (success) setSaved(success); }
    catch (actionError) { setError({ section, key: requestErrorKey(actionError, section === "deadline" ? "campaignExtend" : section === "profile" ? "campaignProfileSave" : "campaignDelete") }); }
    finally { setBusy(null); }
  };

  if (campaign.kind === "LEGACY_ARCHIVE" || campaign.finalizedAt) return (
    <div id="campaign-panel-settings" role="tabpanel" aria-labelledby="campaign-tab-settings" className="divide-y rounded-xl border border-slate-200 bg-white">
      <section className="p-5 sm:p-7">
        <h2 className="font-bold">{t("retainedSettings")}</h2>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 text-sm">
          <dt className="text-slate-500">{t("deadline")}</dt><dd>{formatDateTime(campaign.endsAt, locale)}</dd>
          <dt className="text-slate-500">{t("model")}</dt><dd className="break-words">{campaign.maturityModelName} v{campaign.maturityModelVersion}</dd>
          <dt className="text-slate-500">{t("targetProfile")}</dt><dd>{campaign.targetProfile?.name ?? t("none")}</dd>
        </dl>
      </section>
      <CampaignLifecyclePanel campaign={campaign} onChanged={onChanged} />
    </div>
  );

  return (
    <div id="campaign-panel-settings" role="tabpanel" aria-labelledby="campaign-tab-settings" className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
      {saved && <p role="status" className="m-5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{t(saved)}</p>}
      <fieldset>
      <Section id="deadline" title={t("deadline")} help={t("currentDeadline", { date: formatDateTime(campaign.endsAt, locale) })}>
        <form noValidate className="space-y-4" onSubmit={event => {
          event.preventDefault();
          if (!proposedEnd || Date.parse(proposedEnd) <= Math.max(Date.now(), Date.parse(campaign.endsAt))) {
            setError({ section: "deadline", key: "campaignLaterDeadline" }); setSaved(null); return;
          }
          void run("deadline", async () => {
            await apiClient.patch(`/api/v1/campaigns/${campaign.id}/deadline`, { endsAt: proposedEnd, revision: campaign.managementRevision });
            await onChanged();
            setSavedDeadline(deadline);
          }, "deadlineSaved");
        }}>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1.5 text-sm font-semibold text-slate-800">{t("newDeadline")}
              <input type="datetime-local" required value={deadline} onChange={event => setDeadline(event.target.value)}
                className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-normal focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
            </label>
            <button type="submit" className={primaryButton} disabled={busy !== null}>
              {busy === "deadline" ? t("extending") : proposedEnd ? t("extendTo", { date: formatDay(proposedEnd, locale) }) : t("extendDeadline")}
            </button>
          </div>
          <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-slate-700">
            <li>{t(shared ? "untilDeadlineShared" : "untilDeadlineIndividual")}</li>
            <li>{t(ended ? "reopenEnded" : "reopenActive")}</li>
            <li>{t("returnedDeadline")}</li>
          </ul>
          {error?.section === "deadline" && <p role="alert" className="text-sm text-red-700">{errorText(error.key)}</p>}
        </form>
      </Section>

      <Section id="profile" title={t("targetProfile")} help={t("profileSettingsHelp")}>
        {campaign.profileLocked && (
          <p className="mb-4 flex items-start gap-2 text-sm text-slate-700">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            {t("profileLocked")}
          </p>
        )}
        <form className="space-y-4" onSubmit={event => {
          event.preventDefault();
          void run("profile", async () => {
            await apiClient.put(`/api/v1/campaigns/${campaign.id}/profile`, { revision: campaign.profileRevision, managementRevision: campaign.managementRevision, selection: profile });
            await onChanged();
            setSavedProfile(profile);
          }, "profileSaved");
        }}>
          <CampaignProfileEditor model={model} value={profile} onChange={setProfile} disabled={busy !== null || campaign.profileLocked} />
          {!campaign.profileLocked && <button type="submit" className={primaryButton} disabled={busy !== null}>{busy === "profile" ? common("actions.saving") : t("saveProfile")}</button>}
          {error?.section === "profile" && <p role="alert" className="text-sm text-red-700">{errorText(error.key)}</p>}
        </form>
      </Section>

      <Section id="fixed" title={t("fixedTitle")} help={t(shared ? "fixedShared" : "fixedIndividual")}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 text-sm">
          <dt className="text-slate-500">{t("model")}</dt><dd className="font-semibold text-slate-900">{t("modelVersion", { name: campaign.maturityModelName, version: campaign.maturityModelVersion })}</dd>
          <dt className="text-slate-500">{t("answerMode")}</dt><dd className="font-semibold text-slate-900">{t(shared ? "fixedTeam" : "fixedPerson")}</dd>
          <dt className="text-slate-500">{t("created")}</dt><dd className="font-semibold text-slate-900">{formatDay(campaign.createdAt, locale)}</dd>
        </dl>
      </Section>

      <Section id="delete" title={t("delete")} help={t(shared ? "deleteSharedHelp" : "deleteIndividualHelp")}>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={`${headerButton} text-red-700 hover:border-red-200 hover:bg-red-50 hover:text-red-800`} disabled={started > 0 || busy !== null} onClick={() => setConfirmDelete(true)}>{t("delete")}</button>
          {started > 0 && <span className="text-sm text-slate-500">{t("existingAssessments", { count: started })}</span>}
        </div>
        {error?.section === "delete" && <p role="alert" className="mt-3 text-sm text-red-700">{errorText(error.key)}</p>}
      </Section>

      <Modal isOpen={confirmDelete} onClose={() => { if (busy !== "delete") setConfirmDelete(false); }} title={t("delete")} maxWidth="md" closeButtonDisabled={busy === "delete"}
        footer={
          <div className="flex justify-end gap-3">
            <button type="button" className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100" disabled={busy === "delete"} onClick={() => setConfirmDelete(false)}>{common("actions.cancel")}</button>
            <button type="button" className="inline-flex min-h-10 items-center rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50" disabled={busy === "delete"}
              onClick={() => void run("delete", async () => { await apiClient.delete(`/api/v1/campaigns/${campaign.id}`, { params: { revision: campaign.managementRevision } }); setConfirmDelete(false); router.push("/curator/campaigns"); })}>
              {busy === "delete" ? common("actions.deleting") : t("delete")}
            </button>
          </div>
        }>
        <p className="text-slate-700">{t.rich("deleteRequests", { name: chunks => <strong className="text-slate-900">{chunks}</strong>, campaignName: campaign.name, count: campaign.participants.length })}</p>
        {error?.section === "delete" && <p role="alert" className="mt-3 text-sm text-red-700">{errorText(error.key)}</p>}
      </Modal>
      </fieldset>
      <CampaignLifecyclePanel campaign={campaign} onChanged={onChanged} />

    </div>
  );
}

function Section({ id, title, help, children }: { id: string; title: string; help: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`settings-${id}`} className="grid gap-x-10 gap-y-4 p-5 sm:p-7 lg:grid-cols-[minmax(200px,300px)_minmax(0,1fr)]">
      <div>
        <h2 id={`settings-${id}`} className="text-base font-bold text-slate-950">{title}</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{help}</p>
      </div>
      <div className="min-w-0 max-w-2xl">{children}</div>
    </section>
  );
}
