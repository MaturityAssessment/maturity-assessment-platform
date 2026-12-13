"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import apiClient from "@/api/axios";
import type { CampaignParticipant } from "@/api/types";
import { type OrganizationInvitation, type OrganizationMember } from "@/api/organizations";
import type { CollaborationInvitation } from "@/app/assessment/sharedAssessments";
import { useAuth } from "@/context/AuthContext";
import OrganizationShell, { Notice, primaryButton } from "./components/OrganizationShell";
import NeedsDecision from "./components/NeedsDecision";
import { LatestResults, TeamAssessments } from "./components/AssessmentSections";
import { PeopleSummary, ProfileCard } from "./components/SideCards";
import StartTeamAssessmentDialog from "./components/StartTeamAssessmentDialog";
import useOrganizationPeople from "./useOrganizationPeople";
import useOrganizationAssessments from "./useOrganizationAssessments";
import { expiringInvitations, isOpenInvitation, type OrganizationMessage } from "./organizationView";
import WorkspacePageTour from "@/components/guided-tour/WorkspacePageTour";
import CampaignPanel, { type CampaignSelection } from "./campaigns/CampaignPanel";

export default function OrganizationOverviewPage() {
  const t = useTranslations("organization");
  const errorText = useTranslations("errors");
  const { user, refreshUserData } = useAuth();
  const router = useRouter();
  const people = useOrganizationPeople();
  const work = useOrganizationAssessments(user?.organizationId);
  const [collaborations, setCollaborations] = useState<CollaborationInvitation[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignParticipant[]>([]);
  const [campaignSelection, setCampaignSelection] = useState<CampaignSelection | null>(null);
  const [starting, setStarting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const [message, setMessage] = useState<OrganizationMessage | null>(null);
  const [newLink, setNewLink] = useState("");
  const { administrator } = people;
  const openCampaignPreview = (id: number, assignmentId?: number | null) => setCampaignSelection({ id, assignmentId: assignmentId ?? null });

  const loadCampaignInvitations = useCallback(async () => {
    const response = await apiClient.get<CampaignParticipant[]>("/api/v1/campaign-assignments");
    setCampaigns(response.data.filter(invitation => invitation.organizationId === user?.organizationId
      && invitation.invitationStatus === "PENDING" && invitation.included !== false && !invitation.recipientRejected));
  }, [user?.organizationId]);

  useEffect(() => {
    if (!administrator) return;
    apiClient.get<CollaborationInvitation[]>("/api/v1/assessments/collaboration-invitations")
      .then(response => setCollaborations(response.data.filter(invitation => invitation.organizationId != null && isOpenInvitation(invitation))))
      .catch(loadError => setError(requestErrorKey(loadError, "organizationDecisionsLoad")));
    void loadCampaignInvitations()
      .catch(loadError => setError(requestErrorKey(loadError, "campaignAssignmentsFailed")));
  }, [administrator, loadCampaignInvitations]);

  const requests = useMemo(() => people.members.filter(member => member.access === "REQUESTED"), [people.members]);
  const expiring = useMemo(() => expiringInvitations(people.invitations), [people.invitations]);
  const invited = useMemo(() => people.invitations.filter(invitation => isOpenInvitation(invitation)).length, [people.invitations]);

  const run = async (action: () => Promise<unknown>, success: OrganizationMessage, fallback: RequestErrorKey = "organizationActionFailed") => {
    setBusy(true); setError(null); setMessage(null); setNewLink("");
    try { await action(); setMessage(success); await people.reload(); }
    catch (actionError) { setError(requestErrorKey(actionError, fallback)); }
    finally { setBusy(false); }
  };
  const decideAccess = (member: OrganizationMember, grant: boolean) => run(
    () => apiClient.patch(`/api/v1/organizations/me/members/${member.id}`, { access: grant ? "ACTIVE" : "DENIED" }),
    { key: grant ? "accessGranted" : "accessDeclined", values: { name: member.name || member.email } }, "organizationMemberSave");
  const decideCollaboration = (invitation: CollaborationInvitation, accept: boolean) => run(async () => {
    await apiClient.post(`/api/v1/assessments/collaboration-invitations/${invitation.id}/${accept ? "accept" : "decline"}`);
    setCollaborations(current => current.filter(item => item.id !== invitation.id));
    if (accept) await work.reload();
  }, { key: accept ? "collaborationAccepted" : "collaborationDeclined" }, "organizationCollaborationDecision");
  const decideCampaign = (invitation: CampaignParticipant, accept: boolean) => run(async () => {
    const response = await apiClient.post<CampaignParticipant>(`/api/v1/campaign-assignments/${invitation.id}/${accept ? "accept" : "decline"}`, { invitationRound: invitation.invitationRound });
    setCampaigns(current => current.filter(item => item.id !== invitation.id));
    if (accept) {
      await work.reload();
      if (response.data.assessmentId) router.push(`/assessment?draftId=${response.data.assessmentId}&campaignId=${invitation.campaignId}&assignmentId=${invitation.id}`);
    }
  }, { key: accept ? "campaignAccepted" : "campaignDeclined" }, "campaignDecisionFailed");
  const resend = (invitation: OrganizationInvitation) => run(async () => {
    const response = await apiClient.post<OrganizationInvitation>("/api/v1/organizations/me/invitations", { email: invitation.email });
    setNewLink(response.data.registrationUrl || "");
  }, { key: "invitationResent", values: { email: invitation.email } }, "organizationInviteFailed");
  const revoke = (invitation: OrganizationInvitation) => run(
    () => apiClient.post(`/api/v1/organizations/me/invitations/${invitation.id}/revoke`), { key: "invitationRevoked" }, "organizationInvitationRevoke");
  const saveRole = (role: string) => run(async () => {
    await apiClient.put("/api/v1/organizations/me/role", { informativeRole: role });
    await refreshUserData();
  }, { key: "roleUpdated" }, "organizationRoleSave");

  return (
    <OrganizationShell
      tab="overview"
      subtitle={t(administrator ? "overviewAdminSubtitle" : "overviewMemberSubtitle")}
      waitingCount={requests.length}
      actions={administrator && (
        <button type="button" className={primaryButton} onClick={() => setStarting(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />{t("startTeam")}
        </button>
      )}
    >
      <WorkspacePageTour page="organization" administrator={administrator} empty={work.inProgress.length === 0}
        ready={!people.loading && !work.loading && !people.error && !work.error} blocked={starting || busy || campaignSelection !== null} />
      {error && <Notice tone="error">{errorText(error)}</Notice>}
      {message && <Notice tone="success">{t(message.key, message.values)}{newLink && <input aria-label={t("newInvitationLink")} readOnly value={newLink} onFocus={event => event.target.select()} className="mt-2 block min-h-9 w-full rounded-lg border border-emerald-200 bg-white px-3 text-sm text-slate-800" />}</Notice>}
      {people.error && <Notice tone="error">{errorText(people.error)}</Notice>}
      <div className="space-y-6">
        {administrator && !people.loading && (
          <NeedsDecision requests={requests} collaborations={collaborations} campaigns={campaigns} expiring={expiring} busy={busy}
            onAccess={decideAccess} onCollaboration={decideCollaboration} onCampaign={decideCampaign}
            onCampaignPreview={invitation => { if (invitation.campaignId) openCampaignPreview(invitation.campaignId, invitation.id); }}
            onResend={resend} onRevoke={revoke} />
        )}
        <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
          <div className="min-w-0 flex-1 space-y-6">
            {work.loading ? (
              <div className="space-y-6" aria-busy="true" aria-label={t("assessmentsLoading")}>
                <div className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white" />
                <div className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white" />
              </div>
            ) : work.error ? (
              <Notice tone="error">{errorText(work.error)}</Notice>
            ) : (
              <>
                <TeamAssessments assessments={work.inProgress} models={work.models} teams={work.teams} administrator={administrator} onStart={() => setStarting(true)} onCampaignPreview={openCampaignPreview} />
                <LatestResults assessments={work.latestResults} models={work.models} onCampaignPreview={openCampaignPreview} />
              </>
            )}
          </div>
          <div className="flex w-full flex-col gap-6 xl:w-80 xl:shrink-0">
            {administrator && !people.loading && <PeopleSummary members={people.members} waiting={requests.length} invited={invited} />}
            {user && (
              <ProfileCard name={user.name || ""} email={user.email} administrator={administrator}
                role={user.informativeRole || ""} busy={busy} onSave={saveRole} />
            )}
          </div>
        </div>
      </div>
      {administrator && <StartTeamAssessmentDialog open={starting} models={Object.values(work.models)} onClose={() => setStarting(false)} />}
      <CampaignPanel selection={campaignSelection} campaigns={[]} onClose={() => setCampaignSelection(null)}
        onChanged={async () => { await Promise.all([...(administrator ? [loadCampaignInvitations()] : []), work.reload()]); }} />
    </OrganizationShell>
  );
}
