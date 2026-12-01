"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { OrganizationMember } from "@/api/organizations";
import { Avatar } from "./OrganizationShell";
import { initials, withAccess } from "../organizationView";

export function PeopleSummary({ members, waiting, invited }: { members: OrganizationMember[]; waiting: number; invited: number }) {
  const active = withAccess(members);
  const administrators = active.filter(member => member.administrator).length;
  const shown = active.slice(0, 6);
  return (
    <section aria-labelledby="people-summary" className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <h2 id="people-summary" className="text-[17px] font-bold text-slate-900">People</h2>
        <Link href="/organization/people" className="text-sm font-semibold text-indigo-700 hover:underline">Manage</Link>
      </div>
      {shown.length > 0 && (
        <div className="mt-4 flex" aria-hidden="true">
          {shown.map((member, index) => <span key={member.id} className={`rounded-full ring-2 ring-white ${index ? "-ml-1.5" : ""}`}><Avatar text={initials(member)} size="sm" /></span>)}
          {active.length > shown.length && <span className="-ml-1.5 rounded-full ring-2 ring-white"><Avatar text={`+${active.length - shown.length}`} size="sm" tone="slate" /></span>}
        </div>
      )}
      <dl className="mt-4 grid grid-cols-[1fr_auto] gap-x-3 gap-y-2.5 text-sm">
        <dt className="text-slate-600">With access</dt><dd className="font-semibold text-slate-900">{active.length}</dd>
        <dt className="text-slate-600">Administrators</dt><dd className="font-semibold text-slate-900">{administrators}</dd>
        <dt className="text-slate-600">Waiting for you</dt><dd className={`font-semibold ${waiting ? "text-amber-800" : "text-slate-900"}`}>{waiting}</dd>
        <dt className="text-slate-600">Invited, not joined</dt><dd className="font-semibold text-slate-900">{invited}</dd>
      </dl>
    </section>
  );
}

export function ProfileCard({ name, email, administrator, role, busy, onSave }: {
  name: string; email: string; administrator: boolean; role: string; busy: boolean; onSave: (role: string) => void;
}) {
  const [value, setValue] = useState(role);
  useEffect(() => setValue(role), [role]);
  const changed = value.trim() !== role.trim();
  return (
    <section aria-labelledby="profile-card" className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 id="profile-card" className="text-[17px] font-bold text-slate-900">You in this organization</h2>
      <div className="mt-4 flex items-center gap-3">
        <Avatar text={initials({ name, email })} size="lg" />
        <div className="min-w-0"><p className="truncate font-semibold text-slate-900">{name || email}</p><p className="text-sm text-slate-600">{administrator ? "Administrator" : "Member"}</p></div>
      </div>
      <form className="mt-4" onSubmit={event => { event.preventDefault(); onSave(value.trim()); }}>
        <label htmlFor="own-role" className="text-sm font-semibold text-slate-800">Job title</label>
        <div className="mt-1.5 flex gap-2">
          <input id="own-role" maxLength={255} value={value} onChange={event => setValue(event.target.value)} placeholder="For example, Quality lead"
            className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
          <button type="submit" disabled={busy || !changed} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">Save</button>
        </div>
        <p className="mt-2 text-xs text-slate-500">Shown to your team. It does not change what you can do.</p>
      </form>
    </section>
  );
}
