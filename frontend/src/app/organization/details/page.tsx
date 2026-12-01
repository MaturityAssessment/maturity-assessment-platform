"use client";
import { useEffect, useState } from "react";
import apiClient from "@/api/axios";
import { organizationError } from "@/api/organizations";
import { useAuth } from "@/context/AuthContext";
import OrganizationShell, { Notice } from "../components/OrganizationShell";
import useOrganizationPeople from "../useOrganizationPeople";

export default function OrganizationDetailsPage() {
  const { user, refreshUserData } = useAuth();
  const people = useOrganizationPeople();
  const saved = user?.organizationName || "";
  const [name, setName] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => setName(saved), [saved]);
  const changed = name.trim() !== saved.trim() && name.trim().length > 0;

  useEffect(() => {
    if (!changed) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed]);

  return (
    <OrganizationShell tab="details" subtitle="How your organization is named across the platform."
      waitingCount={people.members.filter(member => member.access === "REQUESTED").length}>
      {error && <Notice tone="error">{error}</Notice>}
      {message && <Notice tone="success">{message}</Notice>}
      <section aria-labelledby="details-heading" className="max-w-2xl rounded-xl border border-slate-200 bg-white p-6">
        <h2 id="details-heading" className="text-[17px] font-bold text-slate-900">Organization details</h2>
        <form className="mt-4" onSubmit={async event => {
          event.preventDefault(); setBusy(true); setError(""); setMessage("");
          try { await apiClient.put("/api/v1/organizations/me", { name: name.trim() }); await refreshUserData(); setMessage("The organization name was updated."); }
          catch (saveError) { setError(organizationError(saveError)); }
          finally { setBusy(false); }
        }}>
          <label htmlFor="organization-name" className="text-sm font-semibold text-slate-800">Name</label>
          <input id="organization-name" required maxLength={255} value={name} onChange={event => setName(event.target.value)}
            className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
          <p className="mt-1.5 text-sm text-slate-600">Members, invited people and campaign owners see this name. Changing it does not change anyone&apos;s access.</p>
          <div className="mt-5 flex justify-end gap-2">
            {changed && <button type="button" onClick={() => setName(saved)} className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">Discard</button>}
            <button type="submit" disabled={busy || !changed} className="inline-flex min-h-10 items-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">Save name</button>
          </div>
        </form>
        <dl className="mt-6 grid gap-x-6 gap-y-2 border-t border-slate-100 pt-5 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-slate-600">Reference number</dt><dd className="font-medium text-slate-900">{user?.organizationId ?? "—"}</dd>
          <dt className="text-slate-600">Accounts</dt><dd className="text-slate-900">Each account belongs to one organization and cannot be moved to another.</dd>
        </dl>
      </section>
    </OrganizationShell>
  );
}
