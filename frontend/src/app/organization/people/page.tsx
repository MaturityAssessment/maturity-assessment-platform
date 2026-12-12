"use client";
import { Suspense, useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, Upload, UserPlus } from "lucide-react";
import apiClient from "@/api/axios";
import { type OrganizationInvitation, type OrganizationMember } from "@/api/organizations";
import { useAuth } from "@/context/AuthContext";
import OrganizationShell, { Avatar, Notice, StatusPill, headerButton, primaryButton } from "../components/OrganizationShell";
import MemberPanel, { type MemberChange } from "../components/MemberPanel";
import InviteDialog from "../components/InviteDialog";
import useOrganizationPeople from "../useOrganizationPeople";
import { buildPeopleRows, displayName, initials, isOpenInvitation, matchesFilter, matchesSearch, peopleCounts, type PeopleFilter, type OrganizationMessage } from "../organizationView";
import MemberImports from "@/components/member-imports/MemberImports";
import WorkspacePageTour from "@/components/guided-tour/WorkspacePageTour";

const FILTERS = ["all", "waiting", "invited", "administrators", "no-access"] as const;
const small = "inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-semibold disabled:opacity-50";

function PeopleContent() {
  const t = useTranslations("organization");
  const common = useTranslations("common");
  const importText = useTranslations("memberImports");
  const errorText = useTranslations("errors");
  const format = useFormatter();
  const { user, refreshUserData } = useAuth();
  const people = useOrganizationPeople();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const requested = params.get("filter") as PeopleFilter | null;
  const filter: PeopleFilter = FILTERS.some(id => id === requested) ? requested! : "all";
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [inviting, setInviting] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const [message, setMessage] = useState<OrganizationMessage | null>(null);

  const rows = useMemo(() => buildPeopleRows(people.members, people.invitations), [people.members, people.invitations]);
  const counts = useMemo(() => peopleCounts(rows), [rows]);
  const visible = rows.filter(row => matchesFilter(row, filter) && matchesSearch(row, query));
  const selected = people.members.find(member => member.id === selectedId) ?? null;

  const setFilter = (next: PeopleFilter) => router.replace(next === "all" ? pathname : `${pathname}?filter=${next}`, { scroll: false });
  const run = async (action: () => Promise<unknown>, success: OrganizationMessage, fallback: RequestErrorKey = "organizationMemberSave") => {
    setBusy(true); setError(null); setMessage(null); setNewLink("");
    try { await action(); setMessage(success); await people.reload(); }
    catch (actionError) { setError(requestErrorKey(actionError, fallback)); }
    finally { setBusy(false); }
  };
  const change = (member: OrganizationMember, update: MemberChange, success: OrganizationMessage) => run(async () => {
    await apiClient.patch(`/api/v1/organizations/me/members/${member.id}`, update);
    if (member.id === user?.id) await refreshUserData();
  }, success);
  const save = (member: OrganizationMember, update: MemberChange) => {
    const name = displayName(member);
    const success: OrganizationMessage = { key: update.access === "REVOKED" ? "accessRemoved" : update.access === "ACTIVE" ? "accessGranted" : "memberUpdated", values: { name } };
    void change(member, update, success);
  };
  const [newLink, setNewLink] = useState("");
  const resend = (invitation: OrganizationInvitation) => run(async () => {
    const response = await apiClient.post<OrganizationInvitation>("/api/v1/organizations/me/invitations", { email: invitation.email });
    setNewLink(response.data.registrationUrl || "");
  }, { key: "invitationResent", values: { email: invitation.email } }, "organizationInviteFailed");
  const revoke = (invitation: OrganizationInvitation) => run(() => apiClient.post(`/api/v1/organizations/me/invitations/${invitation.id}/revoke`), { key: "invitationRevoked" }, "organizationInvitationRevoke");

  return (
    <OrganizationShell tab="people" subtitle={t("peopleSubtitle")} waitingCount={counts.waiting}
      actions={<>
        <button data-help-tour="organization-invite" type="button" className={primaryButton} onClick={() => setInviting(true)}><UserPlus className="h-4 w-4" aria-hidden="true" />{t("invitePeople")}</button>
        {people.administrator && <button type="button" className={headerButton} aria-expanded={isImportOpen} aria-controls="organization-member-imports" onClick={() => setIsImportOpen(open => !open)}>
          <Upload className="h-4 w-4" aria-hidden="true" />{importText("title")}
        </button>}
      </>}>
      <WorkspacePageTour page="organizationPeople" ready={people.administrator && !people.loading && !people.error}
        blocked={inviting || selected !== null || busy} />
      {error && <Notice tone="error">{errorText(error)}</Notice>}
      {message && <Notice tone="success">{t(message.key, message.values)}{newLink && <input aria-label={t("newInvitationLink")} readOnly value={newLink} onFocus={event => event.target.select()} className="mt-2 block min-h-9 w-full rounded-lg border border-emerald-200 bg-white px-3 text-sm text-slate-800" />}</Notice>}
      {people.error && <Notice tone="error">{errorText(people.error)}</Notice>}

      {people.administrator && <MemberImports id="organization-member-imports" open={isImportOpen} onApplied={() => void people.reload()} />}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1">
          <div data-help-tour="organization-people-filters" className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label={t("filterPeople")} className="flex flex-wrap gap-2">
              {FILTERS.map(id => (
                <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
                  className={`min-h-9 rounded-full border px-3 text-sm transition ${filter === id ? "border-indigo-200 bg-indigo-50 font-semibold text-indigo-800" : "border-slate-200 bg-white font-medium text-slate-700 hover:border-slate-300"}`}>
                  {t(id)} <span className="text-slate-500">{format.number(counts[id])}</span>
                </button>
              ))}
            </div>
            <label className="relative block w-full sm:w-64">
              <span className="sr-only">{t("searchPeople")}</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input value={query} onChange={event => setQuery(event.target.value)} placeholder={t("searchPlaceholder")}
                className="min-h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
            </label>
          </div>

          <div data-help-tour="organization-access" className="relative overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr><th className="px-4 py-3">{t("person")}</th><th className="px-4 py-3">{t("jobTitle")}</th><th className="px-4 py-3">{t("access")}</th><th className="px-4 py-3">{t("permission")}</th><th className="px-4 py-3"><span className="sr-only">{common("actionsLabel")}</span></th></tr>
              </thead>
              <tbody>
                {people.loading && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500" aria-busy="true">{t("peopleLoading")}</td></tr>}
                {!people.loading && visible.length === 0 && (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-600">{t(query ? "peopleSearchEmpty" : filter === "waiting" ? "peopleWaitingEmpty" : "peopleEmpty")}</td></tr>
                )}
                {visible.map(row => {
                  if (row.kind === "invitation") {
                    const { invitation } = row;
                    const open = isOpenInvitation(invitation);
                    return (
                      <tr key={row.key} className="border-t border-slate-100">
                        <td className="px-4 py-3"><div className="flex items-center gap-3"><Avatar text={initials(invitation)} dashed /><div className="min-w-0"><p className="truncate font-semibold text-slate-900">{invitation.email}</p><p className="text-slate-500">{t("invitation")}</p></div></div></td>
                        <td className="px-4 py-3 text-slate-400">—</td>
                        <td className="px-4 py-3"><StatusPill {...row.status} /></td>
                        <td className="px-4 py-3 text-slate-400">—</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          {open && <button type="button" disabled={busy} onClick={() => void revoke(invitation)} className={`${small} text-slate-600 hover:bg-slate-100`}>{t("revoke")}</button>}
                          <button type="button" disabled={busy} onClick={() => void resend(invitation)} className={`${small} text-indigo-700 hover:bg-indigo-50`}>{t(open ? "sendAgain" : "inviteAgain")}</button>
                        </td>
                      </tr>
                    );
                  }
                  const { member } = row;
                  const self = member.id === user?.id;
                  const isSelected = member.id === selectedId;
                  const inactive = member.access === "DENIED" || member.access === "REVOKED";
                  return (
                    <tr key={row.key} className={`border-t border-slate-100 ${isSelected ? "bg-indigo-50/60 shadow-[inset_3px_0_0_#4f46e5]" : member.access === "REQUESTED" ? "bg-amber-50/60" : ""} ${inactive ? "text-slate-500" : ""}`}>
                      <td className="px-4 py-3"><div className="flex items-center gap-3"><Avatar text={initials(member)} tone={member.access === "REQUESTED" ? "amber" : inactive ? "slate" : "indigo"} /><div className="min-w-0"><p className={`truncate font-semibold ${inactive ? "" : "text-slate-900"}`}>{displayName(member)}{self && <span className="font-normal text-slate-500">{t("youSuffix")}</span>}</p><p className="truncate text-slate-500">{member.email}</p></div></div></td>
                      <td className="px-4 py-3">{member.informativeRole || <span className="text-slate-400">{t("notSet")}</span>}</td>
                      <td className="px-4 py-3"><StatusPill {...row.status} />{member.importBatchId && member.access === "REQUESTED" && <p className="mt-1 text-xs text-amber-800">{t(member.administratorRequested ? "importAdminRequested" : "importAccessRequested")}</p>}</td>
                      <td className="px-4 py-3">{member.access === "REQUESTED" ? <span className="text-slate-400">—</span> : member.administrator ? <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-800">{t("administrator")}</span> : <span className="text-slate-600">{common("roles.member")}</span>}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {member.access === "REQUESTED" ? <>
                          <button type="button" disabled={busy} onClick={() => save(member, { access: "DENIED" })} className={`${small} text-slate-600 hover:bg-slate-100`}>{common("actions.decline")}</button>
                          <button type="button" disabled={busy} onClick={() => save(member, { access: "ACTIVE" })} className={`${small} bg-indigo-600 text-white hover:bg-indigo-700`}>{t("giveAccess")}</button>
                          {member.administratorRequested && <button type="button" disabled={busy} onClick={() => save(member, { access: "ACTIVE", administrator: true })} className={`${small} bg-indigo-600 text-white`}>{t("approveRequestedAdmin")}</button>}
                        </> : (
                          <button data-help-tour="organization-person-edit" type="button" onClick={() => setSelectedId(isSelected ? null : member.id)} aria-expanded={isSelected} aria-label={t("editPerson", { name: displayName(member) })} className={`${small} text-indigo-700 hover:bg-indigo-50`}>{common("actions.edit")}</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 px-0.5 text-sm text-slate-600">{t("peopleAccessHelp")}</p>
          {counts.invited > 0 && <p className="mt-1 px-0.5 text-xs text-slate-500">{t("invitationLinkHelp")}</p>}
        </div>

        {selected && (
          <div className="w-full lg:w-[360px] lg:shrink-0">
            <MemberPanel key={`${selected.id}-${selected.access}-${selected.administrator}-${selected.informativeRole}`} member={selected} self={selected.id === user?.id} busy={busy}
              onSave={update => save(selected, update)} onClose={() => setSelectedId(null)} />
          </div>
        )}
      </div>
      <InviteDialog open={inviting} onClose={() => setInviting(false)} onInvited={() => void people.reload()} />
    </OrganizationShell>
  );
}

export default function OrganizationPeoplePage() {
  return <Suspense fallback={null}><PeopleContent /></Suspense>;
}
