"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import apiClient from "@/api/axios";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import type { CampaignParticipant } from "@/api/types";
import type { CollaborationInvitation } from "@/app/assessment/sharedAssessments";
import DecisionAlert from "@/app/organization/components/DecisionAlert";
import CampaignPanel, { type CampaignSelection } from "@/app/organization/campaigns/CampaignPanel";
import { rowAction } from "@/app/organization/campaigns/CampaignList";
import { formatShortDate } from "@/app/organization/organizationView";

const EXPANDED_KEY = "dashboard.invitations.expanded";
const waiting = (assignment: CampaignParticipant) => assignment.invitationStatus === "PENDING" && !assignment.recipientRejected && assignment.campaignId != null;
const quietAction = "inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-lg px-2.5 -mx-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300 disabled:cursor-not-allowed disabled:opacity-50";

type Row =
  | { kind: "campaign"; key: string; name: string; source: string; replyBy?: string; campaign: CampaignParticipant }
  | { kind: "team"; key: string; name: string; source: string; replyBy?: string; invitation: CollaborationInvitation };

/**
 * Campaign requests and team invitations waiting for the person, in the amber strip used on Organization.
 * A campaign request opens the same side panel as on Campaigns; a team invitation is answered in place.
 * A campaign link (?campaignAssignmentId=) opens that request directly.
 */
export default function HomeInvitations({ onChanged, onReady, onCount, onPanel }: {
  onChanged: () => void;
  onReady?: () => void;
  onCount?: (count: number) => void;
  /** Whether the campaign panel is open, so page tours wait for it. */
  onPanel?: (open: boolean) => void;
}) {
  const t = useTranslations("dashboard.home");
  const tAll = useTranslations();
  const participation = useTranslations("participation");
  const format = useFormatter();
  const [assignments, setAssignments] = useState<CampaignParticipant[]>([]);
  const [invitations, setInvitations] = useState<CollaborationInvitation[]>([]);
  const [requestedId, setRequestedId] = useState<number | null>(null);
  const [selection, setSelection] = useState<CampaignSelection | null>(null);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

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

  useEffect(() => { const id = Number(new URLSearchParams(window.location.search).get("campaignAssignmentId")); if (Number.isSafeInteger(id) && id > 0) setRequestedId(id); }, []);
  useEffect(() => {
    const requested = requestedId ? assignments.find(assignment => assignment.id === requestedId) : undefined;
    if (!requested || !waiting(requested)) return;
    setSelection({ id: requested.campaignId!, assignmentId: requested.id });
    setRequestedId(null);
  }, [assignments, requestedId]);

  const decideTeam = async (invitation: CollaborationInvitation, accept: boolean) => {
    setBusy(invitation.id); setError(null);
    try {
      await apiClient.post(`/api/v1/assessments/collaboration-invitations/${invitation.id}/${accept ? "accept" : "decline"}`);
      setInvitations(current => current.filter(item => item.id !== invitation.id)); onChanged();
    } catch (failure) { setError(requestErrorKey(failure, "collaborationDecisionFailed")); } finally { setBusy(null); }
  };

  const rows: Row[] = [
    ...assignments.filter(waiting)
      .map(campaign => ({ kind: "campaign" as const, key: `campaign-${campaign.id}`, name: campaign.campaignName || "", replyBy: campaign.endsAt, campaign,
        source: t("invitationCampaign", { organization: campaign.displayName || campaign.organizationName || "" }) })),
    ...invitations.filter(invitation => invitation.status === "PENDING")
      .map(invitation => ({ kind: "team" as const, key: `team-${invitation.id}`, replyBy: invitation.expiresAt, invitation,
        name: invitation.assessmentName || tAll("dashboard.assessmentId", { id: invitation.assessmentId }),
        source: invitation.organizationName ? t("invitationTeamOrganization", { organization: invitation.organizationName }) : t("invitationTeamPersonal") })),
  ].sort((a, b) => (Date.parse(a.replyBy ?? "") || Infinity) - (Date.parse(b.replyBy ?? "") || Infinity));
  useEffect(() => { onCount?.(rows.length); }, [onCount, rows.length]);
  useEffect(() => { onPanel?.(selection !== null); }, [onPanel, selection]);

  const date = (value?: string) => value ? formatShortDate(value, format) : "";
  const first = rows.find(row => row.replyBy)?.replyBy;

  return <>
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{tAll(`errors.${error}`)}</p>}
    {rows.length > 0 && (
      <DecisionAlert id="home-invitations" storageKey={EXPANDED_KEY} tourTarget="dashboard-invitations"
        title={t("invitationsTitle", { count: rows.length })}
        description={first ? participation(rows.length > 1 ? "firstReplyBy" : "replyBy", { date: date(first) }) : undefined}
        showLabel={participation("showInvitations")}>
        {rows.map(row => (
          <li key={row.key} className={`flex flex-col gap-1 px-3.5 py-3 sm:flex-row sm:items-center sm:gap-6 sm:py-2.5 sm:pl-[3.75rem] sm:pr-5 ${row.kind === "campaign" && selection?.assignmentId === row.campaign.id ? "bg-indigo-50/70" : ""}`}>
            <div className="min-w-0 flex-1">
              <p className="break-words font-semibold leading-snug text-slate-900">{row.name}</p>
              <p className="mt-0.5 break-words text-[13px] text-slate-500">{row.source}</p>
            </div>
            <div className="flex items-center justify-between gap-4 sm:contents">
              <p className="text-sm text-slate-700 sm:w-48">{row.replyBy ? participation("replyBy", { date: date(row.replyBy) }) : ""}</p>
              {row.kind === "campaign" ? (
                <button type="button" onClick={() => setSelection({ id: row.campaign.campaignId!, assignmentId: row.campaign.id })}
                  aria-label={`${participation("review")}: ${row.name}`} className={`${rowAction} sm:ml-auto`}>
                  {participation("review")}<ArrowRight aria-hidden="true" className="h-4 w-4" />
                </button>
              ) : (
                <span className="flex items-center gap-5 sm:ml-auto">
                  <button type="button" disabled={busy !== null} onClick={() => void decideTeam(row.invitation, false)} aria-label={`${tAll("common.actions.decline")}: ${row.name}`} className={quietAction}>
                    {tAll("common.actions.decline")}
                  </button>
                  <button type="button" disabled={busy !== null} onClick={() => void decideTeam(row.invitation, true)} aria-label={`${tAll("common.actions.accept")}: ${row.name}`} className={`${rowAction} disabled:cursor-not-allowed disabled:opacity-50`}>
                    {busy === row.invitation.id ? tAll("dashboard.working") : tAll("common.actions.accept")}
                  </button>
                </span>
              )}
            </div>
          </li>
        ))}
      </DecisionAlert>
    )}
    <CampaignPanel selection={selection} campaigns={[]} onClose={() => setSelection(null)}
      onChanged={async () => { await load(); onChanged(); }} />
  </>;
}
