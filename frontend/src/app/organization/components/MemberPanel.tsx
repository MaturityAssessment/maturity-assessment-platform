"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import type { OrganizationMember } from "@/api/organizations";
import { Avatar, StatusPill } from "./OrganizationShell";
import { displayName, initials, memberStatus } from "../organizationView";

export type MemberChange = { administrator?: boolean; informativeRole?: string; access?: OrganizationMember["access"] };

/** Edits one member: job title and administrator permission; removing access is a separate, confirmed step. */
export default function MemberPanel({ member, self, busy, onSave, onClose }: {
  member: OrganizationMember; self: boolean; busy: boolean; onSave: (change: MemberChange) => void; onClose: () => void;
}) {
  const t = useTranslations("organization");
  const common = useTranslations("common");
  const [role, setRole] = useState(member.informativeRole || "");
  const [administrator, setAdministrator] = useState(member.administrator);
  const [confirming, setConfirming] = useState(false);
  const changed = role.trim() !== (member.informativeRole || "").trim() || administrator !== member.administrator;
  const status = memberStatus(member);
  const hasAccess = member.access === "ACTIVE";

  return (
    <aside aria-labelledby="member-panel" className="rounded-xl border border-slate-200 bg-white p-6 lg:sticky lg:top-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar text={initials(member)} size="lg" />
          <div className="min-w-0">
            <h2 id="member-panel" className="truncate text-lg font-bold text-slate-900">{displayName(member)}{self && <span className="font-normal text-slate-500">{t("youSuffix")}</span>}</h2>
            <p className="truncate text-sm text-slate-600">{member.email}</p>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label={t("closeMember")} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" aria-hidden="true" /></button>
      </div>
      <div className="mt-4"><StatusPill {...status} /></div>

      <form className="mt-6" onSubmit={event => { event.preventDefault(); onSave({ informativeRole: role.trim(), administrator }); }}>
        <label htmlFor="member-role" className="text-sm font-semibold text-slate-800">{t("jobTitle")}</label>
        <input id="member-role" maxLength={255} value={role} onChange={event => setRole(event.target.value)}
          className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
        <p className="mt-1.5 text-xs text-slate-500">{t("roleInformationOnly")}</p>

        <div className="mt-5 flex items-start gap-4 rounded-lg border border-slate-200 p-4">
          <div className="flex-1">
            <p id="admin-label" className="text-sm font-semibold text-slate-900">{t("administrator")}</p>
            <p className="mt-0.5 text-sm text-slate-600">{t("administratorHelp")}</p>
          </div>
          <button type="button" role="switch" aria-checked={administrator} aria-labelledby="admin-label" onClick={() => setAdministrator(value => !value)}
            className={`relative h-6 w-11 shrink-0 rounded-full transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${administrator ? "bg-indigo-600" : "bg-slate-300"}`}>
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${administrator ? "left-[22px]" : "left-0.5"}`} />
          </button>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">{common("actions.cancel")}</button>
          <button type="submit" disabled={busy || !changed} className="inline-flex min-h-10 items-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">{t("saveMember")}</button>
        </div>
      </form>

      <div className="mt-8 border-t border-slate-200 pt-5">
        {hasAccess ? <>
          <p className="text-sm font-semibold text-slate-900">{t("removeAccess")}</p>
          <p className="mt-1 text-sm text-slate-600">{t(self ? "removeOwnAccessHelp" : "removeMemberAccessHelp")}</p>
          {confirming ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => onSave({ access: "REVOKED" })} className="inline-flex min-h-10 items-center rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">{t("confirmRemoveAccess")}</button>
              <button type="button" onClick={() => setConfirming(false)} className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">{t("keepAccess")}</button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className="mt-3 inline-flex min-h-10 items-center rounded-lg border border-red-200 bg-white px-4 text-sm font-semibold text-red-700 hover:bg-red-50">{t("removeAccess")}</button>
          )}
        </> : <>
          <p className="text-sm font-semibold text-slate-900">{t(member.access === "REQUESTED" ? "requestToJoin" : "no-access")}</p>
          <p className="mt-1 text-sm text-slate-600">{t(member.access === "REQUESTED" ? "requestToJoinHelp" : "restoreAccessHelp")}</p>
          <button type="button" disabled={busy} onClick={() => onSave({ access: "ACTIVE" })} className="mt-3 inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50">{t(member.access === "REQUESTED" ? "giveAccess" : "restoreAccess")}</button>
        </>}
      </div>
    </aside>
  );
}
