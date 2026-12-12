"use client";
import { useMemo, useState } from "react";
import { Check, KeyRound, Pencil, Search, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { UserDTO } from "@/api/types";
import { Badge } from "@/components/ui/badge";
import { InfoTip } from "@/components/ui/info-tip";
import { DashboardPanel } from "@/components/dashboard/DashboardPrimitives";

const select = "h-10 w-full rounded-lg border border-slate-200 bg-white pl-3 pr-8 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-portal-300";
const action = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-portal-300 disabled:opacity-50";
const roles = { ADMIN: "admin", CURATOR: "curator", USER: "user" } as const;
const colors = { ADMIN: "red", CURATOR: "violet", USER: "slate" } as const;
const statuses = { PENDING: "pending", APPROVED: "approved", REJECTED: "rejected" } as const;

/** The directory manages accounts; onboarding owns individual registration decisions. */
export default function UserAccounts({ users, onboarding, currentUserId, initialQuery = "", busy, onEdit, onReset, onDelete, onReview, onView, onApprove, onReject }: {
  users: UserDTO[]; onboarding: boolean; currentUserId?: number; initialQuery?: string; busy: boolean;
  onEdit: (user: UserDTO) => void; onReset: (user: UserDTO) => void; onDelete: (user: UserDTO) => void;
  onReview: (user: UserDTO) => void; onView: (user: UserDTO) => void;
  onApprove: (id: number) => void; onReject: (id: number) => void;
}) {
  const t = useTranslations();
  const [query, setQuery] = useState(initialQuery);
  const [status, setStatus] = useState(onboarding ? "PENDING" : "ALL");
  const [role, setRole] = useState("ALL");
  const [access, setAccess] = useState("ALL");
  const accounts = useMemo(() => onboarding ? users.filter(user => !user.memberImportBatchId) : users, [users, onboarding]);
  const visible = useMemo(() => accounts.filter(user => {
    const search = query.trim().toLocaleLowerCase();
    return (status === "ALL" || user.approvalStatus === status)
      && (onboarding || role === "ALL" || user.role === role)
      && (onboarding || access === "ALL" || user.organizationAccess === access)
      && (!search || [user.name, user.email, user.organizationName, t(`common.roles.${roles[user.role]}`)]
        .some(value => value?.toLocaleLowerCase().includes(search)));
  }), [accounts, query, status, role, access, onboarding, t]);
  const filtered = !!query || status !== (onboarding ? "PENDING" : "ALL") || role !== "ALL" || access !== "ALL";

  return <DashboardPanel title={t(onboarding ? "userManagement.registrationRequests" : "userManagement.users")}
    description={t(onboarding ? "userManagement.requestsHelp" : "userManagement.directoryHelp")}>
    {onboarding && <div role="group" aria-label={t("admin.approvalStatus")} className="mb-5 flex flex-wrap gap-2">
      {(Object.keys(statuses) as UserDTO["approvalStatus"][]).map(value => <button key={value} type="button" aria-pressed={status === value} onClick={() => setStatus(value)}
        className={`min-h-9 rounded-full border px-3 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-portal-300 ${status === value ? "border-portal-action bg-portal-action text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
        {t(`admin.${statuses[value]}`)} <span className="ml-1 tabular-nums">{accounts.filter(user => user.approvalStatus === value).length}</span>
      </button>)}
    </div>}
    <div className={`mb-3 grid gap-3 ${onboarding ? "" : "sm:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_180px_160px_210px]"}`}>
      <label className="relative min-w-0">
        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
        <input type="search" aria-label={t("admin.searchUsers")} placeholder={t("admin.searchUsersPlaceholder")} value={query} onChange={event => setQuery(event.target.value)} className={`${select} pl-9`} />
      </label>
      {!onboarding && <>
        <select aria-label={t("admin.approvalStatus")} value={status} onChange={event => setStatus(event.target.value)} className={select}>
          <option value="ALL">{t("userManagement.allStatuses")}</option>
          {Object.entries(statuses).map(([value, key]) => <option key={value} value={value}>{t(`admin.${key}`)}</option>)}
        </select>
        <select aria-label={t("admin.filterRole")} value={role} onChange={event => setRole(event.target.value)} className={select}>
          <option value="ALL">{t("admin.allRoles")}</option>
          {Object.entries(roles).map(([value, key]) => <option key={value} value={value}>{t(`common.roles.${key}`)}</option>)}
        </select>
        <select aria-label={t("userManagement.organizationAccess")} value={access} onChange={event => setAccess(event.target.value)} className={select}>
          <option value="ALL">{t("userManagement.allAccess")}</option>
          {(["REQUESTED", "ACTIVE", "DENIED", "REVOKED"] as const).map(value => <option key={value} value={value}>{t(`memberImports.access.${value}`)}</option>)}
        </select>
      </>}
    </div>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
      <span aria-live="polite">{t("admin.showingUsers", { visible: visible.length, total: accounts.length })}</span>
      {filtered && <button type="button" onClick={() => { setQuery(""); setStatus(onboarding ? "PENDING" : "ALL"); setRole("ALL"); setAccess("ALL"); }} className="rounded font-semibold text-portal-action focus:outline-none focus:ring-2 focus:ring-portal-300">{t("common.actions.clearFilters")}</button>}
    </div>
    {visible.length === 0 ? <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-8 text-center">
      <h3 className="font-semibold text-slate-900">{t(onboarding && !query ? status === "PENDING" ? "admin.noPending" : status === "REJECTED" ? "admin.noRejected" : "admin.noApproved" : "admin.noMatchingUsers")}</h3>
      <p className="mt-1 text-sm text-slate-500">{t(onboarding && status === "PENDING" && !query ? "admin.pendingEmptyHelp" : "admin.adjustUserFilters")}</p>
    </div> : <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] border-collapse text-left text-sm">
        <thead className="border-b border-slate-200 text-xs uppercase text-slate-500"><tr>
          <th className="pb-3 pr-4">{t("common.user")}</th><th className="px-4 pb-3">{t("admin.organization")}</th>
          {!onboarding && <><th className="px-4 pb-3">{t("admin.role")}</th><th className="px-4 pb-3"><span className="inline-flex items-center gap-1">{t("admin.approvalStatus")}<InfoTip label={t("userManagement.approvalHelpLabel")} content={t("userManagement.approvalHelp")} /></span></th></>}
          <th className="px-4 pb-3"><span className="inline-flex items-center gap-1">{t("userManagement.organizationAccess")}<InfoTip label={t("userManagement.accessHelpLabel")} content={t("userManagement.accessHelp")} /></span></th><th className="pb-3 pl-4 text-right">{t("common.actionsLabel")}</th>
        </tr></thead>
        <tbody className="divide-y divide-slate-100">{visible.map(user => <tr key={user.id}>
          <td className="py-4 pr-4"><p className="font-semibold text-slate-900">{user.name?.trim() || t("admin.nameMissing")}</p><p className="mt-0.5 text-xs text-slate-500">{user.email}</p></td>
          <td className="px-4 py-4 text-slate-600">{user.organizationName || t("admin.notProvided")}</td>
          {!onboarding && <><td className="px-4 py-4"><Badge color={colors[user.role]}>{t(`common.roles.${roles[user.role]}`)}</Badge></td>
            <td className="px-4 py-4"><Badge color={user.approvalStatus === "APPROVED" ? "emerald" : user.approvalStatus === "REJECTED" ? "red" : "amber"}>{t(`admin.${statuses[user.approvalStatus]}`)}</Badge></td></>}
          <td className="px-4 py-4 text-slate-600">{user.organizationAccess ? t(`memberImports.access.${user.organizationAccess}`) : "—"}</td>
          <td className="py-4 pl-4"><div className="flex items-center justify-end gap-1">
            {onboarding ? user.approvalStatus === "PENDING" ? <>
              <button type="button" disabled={busy} onClick={() => onApprove(user.id)} aria-label={t("admin.approveAccess", { email: user.email })} className={`${action} text-emerald-700 hover:bg-emerald-50`}><Check className="h-4 w-4" aria-hidden="true" />{t("admin.approve")}</button>
              <button type="button" disabled={busy} onClick={() => onReject(user.id)} aria-label={t("admin.rejectAccess", { email: user.email })} className={`${action} text-red-700 hover:bg-red-50`}><X className="h-4 w-4" aria-hidden="true" />{t("admin.reject")}</button>
            </> : <button type="button" onClick={() => onView(user)} className={`${action} text-portal-action hover:bg-portal-50`}>{t("userManagement.viewUser")}</button>
              : <>
                {user.approvalStatus === "PENDING" && <button type="button" onClick={() => onReview(user)} className={`${action} text-portal-action hover:bg-portal-50`}>{t("userManagement.reviewRequest")}</button>}
                {user.approvalStatus === "APPROVED" && <>
                  <button type="button" onClick={() => onEdit(user)} aria-label={t("admin.editUser", { email: user.email })} title={t("admin.editRole")} className={`${action} text-slate-500 hover:bg-portal-50`}><Pencil className="h-4 w-4" aria-hidden="true" /></button>
                  <button type="button" onClick={() => onReset(user)} aria-label={t("admin.resetUserPassword", { email: user.email })} title={t("admin.resetPassword")} className={`${action} text-slate-500 hover:bg-amber-50`}><KeyRound className="h-4 w-4" aria-hidden="true" /></button>
                </>}
                {user.id !== currentUserId && <button type="button" onClick={() => onDelete(user)} aria-label={t("admin.deleteUserLabel", { email: user.email })} title={t("admin.deleteUser")} className={`${action} text-slate-500 hover:bg-red-50`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>}
              </>}
          </div></td>
        </tr>)}</tbody>
      </table>
    </div>}
  </DashboardPanel>;
}
