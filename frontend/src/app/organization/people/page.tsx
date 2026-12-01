"use client";
import { Suspense, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, UserPlus } from "lucide-react";
import apiClient from "@/api/axios";
import { organizationError, type OrganizationInvitation, type OrganizationMember } from "@/api/organizations";
import { useAuth } from "@/context/AuthContext";
import OrganizationShell, { Avatar, Notice, StatusPill, primaryButton } from "../components/OrganizationShell";
import MemberPanel, { type MemberChange } from "../components/MemberPanel";
import InviteDialog from "../components/InviteDialog";
import useOrganizationPeople from "../useOrganizationPeople";
import { buildPeopleRows, displayName, initials, isOpenInvitation, matchesFilter, matchesSearch, peopleCounts, type PeopleFilter } from "../organizationView";

const FILTERS: { id: PeopleFilter; label: string }[] = [
  { id: "all", label: "Everyone" }, { id: "waiting", label: "Waiting for you" }, { id: "invited", label: "Invited" },
  { id: "administrators", label: "Administrators" }, { id: "no-access", label: "No access" },
];
const small = "inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-semibold disabled:opacity-50";

function PeopleContent() {
  const { user, refreshUserData } = useAuth();
  const people = useOrganizationPeople();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const requested = params.get("filter") as PeopleFilter | null;
  const filter: PeopleFilter = FILTERS.some(item => item.id === requested) ? requested! : "all";
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [inviting, setInviting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const rows = useMemo(() => buildPeopleRows(people.members, people.invitations), [people.members, people.invitations]);
  const counts = useMemo(() => peopleCounts(rows), [rows]);
  const visible = rows.filter(row => matchesFilter(row, filter) && matchesSearch(row, query));
  const selected = people.members.find(member => member.id === selectedId) ?? null;

  const setFilter = (next: PeopleFilter) => router.replace(next === "all" ? pathname : `${pathname}?filter=${next}`, { scroll: false });
  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true); setError(""); setMessage(""); setNewLink("");
    try { await action(); setMessage(success); await people.reload(); }
    catch (actionError) { setError(organizationError(actionError)); }
    finally { setBusy(false); }
  };
  const change = (member: OrganizationMember, update: MemberChange, success: string) => run(async () => {
    await apiClient.patch(`/api/v1/organizations/me/members/${member.id}`, update);
    if (member.id === user?.id) await refreshUserData();
  }, success);
  const save = (member: OrganizationMember, update: MemberChange) => {
    const name = displayName(member);
    const success = update.access === "REVOKED" ? `${name} no longer has access.` : update.access === "ACTIVE" ? `${name} now has access.` : `${name} was updated.`;
    void change(member, update, success);
  };
  const [newLink, setNewLink] = useState("");
  const resend = (invitation: OrganizationInvitation) => run(async () => {
    const response = await apiClient.post<OrganizationInvitation>("/api/v1/organizations/me/invitations", { email: invitation.email });
    setNewLink(response.data.registrationUrl || "");
  }, `A new invitation was created for ${invitation.email}. The previous link no longer works.`);
  const revoke = (invitation: OrganizationInvitation) => run(() => apiClient.post(`/api/v1/organizations/me/invitations/${invitation.id}/revoke`), "Invitation revoked.");

  return (
    <OrganizationShell tab="people" subtitle="Who can see and work on your organization's assessments." waitingCount={counts.waiting}
      actions={<button type="button" className={primaryButton} onClick={() => setInviting(true)}><UserPlus className="h-4 w-4" aria-hidden="true" />Invite people</button>}>
      {error && <Notice tone="error">{error}</Notice>}
      {message && <Notice tone="success">{message}{newLink && <input aria-label="New invitation link" readOnly value={newLink} onFocus={event => event.target.select()} className="mt-2 block min-h-9 w-full rounded-lg border border-emerald-200 bg-white px-3 text-sm text-slate-800" />}</Notice>}
      {people.error && <Notice tone="error">{people.error}</Notice>}

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Filter people" className="flex flex-wrap gap-2">
              {FILTERS.map(item => (
                <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}
                  className={`min-h-9 rounded-full border px-3 text-sm transition ${filter === item.id ? "border-indigo-200 bg-indigo-50 font-semibold text-indigo-800" : "border-slate-200 bg-white font-medium text-slate-700 hover:border-slate-300"}`}>
                  {item.label} <span className="text-slate-500">{counts[item.id]}</span>
                </button>
              ))}
            </div>
            <label className="relative block w-full sm:w-64">
              <span className="sr-only">Search people</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search name or email"
                className="min-h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
            </label>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr><th className="px-4 py-3">Person</th><th className="px-4 py-3">Job title</th><th className="px-4 py-3">Access</th><th className="px-4 py-3">Permission</th><th className="px-4 py-3"><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody>
                {people.loading && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500" aria-busy="true">Loading people…</td></tr>}
                {!people.loading && visible.length === 0 && (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-600">{query ? "No one matches your search." : filter === "waiting" ? "No one is waiting for your decision." : "No one here yet."}</td></tr>
                )}
                {visible.map(row => {
                  if (row.kind === "invitation") {
                    const { invitation } = row;
                    const open = isOpenInvitation(invitation);
                    return (
                      <tr key={row.key} className="border-t border-slate-100">
                        <td className="px-4 py-3"><div className="flex items-center gap-3"><Avatar text={initials(invitation)} dashed /><div className="min-w-0"><p className="truncate font-semibold text-slate-900">{invitation.email}</p><p className="text-slate-500">Invitation</p></div></div></td>
                        <td className="px-4 py-3 text-slate-400">—</td>
                        <td className="px-4 py-3"><StatusPill {...row.status} /></td>
                        <td className="px-4 py-3 text-slate-400">—</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          {open && <button type="button" disabled={busy} onClick={() => void revoke(invitation)} className={`${small} text-slate-600 hover:bg-slate-100`}>Revoke</button>}
                          <button type="button" disabled={busy} onClick={() => void resend(invitation)} className={`${small} text-indigo-700 hover:bg-indigo-50`}>{open ? "Send again" : "Invite again"}</button>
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
                      <td className="px-4 py-3"><div className="flex items-center gap-3"><Avatar text={initials(member)} tone={member.access === "REQUESTED" ? "amber" : inactive ? "slate" : "indigo"} /><div className="min-w-0"><p className={`truncate font-semibold ${inactive ? "" : "text-slate-900"}`}>{displayName(member)}{self && <span className="font-normal text-slate-500"> (you)</span>}</p><p className="truncate text-slate-500">{member.email}</p></div></div></td>
                      <td className="px-4 py-3">{member.informativeRole || <span className="text-slate-400">Not set</span>}</td>
                      <td className="px-4 py-3"><StatusPill {...row.status} /></td>
                      <td className="px-4 py-3">{member.access === "REQUESTED" ? <span className="text-slate-400">—</span> : member.administrator ? <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-800">Administrator</span> : <span className="text-slate-600">Member</span>}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {member.access === "REQUESTED" ? <>
                          <button type="button" disabled={busy} onClick={() => save(member, { access: "DENIED" })} className={`${small} text-slate-600 hover:bg-slate-100`}>Decline</button>
                          <button type="button" disabled={busy} onClick={() => save(member, { access: "ACTIVE" })} className={`${small} bg-indigo-600 text-white hover:bg-indigo-700`}>Give access</button>
                        </> : (
                          <button type="button" onClick={() => setSelectedId(isSelected ? null : member.id)} aria-expanded={isSelected} aria-label={`Edit ${displayName(member)}`} className={`${small} text-indigo-700 hover:bg-indigo-50`}>Edit</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 px-0.5 text-sm text-slate-600">People need platform approval and access from an administrator. Removing access keeps the account and everything it contributed. At least one administrator must keep access.</p>
          {counts.invited > 0 && <p className="mt-1 px-0.5 text-xs text-slate-500">Invitation links are shown once, when created. Use “Send again” to get a new link.</p>}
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
