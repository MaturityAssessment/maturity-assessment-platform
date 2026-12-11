"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Send, Users } from "lucide-react";
import apiClient from "@/api/axios";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { invitationStatusLabel } from "../dashboardAssessments";
import type { CampaignParticipant } from "@/api/types";
import type { CollaborationInvitation } from "@/app/assessment/sharedAssessments";

const actionClass = "rounded text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 disabled:cursor-not-allowed disabled:opacity-50";

/**
 * Campaign requests and team invitations waiting for an answer, in one compact card.
 * A campaign link (?campaignAssignmentId=) also shows that request when it is no longer pending.
 */
export default function HomeInvitations({ onChanged, onReady }: { onChanged: () => void; onReady?: () => void }) {
  const t = useTranslations();
  const format = useFormatter();
  const router = useRouter();
  const [assignments, setAssignments] = useState<CampaignParticipant[]>([]);
  const [invitations, setInvitations] = useState<CollaborationInvitation[]>([]);
  const [requestedId, setRequestedId] = useState<number | null>(null);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => { const id = Number(new URLSearchParams(window.location.search).get("campaignAssignmentId")); if (Number.isSafeInteger(id) && id > 0) setRequestedId(id); }, []);
  useEffect(() => { if (requestedId && assignments.some(a => a.id === requestedId)) document.getElementById(`campaign-assignment-${requestedId}`)?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [assignments, requestedId]);

  const load = useCallback(async () => {
    const [campaigns, team] = await Promise.allSettled([
      apiClient.get<CampaignParticipant[]>("/api/v1/campaign-assignments"),
      apiClient.get<CollaborationInvitation[]>("/api/v1/assessments/collaboration-invitations"),
    ]);
    if (campaigns.status === "fulfilled") setAssignments(campaigns.value.data); else setError(requestErrorKey(campaigns.reason, "campaignAssignmentsFailed"));
    if (team.status === "fulfilled") setInvitations(team.value.data); else setError(requestErrorKey(team.reason, "collaborationLoadFailed"));
  }, []);
  useEffect(() => {
    let mounted = true;
    void load().finally(() => { if (mounted) onReady?.(); });
    const refresh = () => void load();
    window.addEventListener("focus", refresh);
    return () => { mounted = false; window.removeEventListener("focus", refresh); };
  }, [load, onReady]);

  const decideCampaign = async (assignment: CampaignParticipant, accept: boolean) => {
    setBusy(`campaign-${assignment.id}`); setError(null);
    try {
      const result = await apiClient.post<CampaignParticipant>(`/api/v1/campaign-assignments/${assignment.id}/${accept ? "accept" : "decline"}`, { invitationRound: assignment.invitationRound });
      await load(); onChanged();
      if (accept && result.data.assessmentId) router.push(`/assessment?draftId=${result.data.assessmentId}&campaignId=${assignment.campaignId}&assignmentId=${assignment.id}`);
    } catch (e) { setError(requestErrorKey(e, "campaignDecisionFailed")); } finally { setBusy(null); }
  };
  const decideTeam = async (invitation: CollaborationInvitation, accept: boolean) => {
    setBusy(`team-${invitation.id}`); setError(null);
    try {
      await apiClient.post(`/api/v1/assessments/collaboration-invitations/${invitation.id}/${accept ? "accept" : "decline"}`);
      setInvitations(current => current.filter(item => item.id !== invitation.id)); onChanged();
    } catch (e) { setError(requestErrorKey(e, "collaborationDecisionFailed")); } finally { setBusy(null); }
  };

  const date = (value?: string | null) => value && Number.isFinite(Date.parse(value))
    ? format.dateTime(new Date(value), { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, day: "numeric", month: "short" })
    : t("models.unavailable");
  const pending = (a: CampaignParticipant) => a.invitationStatus === "PENDING" && !a.recipientRejected;
  const campaigns = assignments.filter(a => pending(a) || a.id === requestedId);
  const team = invitations.filter(invite => invite.status === "PENDING");
  const count = campaigns.length + team.length;
  if (!count && !error) return null;

  return (
    <section data-help-tour={count > 0 ? "dashboard-invitations" : undefined} aria-labelledby="home-invitations-title" className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 id="home-invitations-title" className="flex items-center gap-2 border-b border-slate-200 pb-3 font-semibold text-slate-950">
        {t("dashboard.home.invitations")}
        {count > 0 && <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-100 px-1.5 text-xs font-bold text-indigo-800">{count}</span>}
      </h2>
      <ul className="divide-y divide-slate-100">
        {campaigns.map(a => (
          <li key={`campaign-${a.id}`} id={`campaign-assignment-${a.id}`} className={`flex gap-3 py-3.5 last:pb-0 ${requestedId === a.id ? "-mx-2 rounded-lg bg-indigo-50 px-2 ring-1 ring-indigo-200" : ""}`}>
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600" aria-hidden="true"><Send className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold text-slate-950">{a.campaignName}</p>
              <p className="mt-0.5 text-slate-600">
                {a.mode === "SHARED_ORGANIZATION"
                  ? t("dashboard.home.campaignForOrganization", { organization: a.displayName || a.organizationName || a.email || "", date: date(a.endsAt) })
                  : t("dashboard.home.campaignForYou", { date: date(a.endsAt) })}
                {!pending(a) && <> · {a.recipientRejected ? t("dashboard.recipientRejected") : invitationStatusLabel(a.invitationStatus, t)}</>}
              </p>
              {a.retainedWork && pending(a) && <p className="mt-2 text-sm text-amber-900">{t("campaigns.restorationHelp")}</p>}
              {pending(a) && (
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
                  <button type="button" disabled={busy !== null} className={`${actionClass} text-indigo-700 hover:text-indigo-900`} onClick={() => void decideCampaign(a, true)}>
                    {busy === `campaign-${a.id}` ? t("dashboard.working") : a.mode === "SHARED_ORGANIZATION" ? t("dashboard.acceptOrganization") : t("dashboard.startAssessment")}
                  </button>
                  <button type="button" disabled={busy !== null} className={`${actionClass} text-slate-600 hover:text-slate-900`} onClick={() => void decideCampaign(a, false)}>{t("common.actions.decline")}</button>
                </div>
              )}
            </div>
          </li>
        ))}
        {team.map(invite => (
          <li key={`team-${invite.id}`} className="flex gap-3 py-3.5 last:pb-0">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600" aria-hidden="true"><Users className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold text-slate-950">{invite.assessmentName || t("dashboard.assessmentId", { id: invite.assessmentId })}</p>
              <p className="mt-0.5 text-slate-600">
                {invite.organizationName
                  ? t("dashboard.home.teamInvitation", { organization: invite.organizationName, date: date(invite.expiresAt) })
                  : t("dashboard.home.teamInvitationNoOrg", { date: date(invite.expiresAt) })}
              </p>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
                <button type="button" disabled={busy !== null} className={`${actionClass} text-indigo-700 hover:text-indigo-900`} onClick={() => void decideTeam(invite, true)}>
                  {busy === `team-${invite.id}` ? t("dashboard.working") : t("common.actions.accept")}
                </button>
                <button type="button" disabled={busy !== null} className={`${actionClass} text-slate-600 hover:text-slate-900`} onClick={() => void decideTeam(invite, false)}>{t("common.actions.decline")}</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{t(`errors.${error}`)}</p>}
    </section>
  );
}
