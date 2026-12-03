"use client";
import { useEffect, useMemo, useState } from "react";
import apiClient from "@/api/axios";
import { useLocale, useTranslations } from "next-intl";
import { requestErrorKey, type RequestIssue } from "@/i18n/requestError";

import type { CampaignDetail, CampaignParticipant } from "@/api/types";
import { Modal } from "@/components/ui/modal";
import { primaryButton } from "@/app/organization/components/OrganizationShell";
import { parseParticipantEmails } from "../campaignForm";
import { targetName } from "../campaignStages";
import { deadlinePhrase, formatDay } from "./campaignFormat";

/** Adds requests to a running campaign: organizations in shared mode, email addresses in individual mode. Always previews first. */
export default function CampaignInviteDialog({ open, campaign, onClose, onSent }: {
  open: boolean; campaign: CampaignDetail; onClose: () => void; onSent: () => Promise<void>;
}) {
  const t = useTranslations("campaigns");
  const common = useTranslations("common");
  const errorText = useTranslations("errors");
  const locale = useLocale();
  const shared = campaign.mode === "SHARED_ORGANIZATION";
  const [organizations, setOrganizations] = useState<{ id: number; name: string }[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [emails, setEmails] = useState("");
  const [preview, setPreview] = useState<CampaignParticipant[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RequestIssue | null>(null);
  const [loadingOrganizations, setLoadingOrganizations] = useState(false);

  useEffect(() => {
    if (!open || !shared) return;
    setLoadingOrganizations(true);
    apiClient.get<{ id: number; name: string }[]>("/api/v1/auth/organizations")
      .then(response => setOrganizations(response.data))
      .catch(loadError => setError({ key: requestErrorKey(loadError, "campaignLoadOrganizations") }))
      .finally(() => setLoadingOrganizations(false));
  }, [open, shared]);

  const existing = useMemo(() => new Map(campaign.participants.filter(item => item.organizationId != null).map(item => [item.organizationId!, item])), [campaign.participants]);
  const visible = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return organizations.filter(organization => !normalized || organization.name.toLocaleLowerCase().includes(normalized))
      .sort((left, right) => Number(existing.has(left.id)) - Number(existing.has(right.id)) || left.name.localeCompare(right.name));
  }, [existing, organizations, query]);

  const reset = () => { setQuery(""); setSelected([]); setEmails(""); setPreview(null); setError(null); };
  const close = () => { if (busy) return; reset(); onClose(); };
  const submit = async () => {
    const parsed = parseParticipantEmails(shared ? "" : emails);
    if (parsed.invalidEmails.length) { setError({ key: "campaignEmailInvalid", values: { email: parsed.invalidEmails[0] } }); return; }
    const body = { participantEmails: shared ? [] : parsed.emails, organizationIds: shared ? selected : [] };
    if (body.organizationIds.length + body.participantEmails.length === 0) {
      setError({ key: shared ? "campaignOrganizationsRequired" : "campaignEmailsRequired" }); return;
    }
    setBusy(true); setError(null);
    try {
      if (!preview) {
        const response = await apiClient.post<CampaignParticipant[]>(`/api/v1/campaigns/${campaign.id}/assignments/preview`, body);
        setPreview(response.data);
      } else {
        await apiClient.post(`/api/v1/campaigns/${campaign.id}/assignments`, body);
        await onSent();
        reset(); onClose();
      }
    } catch (submitError) {
      setError({ key: requestErrorKey(submitError, preview ? "campaignSend" : "campaignPreview") });
    } finally { setBusy(false); }
  };
  const count = preview?.length ?? 0;

  return (
    <Modal isOpen={open} onClose={close} title={t(shared ? "inviteMoreOrganizations" : "inviteMorePeople")} maxWidth="xl" closeButtonDisabled={busy}
      footer={
        <div className="flex flex-wrap justify-end gap-3">
          {preview && <button type="button" onClick={() => setPreview(null)} disabled={busy} className="inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">{t("changeSelection")}</button>}
          <button type="button" onClick={close} disabled={busy} className="inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">{common("actions.cancel")}</button>
          <button type="button" onClick={() => void submit()} disabled={busy || (preview !== null && count === 0)} className={primaryButton}>
            {busy ? t("working") : preview ? t("sendRequests", { count }) : t("reviewRequests")}
          </button>
        </div>
      }>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          {t(campaign.targetProfile ? "inviteProfileDeadline" : "inviteDeadline", { date: formatDay(campaign.endsAt, locale), deadline: deadlinePhrase(campaign.endsAt, undefined, t, locale) })}
        </p>
        {preview ? (
          <div role="status" className="rounded-lg bg-indigo-50 p-4 text-sm text-indigo-950">
            {count === 0 ? t("alreadyAll") : (
              <>
                <p><strong>{t("newRequests", { count })}</strong> {t(shared ? "inviteSharedHelp" : "inviteIndividualHelp")}</p>
                <ul className="mt-2 list-disc pl-5">{preview.map((item, index) => <li key={index}>{targetName(item, t)}</li>)}</ul>
              </>
            )}
          </div>
        ) : shared ? (
          <>
            <label className="block text-sm font-semibold text-slate-800">{t("findOrganizations")}
              <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t("typeName")}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
            </label>
            <fieldset className="max-h-72 overflow-y-auto rounded-lg border border-slate-200">
              <legend className="sr-only">{t("organizations")}</legend>
              {visible.length === 0 && <p className="p-4 text-sm text-slate-500">{t(loadingOrganizations ? "loadingOrganizations" : "noOrganizations")}</p>}
              {visible.map(organization => {
                const already = existing.get(organization.id);
                return (
                  <label key={organization.id} className={`flex min-h-11 items-center gap-3 border-t border-slate-100 px-4 py-2 text-sm first:border-t-0 ${already ? "bg-slate-50 text-slate-500" : "text-slate-800"}`}>
                    <input type="checkbox" className="h-[18px] w-[18px] accent-indigo-600" disabled={Boolean(already) || busy}
                      checked={Boolean(already) || selected.includes(organization.id)}
                      onChange={event => setSelected(current => event.target.checked ? [...current, organization.id] : current.filter(id => id !== organization.id))} />
                    {organization.name}
                    {already && <span className="ml-auto text-[13px]">{t(already.invitationStatus === "DECLINED" ? "declined" : "alreadyInCampaign")}</span>}
                  </label>
                );
              })}
            </fieldset>
            <p className="text-sm text-slate-500">{t("selected", { count: selected.length })}</p>
          </>
        ) : (
          <label className="block text-sm font-semibold text-slate-800">{t("emailAddresses")}
            <textarea rows={5} value={emails} onChange={event => setEmails(event.target.value)} placeholder={t("emailsHelp")}
              className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 text-sm font-normal focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
            <span className="mt-1 block text-[13px] font-normal text-slate-500">{t("registerFirst")}</span>
          </label>
        )}
        {error && <p role="alert" className="text-sm text-red-700">{errorText(error.key, error.values)}</p>}
      </div>
    </Modal>
  );
}
