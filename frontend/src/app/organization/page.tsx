"use client";
import { useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import apiClient from "@/api/axios";
import { organizationError, type OrganizationInvitation, type OrganizationMember } from "@/api/organizations";
import type { CollaborationInvitation } from "@/app/assessment/sharedAssessments";
import { useAuth } from "@/context/AuthContext";
import OrganizationShell, { Notice, primaryButton } from "./components/OrganizationShell";
import NeedsDecision from "./components/NeedsDecision";
import { LatestResults, TeamAssessments } from "./components/AssessmentSections";
import { PeopleSummary, ProfileCard } from "./components/SideCards";
import StartTeamAssessmentDialog from "./components/StartTeamAssessmentDialog";
import useOrganizationPeople from "./useOrganizationPeople";
import useOrganizationAssessments from "./useOrganizationAssessments";
import { expiringInvitations, isOpenInvitation } from "./organizationView";

export default function OrganizationOverviewPage() {
  const { user, refreshUserData } = useAuth();
  const people = useOrganizationPeople();
  const work = useOrganizationAssessments(user?.organizationId);
  const [collaborations, setCollaborations] = useState<CollaborationInvitation[]>([]);
  const [starting, setStarting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [newLink, setNewLink] = useState("");
  const { administrator } = people;

  useEffect(() => {
    if (!administrator) return;
    apiClient.get<CollaborationInvitation[]>("/api/v1/assessments/collaboration-invitations")
      .then(response => setCollaborations(response.data.filter(invitation => invitation.organizationId != null && isOpenInvitation(invitation))))
      .catch(loadError => setError(organizationError(loadError)));
  }, [administrator]);

  const requests = useMemo(() => people.members.filter(member => member.access === "REQUESTED"), [people.members]);
  const expiring = useMemo(() => expiringInvitations(people.invitations), [people.invitations]);
  const invited = useMemo(() => people.invitations.filter(invitation => isOpenInvitation(invitation)).length, [people.invitations]);

  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true); setError(""); setMessage(""); setNewLink("");
    try { await action(); setMessage(success); await people.reload(); }
    catch (actionError) { setError(organizationError(actionError)); }
    finally { setBusy(false); }
  };
  const decideAccess = (member: OrganizationMember, grant: boolean) => run(
    () => apiClient.patch(`/api/v1/organizations/me/members/${member.id}`, { access: grant ? "ACTIVE" : "DENIED" }),
    grant ? `${member.name || member.email} now has access.` : `The request from ${member.name || member.email} was declined.`);
  const decideCollaboration = (invitation: CollaborationInvitation, accept: boolean) => run(async () => {
    await apiClient.post(`/api/v1/assessments/collaboration-invitations/${invitation.id}/${accept ? "accept" : "decline"}`);
    setCollaborations(current => current.filter(item => item.id !== invitation.id));
    if (accept) await work.reload();
  }, accept ? "Invitation accepted. The assessment is now visible to your organization." : "Invitation declined.");
  const resend = (invitation: OrganizationInvitation) => run(async () => {
    const response = await apiClient.post<OrganizationInvitation>("/api/v1/organizations/me/invitations", { email: invitation.email });
    setNewLink(response.data.registrationUrl || "");
  }, `A new invitation was created for ${invitation.email}. The old link no longer works.`);
  const revoke = (invitation: OrganizationInvitation) => run(
    () => apiClient.post(`/api/v1/organizations/me/invitations/${invitation.id}/revoke`), "Invitation revoked.");
  const saveRole = (role: string) => run(async () => {
    await apiClient.put("/api/v1/organizations/me/role", { informativeRole: role });
    await refreshUserData();
  }, "Your job title was updated.");

  return (
    <OrganizationShell
      tab="overview"
      subtitle={administrator ? "See what needs you and how the team's assessments are going." : "Your team's assessments and latest results."}
      waitingCount={requests.length}
      actions={administrator && (
        <button type="button" className={primaryButton} onClick={() => setStarting(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />Start team assessment
        </button>
      )}
    >
      {error && <Notice tone="error">{error}</Notice>}
      {message && <Notice tone="success">{message}{newLink && <input aria-label="New invitation link" readOnly value={newLink} onFocus={event => event.target.select()} className="mt-2 block min-h-9 w-full rounded-lg border border-emerald-200 bg-white px-3 text-sm text-slate-800" />}</Notice>}
      {people.error && <Notice tone="error">{people.error}</Notice>}
      <div className="space-y-6">
        {administrator && !people.loading && (
          <NeedsDecision requests={requests} collaborations={collaborations} expiring={expiring} busy={busy}
            onAccess={decideAccess} onCollaboration={decideCollaboration} onResend={resend} onRevoke={revoke} />
        )}
        <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
          <div className="min-w-0 flex-1 space-y-6">
            {work.loading ? (
              <div className="space-y-6" aria-busy="true" aria-label="Loading assessments">
                <div className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white" />
                <div className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white" />
              </div>
            ) : work.error ? (
              <Notice tone="error">{work.error}</Notice>
            ) : (
              <>
                <TeamAssessments assessments={work.inProgress} models={work.models} teams={work.teams} administrator={administrator} onStart={() => setStarting(true)} />
                <LatestResults assessments={work.latestResults} models={work.models} />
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
    </OrganizationShell>
  );
}
