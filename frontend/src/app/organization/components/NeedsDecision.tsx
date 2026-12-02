"use client";
import { useFormatter } from "next-intl";
import Link from "next/link";
import type { OrganizationInvitation, OrganizationMember } from "@/api/organizations";
import type { CollaborationInvitation } from "@/app/assessment/sharedAssessments";
import { Avatar } from "./OrganizationShell";
import { displayName, formatShortDate, initials } from "../organizationView";

const quiet = "inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50";
const secondary = "inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50";
const primary = "inline-flex min-h-10 items-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50";

/** Everything waiting for an administrator's decision, each with the action on its row. */
export default function NeedsDecision({ requests, collaborations, expiring, busy, onAccess, onCollaboration, onResend, onRevoke }: {
  requests: OrganizationMember[]; collaborations: CollaborationInvitation[]; expiring: OrganizationInvitation[]; busy: boolean;
  onAccess: (member: OrganizationMember, grant: boolean) => void;
  onCollaboration: (invitation: CollaborationInvitation, accept: boolean) => void;
  onResend: (invitation: OrganizationInvitation) => void;
  onRevoke: (invitation: OrganizationInvitation) => void;
}) {
  const format = useFormatter();
  const total = requests.length + collaborations.length + expiring.length;
  return (
    <section aria-labelledby="needs-decision" className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-4 px-5 py-4">
        <h2 id="needs-decision" className="text-[17px] font-bold text-slate-900">
          Needs your decision
          {total > 0 && <span className="ml-2 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-800">{total}</span>}
        </h2>
        {requests.length > 0 && <Link href="/organization/people?filter=waiting" className="text-sm font-semibold text-indigo-700 hover:underline">Open in People</Link>}
      </div>
      {total === 0 && <p className="border-t border-slate-100 px-5 py-4 text-sm text-slate-600">Nothing is waiting for you. Requests to join and invitations from other organizations will appear here.</p>}
      <ul>
        {requests.map(member => (
          <li key={`r-${member.id}`} className="flex flex-wrap items-center gap-4 border-t border-slate-100 px-5 py-4">
            <Avatar text={initials(member)} tone="amber" />
            <div className="min-w-0 flex-[1_1_280px]">
              <p className="font-semibold text-slate-900">{displayName(member)} asked to join</p>
              <p className="text-sm text-slate-600">{member.email}{member.informativeRole ? ` · ${member.informativeRole}` : ""}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" className={quiet} disabled={busy} onClick={() => onAccess(member, false)}>Decline</button>
              <button type="button" className={primary} disabled={busy} onClick={() => onAccess(member, true)}>Give access</button>
            </div>
          </li>
        ))}
        {collaborations.map(invitation => (
          <li key={`c-${invitation.id}`} className="flex flex-wrap items-center gap-4 border-t border-slate-100 px-5 py-4">
            <Avatar text="AS" tone="cyan" />
            <div className="min-w-0 flex-[1_1_280px]">
              <p className="font-semibold text-slate-900">Your organization is invited to help with “{invitation.assessmentName || `Assessment #${invitation.assessmentId}`}”</p>
              <p className="text-sm text-slate-600">Everyone with access here will be able to read that assessment. Its own administrators choose who answers.</p>
            </div>
            <div className="flex gap-2">
              <button type="button" className={quiet} disabled={busy} onClick={() => onCollaboration(invitation, false)}>Decline</button>
              <button type="button" className={secondary} disabled={busy} onClick={() => onCollaboration(invitation, true)}>Accept</button>
            </div>
          </li>
        ))}
        {expiring.map(invitation => (
          <li key={`e-${invitation.id}`} className="flex flex-wrap items-center gap-4 border-t border-slate-100 px-5 py-4">
            <Avatar text={initials(invitation)} tone="slate" />
            <div className="min-w-0 flex-[1_1_280px]">
              <p className="font-semibold text-slate-900">Invitation to {invitation.email} expires {formatShortDate(invitation.expiresAt, format)}</p>
              <p className="text-sm text-slate-600">Not accepted yet. Sending it again creates a new link.</p>
            </div>
            <div className="flex gap-2">
              <button type="button" className={quiet} disabled={busy} onClick={() => onRevoke(invitation)}>Revoke</button>
              <button type="button" className={secondary} disabled={busy} onClick={() => onResend(invitation)}>Send again</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
