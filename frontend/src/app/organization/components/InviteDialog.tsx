"use client";
import { useState } from "react";
import apiClient from "@/api/axios";
import { organizationError, type OrganizationInvitation } from "@/api/organizations";
import { Modal } from "@/components/ui/modal";

/** Invites someone by email and shows the registration link, since email delivery may not be configured. */
export default function InviteDialog({ open, onClose, onInvited }: { open: boolean; onClose: () => void; onInvited: () => void }) {
  const [email, setEmail] = useState("");
  const [link, setLink] = useState("");
  const [invitee, setInvitee] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const close = () => { if (busy) return; setEmail(""); setLink(""); setInvitee(""); setCopied(false); setError(""); onClose(); };

  return (
    <Modal isOpen={open} onClose={close} title="Invite people" maxWidth="lg" closeButtonDisabled={busy}>
      {link || invitee ? (
        <div className="space-y-4">
          <p className="text-sm text-slate-700">We created an invitation for <strong>{invitee}</strong>. An email is sent when email delivery is set up; you can also share this link yourself.</p>
          {link && <div className="flex gap-2">
            <input aria-label="Invitation link" readOnly value={link} onFocus={event => event.target.select()} className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm" />
            <button type="button" onClick={() => { void navigator.clipboard?.writeText(link).then(() => setCopied(true)); }} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50">{copied ? "Copied" : "Copy link"}</button>
          </div>}
          <p className="text-xs text-slate-500">The person still needs platform approval after registering. Accepting the invitation gives them access to your organization.</p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setLink(""); setInvitee(""); setCopied(false); }} className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">Invite someone else</button>
            <button type="button" onClick={close} className="inline-flex min-h-10 items-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700">Done</button>
          </div>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={async event => {
          event.preventDefault(); setBusy(true); setError("");
          try {
            const response = await apiClient.post<OrganizationInvitation>("/api/v1/organizations/me/invitations", { email: email.trim() });
            setInvitee(response.data.email); setLink(response.data.registrationUrl || ""); setEmail(""); onInvited();
          } catch (inviteError) { setError(organizationError(inviteError)); }
          finally { setBusy(false); }
        }}>
          <label className="block text-sm font-semibold text-slate-800">Email address
            <input type="email" required maxLength={255} value={email} onChange={event => setEmail(event.target.value)} placeholder="name@company.com" autoFocus
              className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
          </label>
          <p className="text-sm text-slate-600">Inviting someone who already has a pending invitation sends a new link and cancels the old one.</p>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={close} disabled={busy} className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
            <button type="submit" disabled={busy} className="inline-flex min-h-10 items-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">{busy ? "Inviting…" : "Send invitation"}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
