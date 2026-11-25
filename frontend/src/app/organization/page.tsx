"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SideNavbar } from "@/components";
import { useAuth } from "@/context/AuthContext";
import apiClient from "@/api/axios";
import type { AssessmentResponse } from "@/api/types";
import { organizationError, type OrganizationMember, type OrganizationInvitation, type OrganizationAccess } from "@/api/organizations";

const input = "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm";
const button = "rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50";

export default function OrganizationPage() {
  const { user, isAuthenticated, refreshUserData } = useAuth();
  const router = useRouter();
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [invitations, setInvitations] = useState<OrganizationInvitation[]>([]);
  const [assessments, setAssessments] = useState<AssessmentResponse[]>([]);
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [email, setEmail] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => { if (isAuthenticated === false) router.replace("/login?returnTo=%2Forganization"); }, [isAuthenticated, router]);
  useEffect(() => { setName(user?.organizationName || ""); setRole(user?.informativeRole || ""); }, [user?.organizationName, user?.informativeRole]);
  const admin = user?.organizationAdministrator === true;
  const load = useCallback(async () => {
    if (!user?.id || user.organizationAccess !== "ACTIVE") return;
    setLoading(true);
    try {
      const [work, people, invites] = await Promise.all([
        apiClient.get<AssessmentResponse[]>("/api/v1/assessments/organization"),
        admin ? apiClient.get<OrganizationMember[]>("/api/v1/organizations/me/members") : Promise.resolve({ data: [] }),
        admin ? apiClient.get<OrganizationInvitation[]>("/api/v1/organizations/me/invitations") : Promise.resolve({ data: [] }),
      ]);
      setAssessments(work.data); setMembers(people.data); setInvitations(invites.data);
    } catch (error) { setError(organizationError(error)); }
    finally { setLoading(false); }
  }, [user?.id, user?.organizationAccess, admin]);
  useEffect(() => { void load(); }, [load]);
  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true); setError(""); setMessage("");
    try { await action(); setMessage(success); await refreshUserData(); await load(); }
    catch (error) { setError(organizationError(error)); }
    finally { setBusy(false); }
  };
  return <div className="flex min-h-screen bg-slate-50 [&>aside]:sticky [&>aside]:top-0"><SideNavbar /><main className="mx-auto w-full max-w-6xl space-y-6 p-6 lg:p-10">
    <header><h1 className="text-3xl font-bold">{user?.organizationName || "Organization"}</h1><p className="mt-2 text-sm text-slate-600">Organization ID {user?.organizationId} · {admin ? "Administrator" : "Member"} · Your account affiliation is fixed.</p></header>
    {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-red-800">{error}</p>}
    {message && <p role="status" className="rounded-md bg-emerald-50 p-3 text-emerald-800">{message}</p>}
    <section className="rounded-xl border bg-white p-5"><h2 className="text-lg font-semibold">Your informative role</h2>
      <form className="mt-3 flex items-end gap-3" onSubmit={event => { event.preventDefault(); void run(() => apiClient.put("/api/v1/organizations/me/role", { informativeRole: role }), "Your role was updated."); }}>
        <label className="flex-1 text-sm">Job title or role<input className={input} maxLength={255} value={role} onChange={e => setRole(e.target.value)} /></label><button className={button} disabled={busy}>Save role</button>
      </form><p className="mt-2 text-xs text-slate-500">This description does not grant permissions.</p>
    </section>
    {admin && <>
      <section className="rounded-xl border bg-white p-5"><h2 className="text-lg font-semibold">Organization details</h2>
        <form className="mt-3 flex items-end gap-3" onSubmit={event => { event.preventDefault(); void run(() => apiClient.put("/api/v1/organizations/me", { name }), "Organization name updated."); }}>
          <label className="flex-1 text-sm">Display name<input className={input} required maxLength={255} value={name} onChange={e => setName(e.target.value)} /></label><button className={button} disabled={busy}>Save details</button>
        </form>
      </section>
      <section className="rounded-xl border bg-white p-5"><h2 className="text-lg font-semibold">Members and access requests</h2>
        <p className="mt-2 text-sm text-slate-600">Platform approval and active organization access are both required. Keep at least one approved administrator with active access. Revocation retains the account and its contributions.</p>
        <div className="mt-4 space-y-4">{members.map(member => <MemberEditor key={`${member.id}-${member.access}-${member.administrator}-${member.informativeRole}`} member={member} busy={busy} save={change => run(() => apiClient.patch(`/api/v1/organizations/me/members/${member.id}`, change), "Member updated.")} />)}</div>
      </section>
      <section className="rounded-xl border bg-white p-5"><h2 className="text-lg font-semibold">Membership invitations</h2>
        <form className="mt-3 flex items-end gap-3" onSubmit={event => { event.preventDefault(); void run(async () => {
          const response = await apiClient.post<OrganizationInvitation>("/api/v1/organizations/me/invitations", { email }); setUrl(response.data.registrationUrl || ""); setEmail("");
        }, "Invitation created. Share the link; email delivery is attempted when configured."); }}>
          <label className="flex-1 text-sm">Invitee email<input className={input} required type="email" maxLength={255} value={email} onChange={e => setEmail(e.target.value)} /></label><button className={button} disabled={busy}>Invite or reissue</button>
        </form>
        {url && <label className="mt-4 block text-sm">Invitation link<input aria-label="Invitation link" className={input} readOnly value={url} onFocus={e => e.target.select()} /></label>}
        <ul className="mt-5 divide-y">{invitations.map(invite => <li className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm" key={invite.id}><div>{invite.email}<p className="text-xs text-slate-500">{invite.status} · Expires {new Date(invite.expiresAt).toLocaleString()}</p></div>{invite.status === "PENDING" && <button className="text-red-700 underline" disabled={busy} onClick={() => void run(() => apiClient.post(`/api/v1/organizations/me/invitations/${invite.id}/revoke`), "Invitation revoked.")}>Revoke invitation</button>}</li>)}</ul>
      </section>
    </>}
    <section className="rounded-xl border bg-white p-5"><div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Organization assessments</h2><button className="text-sm text-indigo-700 underline" disabled={busy || loading} onClick={() => void load()}>Refresh</button></div>
      <p className="mt-2 text-sm text-slate-600">Read answers, evidence, results and activity for your organization. Personal editing remains with the assessment owner.</p>
      {loading ? <p className="py-5" role="status">Loading…</p> : assessments.length === 0 ? <p className="py-5 text-sm text-slate-500">No assessments yet.</p> : <ul className="mt-4 divide-y">{assessments.map(work => <li key={work.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-medium">Assessment #{work.id} · Model {work.maturityModelId}, version {work.maturityModelVersion}</p><p className="mt-1 text-sm text-slate-500">{work.status} · {work.userEmail}{work.campaignName ? ` · ${work.campaignName}` : ""}</p></div><Link className="text-sm font-medium text-indigo-700 underline" href={`/organization/assessments/${work.id}`}>Read assessment</Link></li>)}</ul>}
    </section>
  </main></div>;
}

function MemberEditor({ member, busy, save }: { member: OrganizationMember; busy: boolean; save: (change: { access: OrganizationAccess; administrator: boolean; informativeRole: string }) => Promise<void> }) {
  const [access, setAccess] = useState(member.access);
  const [administrator, setAdministrator] = useState(member.administrator);
  const [role, setRole] = useState(member.informativeRole || "");
  return <form className="grid gap-3 rounded-lg border p-4 md:grid-cols-2" onSubmit={event => { event.preventDefault(); void save({ access, administrator, informativeRole: role }); }}>
    <div className="md:col-span-2"><p className="font-medium">{member.name || member.email}</p><p className="text-xs text-slate-500">{member.email} · Platform: {member.platformApproval}</p></div>
    <label className="text-sm">Organization access<select className={input} value={access} onChange={e => setAccess(e.target.value as OrganizationAccess)}>{["REQUESTED", "ACTIVE", "DENIED", "REVOKED"].map(value => <option key={value}>{value}</option>)}</select></label>
    <label className="text-sm">Informative role<input className={input} maxLength={255} value={role} onChange={e => setRole(e.target.value)} /></label>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={administrator} onChange={e => setAdministrator(e.target.checked)} />Organization administrator</label>
    <button className={`${button} justify-self-end`} disabled={busy}>Save member</button>
  </form>;
}
