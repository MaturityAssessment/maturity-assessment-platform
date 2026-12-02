"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import apiClient from "@/api/axios";
import { type OrganizationInvitation } from "@/api/organizations";
import { Modal } from "@/components/ui/modal";

/** Invites someone by email and shows the registration link, since email delivery may not be configured. */
export default function InviteDialog({ open, onClose, onInvited }: { open: boolean; onClose: () => void; onInvited: () => void }) {
  const t = useTranslations("organization");
  const common = useTranslations("common");
  const errorText = useTranslations("errors");
  const [email, setEmail] = useState("");
  const [link, setLink] = useState("");
  const [invitee, setInvitee] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const close = () => { if (busy) return; setEmail(""); setLink(""); setInvitee(""); setCopied(false); setError(null); onClose(); };

  return (
    <Modal isOpen={open} onClose={close} title={t("invitePeople")} maxWidth="lg" closeButtonDisabled={busy}>
      {link || invitee ? (
        <div className="space-y-4">
          <p className="text-sm text-slate-700">{t.rich("invitationCreated", { email: invitee, strong: chunks => <strong className="break-all">{chunks}</strong> })}</p>
          {error && <p role="alert" className="text-sm text-red-700">{errorText(error)}</p>}
          {link && <div className="flex gap-2">
            <input aria-label={t("invitationLink")} readOnly value={link} onFocus={event => event.target.select()} className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm" />
            <button type="button" onClick={async () => {
              setError(null);
              try { await navigator.clipboard.writeText(link); setCopied(true); }
              catch { setError("organizationInvitationCopy"); }
            }} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50">{t(copied ? "linkCopied" : "copyLink")}</button>
          </div>}
          <p className="text-xs text-slate-500">{t("invitationApprovalHelp")}</p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setLink(""); setInvitee(""); setCopied(false); setError(null); }} className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">{t("inviteSomeoneElse")}</button>
            <button type="button" onClick={close} className="inline-flex min-h-10 items-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700">{common("actions.done")}</button>
          </div>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={async event => {
          event.preventDefault(); setBusy(true); setError(null);
          try {
            const response = await apiClient.post<OrganizationInvitation>("/api/v1/organizations/me/invitations", { email: email.trim() });
            setInvitee(response.data.email); setLink(response.data.registrationUrl || ""); setEmail(""); onInvited();
          } catch (inviteError) { setError(requestErrorKey(inviteError, "organizationInviteFailed")); }
          finally { setBusy(false); }
        }}>
          <label className="block text-sm font-semibold text-slate-800">{t("emailAddress")}
            <input type="email" required maxLength={255} value={email} onChange={event => setEmail(event.target.value)} placeholder={t("emailPlaceholder")} autoFocus
              className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
          </label>
          <p className="text-sm text-slate-600">{t("invitationReissueHelp")}</p>
          {error && <p role="alert" className="text-sm text-red-700">{errorText(error)}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={close} disabled={busy} className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">{common("actions.cancel")}</button>
            <button type="submit" disabled={busy} className="inline-flex min-h-10 items-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">{t(busy ? "inviting" : "sendInvitation")}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
