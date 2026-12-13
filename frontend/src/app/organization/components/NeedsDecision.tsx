"use client";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import type { OrganizationInvitation, OrganizationMember } from "@/api/organizations";
import type { CollaborationInvitation } from "@/app/assessment/sharedAssessments";
import type { CampaignParticipant } from "@/api/types";
import { Avatar } from "./OrganizationShell";
import DecisionAlert from "./DecisionAlert";
import { displayName, formatShortDate, initials } from "../organizationView";

const quiet = "inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50";
const secondary = "inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50";
const primary = "inline-flex min-h-10 items-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50";

/** Everything waiting for an administrator's decision, each with the action on its row. */
export default function NeedsDecision({ requests, collaborations, campaigns, expiring, busy, onAccess, onCollaboration, onCampaign, onCampaignPreview, onResend, onRevoke }: {
  requests: OrganizationMember[]; collaborations: CollaborationInvitation[]; campaigns: CampaignParticipant[]; expiring: OrganizationInvitation[]; busy: boolean;
  onAccess: (member: OrganizationMember, grant: boolean) => void;
  onCollaboration: (invitation: CollaborationInvitation, accept: boolean) => void;
  onCampaign: (invitation: CampaignParticipant, accept: boolean) => void;
  onCampaignPreview: (invitation: CampaignParticipant) => void;
  onResend: (invitation: OrganizationInvitation) => void;
  onRevoke: (invitation: OrganizationInvitation) => void;
}) {
  const t = useTranslations("organization");
  const common = useTranslations("common");
  const dashboard = useTranslations("dashboard");
  const campaignText = useTranslations("campaigns");
  const participation = useTranslations("participation");
  const format = useFormatter();
  const total = requests.length + collaborations.length + campaigns.length + expiring.length;
  if (total === 0) return (
    <section aria-labelledby="needs-decision" className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <h2 id="needs-decision" className="px-5 py-4 text-[17px] font-bold text-slate-900">{t("needsDecision")}</h2>
      <p className="border-t border-slate-100 px-5 py-4 text-sm text-slate-600">{t("decisionsEmpty")}</p>
    </section>
  );
  return (
    <DecisionAlert id="needs-decision" tourTarget="organization-decisions" storageKey="organization.decisions.expanded"
      title={<>
          {t("needsDecision")}{" "}
          <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">{format.number(total)}</span>
        </>}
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
            <Avatar text="AS" tone="cyan" />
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
        {campaigns.map(invitation => (
          <li key={`campaign-${invitation.id}`} className="flex flex-wrap items-center gap-4 px-5 py-4">
            <Avatar text={initials({ name: invitation.campaignName || "", email: "" })} tone="indigo" />
            <div className="min-w-0 flex-[1_1_240px] break-words">
              {invitation.campaignId ? <button type="button" onClick={() => onCampaignPreview(invitation)} aria-label={`${participation("review")}: ${invitation.campaignName || ""}`}
                className="rounded text-left font-semibold text-slate-900 hover:text-portal-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300">
                {t("campaignInvitation", { name: invitation.campaignName || "" })}
              </button> : <p className="font-semibold text-slate-900">{t("campaignInvitation", { name: invitation.campaignName || "" })}</p>}
              <p className="text-sm text-slate-600">{dashboard("home.campaignForOrganization", { organization: invitation.organizationName || "", date: formatShortDate(invitation.endsAt || "", format) })}</p>
              {invitation.retainedWork && <p className="mt-2 text-sm text-amber-900">{campaignText("restorationHelp")}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={quiet} disabled={busy} onClick={() => onCampaign(invitation, false)}>{common("actions.decline")}</button>
              <button type="button" className={secondary} disabled={busy} onClick={() => onCampaign(invitation, true)}>{dashboard("acceptOrganization")}</button>
            </div>
          </li>
        ))}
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
