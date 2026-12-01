"use client";
import { useEffect, useMemo, useState } from "react";
import apiClient from "@/api/axios";
import { organizationError } from "@/api/organizations";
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
  const shared = campaign.mode === "SHARED_ORGANIZATION";
  const [organizations, setOrganizations] = useState<{ id: number; name: string }[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [emails, setEmails] = useState("");
  const [preview, setPreview] = useState<CampaignParticipant[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !shared) return;
    apiClient.get<{ id: number; name: string }[]>("/api/v1/auth/organizations")
      .then(response => setOrganizations(response.data))
      .catch(loadError => setError(organizationError(loadError)));
  }, [open, shared]);

  const existing = useMemo(() => new Map(campaign.participants.filter(item => item.organizationId != null).map(item => [item.organizationId!, item])), [campaign.participants]);
  const visible = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return organizations.filter(organization => !normalized || organization.name.toLocaleLowerCase().includes(normalized))
      .sort((left, right) => Number(existing.has(left.id)) - Number(existing.has(right.id)) || left.name.localeCompare(right.name));
  }, [existing, organizations, query]);

  const reset = () => { setQuery(""); setSelected([]); setEmails(""); setPreview(null); setError(""); };
  const close = () => { if (busy) return; reset(); onClose(); };
  const payload = () => {
    if (shared) return { participantEmails: [], organizationIds: selected };
    const parsed = parseParticipantEmails(emails);
    if (parsed.invalidEmails.length) throw new Error(`Check these addresses: ${parsed.invalidEmails.join(", ")}`);
    return { participantEmails: parsed.emails, organizationIds: [] };
  };
  const submit = async () => {
    setBusy(true); setError("");
    try {
      const body = payload();
      if (body.organizationIds.length + body.participantEmails.length === 0) throw new Error(shared ? "Choose at least one organization." : "Enter at least one email address.");
      if (!preview) {
        const response = await apiClient.post<CampaignParticipant[]>(`/api/v1/campaigns/${campaign.id}/assignments/preview`, body);
        setPreview(response.data);
      } else {
        await apiClient.post(`/api/v1/campaigns/${campaign.id}/assignments`, body);
        await onSent();
        reset(); onClose();
      }
    } catch (submitError) {
      setError(submitError instanceof Error && !("response" in submitError) ? submitError.message : organizationError(submitError));
    } finally { setBusy(false); }
  };
  const count = preview?.length ?? 0;

  return (
    <Modal isOpen={open} onClose={close} title={shared ? "Invite more organizations" : "Invite more people"} maxWidth="xl" closeButtonDisabled={busy}
      footer={
        <div className="flex flex-wrap justify-end gap-3">
          {preview && <button type="button" onClick={() => setPreview(null)} disabled={busy} className="inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">Change selection</button>}
          <button type="button" onClick={close} disabled={busy} className="inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
          <button type="button" onClick={() => void submit()} disabled={busy || (preview !== null && count === 0)} className={primaryButton}>
            {busy ? "Working…" : preview ? `Send ${count} ${count === 1 ? "request" : "requests"}` : "Review requests"}
          </button>
        </div>
      }>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          They answer the same model{campaign.targetProfile ? " with the same target profile" : ""} by the same deadline ({formatDay(campaign.endsAt)}, {deadlinePhrase(campaign.endsAt).toLocaleLowerCase()}).
        </p>
        {preview ? (
          <div role="status" className="rounded-lg bg-indigo-50 p-4 text-sm text-indigo-950">
            {count === 0 ? "Everyone selected is already in this campaign." : (
              <>
                <p><strong>{count} new {count === 1 ? "request" : "requests"}.</strong> {shared ? "An administrator of each organization will see it on their Dashboard and must accept before their team can start." : "Each person gets an invitation and starts their own assessment."} You can copy an invitation link for each afterwards.</p>
                <ul className="mt-2 list-disc pl-5">{preview.map((item, index) => <li key={index}>{targetName(item)}</li>)}</ul>
              </>
            )}
          </div>
        ) : shared ? (
          <>
            <label className="block text-sm font-semibold text-slate-800">Find organizations
              <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Type a name"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
            </label>
            <fieldset className="max-h-72 overflow-y-auto rounded-lg border border-slate-200">
              <legend className="sr-only">Organizations</legend>
              {visible.length === 0 && <p className="p-4 text-sm text-slate-500">{organizations.length === 0 ? "Loading organizations…" : "No organization matches."}</p>}
              {visible.map(organization => {
                const already = existing.get(organization.id);
                return (
                  <label key={organization.id} className={`flex min-h-11 items-center gap-3 border-t border-slate-100 px-4 py-2 text-sm first:border-t-0 ${already ? "bg-slate-50 text-slate-500" : "text-slate-800"}`}>
                    <input type="checkbox" className="h-[18px] w-[18px] accent-indigo-600" disabled={Boolean(already) || busy}
                      checked={Boolean(already) || selected.includes(organization.id)}
                      onChange={event => setSelected(current => event.target.checked ? [...current, organization.id] : current.filter(id => id !== organization.id))} />
                    {organization.name}
                    {already && <span className="ml-auto text-[13px]">{already.invitationStatus === "DECLINED" ? "Declined" : "Already in this campaign"}</span>}
                  </label>
                );
              })}
            </fieldset>
            <p className="text-sm text-slate-500">{selected.length} selected</p>
          </>
        ) : (
          <label className="block text-sm font-semibold text-slate-800">Email addresses
            <textarea rows={5} value={emails} onChange={event => setEmails(event.target.value)} placeholder="One per line, or separated by commas"
              className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 text-sm font-normal focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
            <span className="mt-1 block text-[13px] font-normal text-slate-500">People without an account must register with an organization first.</span>
          </label>
        )}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </div>
    </Modal>
  );
}
