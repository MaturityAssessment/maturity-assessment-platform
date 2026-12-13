"use client";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import type { OrganizationInvitation, OrganizationMember } from "@/api/organizations";
import type { CollaborationInvitation } from "@/app/assessment/sharedAssessments";
import { Avatar } from "./OrganizationShell";
import DecisionAlert from "./DecisionAlert";
import CampaignInvitations, { CampaignInvitationRow } from "../campaigns/CampaignInvitations";
import type { OrganizationCampaign } from "../campaigns/campaignParticipation";
import { displayName, formatShortDate, initials } from "../organizationView";

const quiet = "inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50";
const secondary = "inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50";
const primary = "inline-flex min-h-10 items-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50";

/** Everything waiting for an administrator's decision, each with the action on its row. */
export default function NeedsDecision({ requests, collaborations, campaigns, selectedCampaign, expiring, busy, onAccess, onCollaboration, onCampaignPreview, onResend, onRevoke }: {
  requests: OrganizationMember[]; collaborations: CollaborationInvitation[]; campaigns: OrganizationCampaign[]; selectedCampaign: OrganizationCampaign | null; expiring: OrganizationInvitation[]; busy: boolean;
  onAccess: (member: OrganizationMember, grant: boolean) => void;
  onCollaboration: (invitation: CollaborationInvitation, accept: boolean) => void;
  onCampaignPreview: (campaign: OrganizationCampaign) => void;
  onResend: (invitation: OrganizationInvitation) => void;
  onRevoke: (invitation: OrganizationInvitation) => void;
}) {
  const t = useTranslations("organization");
  const common = useTranslations("common");
  const format = useFormatter();
  const total = requests.length + collaborations.length + campaigns.length + expiring.length;
  if (total === 0) return (
    <section aria-labelledby="needs-decision" className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <h2 id="needs-decision" className="px-5 py-4 text-[17px] font-bold text-slate-900">{t("needsDecision")}</h2>
      <p className="border-t border-slate-100 px-5 py-4 text-sm text-slate-600">{t("decisionsEmpty")}</p>
    </section>
  );
  if (total === campaigns.length) return <CampaignInvitations campaigns={campaigns} selected={selectedCampaign}
    onOpen={onCampaignPreview} tourTarget="organization-decisions" />;
  return (
    <DecisionAlert id="needs-decision" tourTarget="organization-decisions" storageKey="organization.decisions.expanded"
      title={t("attentionNeeded", { count: total })}
      description={requests.length > 0 && <Link href="/organization/people?filter=waiting" className="font-semibold hover:underline">{t("openPeople")}</Link>}
      showLabel={t("showDecisions")}>
        {requests.map(member => (
          <li key={`r-${member.id}`} className="flex flex-wrap items-center gap-4 px-5 py-4">
            <Avatar text={initials(member)} tone="amber" />
            <div className="min-w-0 flex-[1_1_240px] break-words">
              <p className="font-semibold text-slate-900">{t("memberAskedToJoin", { name: displayName(member) })}</p>
              <p className="text-sm text-slate-600">{member.email}{member.informativeRole ? ` · ${member.informativeRole}` : ""}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" className={quiet} disabled={busy} onClick={() => onAccess(member, false)}>{common("actions.decline")}</button>
              <button type="button" className={primary} disabled={busy} onClick={() => onAccess(member, true)}>{t("giveAccess")}</button>
            </div>
          </li>
        ))}
        {collaborations.map(invitation => (
          <li key={`c-${invitation.id}`} className="flex flex-wrap items-center gap-4 px-5 py-4">
            <div className="min-w-0 flex-[1_1_240px] break-words">
              <p className="font-semibold text-slate-900">{t("collaborationInvitation", { name: invitation.assessmentName || t("assessmentFallback", { id: String(invitation.assessmentId) }) })}</p>
              <p className="text-sm text-slate-600">{t("collaborationInvitationHelp")}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" className={quiet} disabled={busy} onClick={() => onCollaboration(invitation, false)}>{common("actions.decline")}</button>
              <button type="button" className={secondary} disabled={busy} onClick={() => onCollaboration(invitation, true)}>{common("actions.accept")}</button>
            </div>
          </li>
        ))}
        {campaigns.map(campaign => <CampaignInvitationRow key={`campaign-${campaign.assignmentId}`} campaign={campaign}
          selected={selectedCampaign?.assignmentId === campaign.assignmentId} onOpen={onCampaignPreview} />)}
        {expiring.map(invitation => (
          <li key={`e-${invitation.id}`} className="flex flex-wrap items-center gap-4 px-5 py-4">
            <Avatar text={initials(invitation)} tone="slate" />
            <div className="min-w-0 flex-[1_1_240px] break-words">
              <p className="font-semibold text-slate-900">{t("invitationExpires", { email: invitation.email, date: formatShortDate(invitation.expiresAt, format) })}</p>
              <p className="text-sm text-slate-600">{t("invitationPendingHelp")}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" className={quiet} disabled={busy} onClick={() => onRevoke(invitation)}>{t("revoke")}</button>
              <button type="button" className={secondary} disabled={busy} onClick={() => onResend(invitation)}>{t("sendAgain")}</button>
            </div>
          </li>
        ))}
    </DecisionAlert>
  );
}
