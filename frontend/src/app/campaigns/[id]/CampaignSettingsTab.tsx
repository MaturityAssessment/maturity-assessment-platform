"use client";
import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import apiClient from "@/api/axios";
import { organizationError } from "@/api/organizations";
import type { CampaignDetail, MaturityModel } from "@/api/types";
import { Modal } from "@/components/ui/modal";
import { headerButton, primaryButton } from "@/app/organization/components/OrganizationShell";
import CampaignProfileEditor, { type CampaignProfileSelection } from "../CampaignProfileEditor";
import { isCampaignExpired, toCampaignEndIso, toLocalDateTimeInput } from "../campaignForm";
import { formatDateTime, formatDay } from "./campaignFormat";

export default function CampaignSettingsTab({ campaign, model, onChanged }: {
  campaign: CampaignDetail; model: MaturityModel; onChanged: () => Promise<void>;
}) {
  const router = useRouter();
  const ended = isCampaignExpired(campaign.endsAt);
  const [deadline, setDeadline] = useState(toLocalDateTimeInput(new Date(Math.max(Date.now(), Date.parse(campaign.endsAt)) + 7 * 86_400_000)));
  const [profile, setProfile] = useState<CampaignProfileSelection>(campaign.targetProfile ? { customProfile: campaign.targetProfile } : null);
  const [busy, setBusy] = useState<"deadline" | "profile" | "delete" | null>(null);
  const [error, setError] = useState<{ section: string; message: string } | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const started = campaign.participants.filter(participant => participant.assessmentId != null).length;
  const proposedEnd = toCampaignEndIso(deadline);
  const shared = campaign.mode === "SHARED_ORGANIZATION";

  const run = async (section: "deadline" | "profile" | "delete", action: () => Promise<void>, success?: string) => {
    setBusy(section); setError(null); setSaved(null);
    try { await action(); if (success) setSaved(success); }
    catch (actionError) { setError({ section, message: actionError instanceof Error && !("response" in actionError) ? actionError.message : organizationError(actionError) }); }
    finally { setBusy(null); }
  };

  return (
    <div id="campaign-panel-settings" role="tabpanel" aria-labelledby="campaign-tab-settings" className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
      {saved && <p role="status" className="m-5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{saved}</p>}
      <Section id="deadline" title="Deadline" help={`Currently ${formatDateTime(campaign.endsAt)}. You can move it later, not earlier.`}>
        <form className="space-y-4" onSubmit={event => {
          event.preventDefault();
          void run("deadline", async () => {
            if (!proposedEnd || Date.parse(proposedEnd) <= Math.max(Date.now(), Date.parse(campaign.endsAt))) throw new Error("Choose a date after the current deadline and in the future.");
            await apiClient.patch(`/api/v1/campaigns/${campaign.id}/deadline`, { endsAt: proposedEnd });
            await onChanged();
          }, "Deadline extended.");
        }}>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1.5 text-sm font-semibold text-slate-800">New deadline
              <input type="datetime-local" required value={deadline} onChange={event => setDeadline(event.target.value)}
                className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-normal focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
            </label>
            <button type="submit" className={primaryButton} disabled={busy !== null}>
              {busy === "deadline" ? "Extending…" : proposedEnd ? `Extend to ${formatDay(proposedEnd)}` : "Extend deadline"}
            </button>
          </div>
          <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-slate-700">
            <li>Until then, {shared ? "organizations" : "people"} can keep answering and submit for the first time.</li>
            <li>{ended ? "Drafts frozen by the deadline open again" : "If the deadline has passed, frozen drafts open again"}, with everything already answered.</li>
            <li>Returned work can always be corrected, before or after the deadline.</li>
          </ul>
          {error?.section === "deadline" && <p role="alert" className="text-sm text-red-700">{error.message}</p>}
        </form>
      </Section>

      <Section id="profile" title="Target profile" help="What results are compared against. Every assessment in the campaign uses the same one.">
        {campaign.profileLocked && (
          <p className="mb-4 flex items-start gap-2 text-sm text-slate-700">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            Locked because an assessment has been submitted, so every result is compared with the same targets.
          </p>
        )}
        <form className="space-y-4" onSubmit={event => {
          event.preventDefault();
          void run("profile", async () => {
            await apiClient.put(`/api/v1/campaigns/${campaign.id}/profile`, { revision: campaign.profileRevision, selection: profile });
            await onChanged();
          }, "Target profile saved for every assessment in this campaign.");
        }}>
          <CampaignProfileEditor model={model} value={profile} onChange={setProfile} disabled={busy !== null || campaign.profileLocked} />
          {!campaign.profileLocked && <button type="submit" className={primaryButton} disabled={busy !== null}>{busy === "profile" ? "Saving…" : "Save target profile"}</button>}
          {error?.section === "profile" && <p role="alert" className="text-sm text-red-700">{error.message}</p>}
        </form>
      </Section>

      <Section title="Fixed when created" help={`These cannot change, so every ${shared ? "organization" : "person"} answers the same questions in the same way.`}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 text-sm">
          <dt className="text-slate-500">Model</dt><dd className="font-semibold text-slate-900">{campaign.maturityModelName}, version {campaign.maturityModelVersion}</dd>
          <dt className="text-slate-500">How they answer</dt><dd className="font-semibold text-slate-900">{shared ? "As a team, one assessment per organization" : "Individually, one assessment per person"}</dd>
          <dt className="text-slate-500">Created</dt><dd className="font-semibold text-slate-900">{formatDay(campaign.createdAt)}</dd>
        </dl>
      </Section>

      <Section title="Delete campaign" help={`Only possible while no ${shared ? "organization" : "person"} has started an assessment.`}>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={`${headerButton} text-red-700 hover:border-red-200 hover:bg-red-50 hover:text-red-800`} disabled={started > 0 || busy !== null} onClick={() => setConfirmDelete(true)}>Delete campaign</button>
          {started > 0 && <span className="text-sm text-slate-500">{started} {started === 1 ? "assessment exists" : "assessments exist"} in this campaign.</span>}
        </div>
        {error?.section === "delete" && <p role="alert" className="mt-3 text-sm text-red-700">{error.message}</p>}
      </Section>

      <Modal isOpen={confirmDelete} onClose={() => { if (busy !== "delete") setConfirmDelete(false); }} title="Delete campaign" maxWidth="md" closeButtonDisabled={busy === "delete"}
        footer={
          <div className="flex justify-end gap-3">
            <button type="button" className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100" disabled={busy === "delete"} onClick={() => setConfirmDelete(false)}>Cancel</button>
            <button type="button" className="inline-flex min-h-10 items-center rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50" disabled={busy === "delete"}
              onClick={() => void run("delete", async () => { await apiClient.delete(`/api/v1/campaigns/${campaign.id}`); setConfirmDelete(false); router.push("/campaigns"); })}>
              {busy === "delete" ? "Deleting…" : "Delete campaign"}
            </button>
          </div>
        }>
        <p className="text-slate-700">Delete <strong className="text-slate-900">{campaign.name}</strong> and its {campaign.participants.length} requests? This cannot be undone.</p>
      </Modal>
    </div>
  );
}

function Section({ id, title, help, children }: { id?: string; title: string; help: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`settings-${title}`} className="grid gap-x-10 gap-y-4 p-5 sm:p-7 lg:grid-cols-[minmax(200px,300px)_minmax(0,1fr)]">
      <div>
        <h2 id={`settings-${title}`} className="text-base font-bold text-slate-950">{title}</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{help}</p>
      </div>
      <div className="min-w-0 max-w-2xl">{children}</div>
    </section>
  );
}
