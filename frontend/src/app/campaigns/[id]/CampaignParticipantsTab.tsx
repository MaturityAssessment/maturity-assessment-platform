"use client";
import type { CampaignDetail } from "@/api/types";
import { isCampaignExpired } from "../campaignForm";

export default function CampaignParticipantsTab({ campaign, issuingParticipantId, copiedParticipantId, onCopyInvitation }: {
  campaign: CampaignDetail; issuingParticipantId: number | null; copiedParticipantId: number | null;
  onCopyInvitation: (id: number) => void;
}) {
  return <section id="campaign-panel-participants" role="tabpanel" aria-labelledby="campaign-tab-participants" className="rounded-2xl border bg-white p-6 shadow-sm">
    <h2 className="text-lg font-bold">Requested assignments · {campaign.participants.length}</h2><p className="mt-1 text-sm text-slate-600">Each target contributes one assessment. Organization acceptance, assessment lifecycle and final results are tracked separately.</p>
    <div className="mt-5 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-3">Target</th><th className="p-3">Invitation</th><th className="p-3">Assessment</th><th className="p-3">Action</th></tr></thead><tbody className="divide-y">{campaign.participants.map(a => <tr key={a.id}><td className="p-3 font-medium">{a.displayName || a.organizationName || a.email}</td><td className="p-3">{a.recipientRejected ? "Account rejected — invitation cannot be accepted" : a.invitationStatus}</td><td className="p-3">{a.assessmentId ? `#${a.assessmentId} · ${a.assessmentStatus}` : "Not started"}</td><td className="p-3"><button disabled={a.recipientRejected || isCampaignExpired(campaign.endsAt) || issuingParticipantId !== null || ["DECLINED", "REVOKED"].includes(a.invitationStatus || "")} className="text-indigo-700 underline disabled:opacity-50" onClick={() => onCopyInvitation(a.id)}>{copiedParticipantId === a.id ? "Copied" : issuingParticipantId === a.id ? "Preparing…" : "Copy invitation link"}</button></td></tr>)}</tbody></table></div>
  </section>;
}
