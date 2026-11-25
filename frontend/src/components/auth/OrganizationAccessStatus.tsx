"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { safeReturnTo } from "@/lib/authRedirect";
import type { UserDTO } from "@/api/types";
import { acceptOrganizationInvitation, organizationError } from "@/api/organizations";

export default function OrganizationAccessStatus({ user, refresh, signOut }: {
  user: UserDTO; refresh: () => Promise<void>; signOut: () => void;
}) {
  const pathname = usePathname();
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const nested = new URL(safeReturnTo(query.get("returnTo")), window.location.origin);
    setToken(query.get("invitation") || nested.searchParams.get("invitation") || "");
  }, [pathname]);
  const run = async (accept: boolean) => {
    setBusy(true); setError("");
    try { if (accept) await acceptOrganizationInvitation(token.trim()); await refresh(); }
    catch (error) { setError(organizationError(error)); }
    finally { setBusy(false); }
  };
  return <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6"><div className="w-full max-w-lg space-y-5 rounded-xl border bg-white p-6 shadow-sm">
    <h1 className="text-2xl font-semibold">Organization access</h1>
    <p>{user.organizationName} · ID {user.organizationId}</p>
    <p>Signed in as {user.email}. Platform approval is complete.</p>
    <p className="rounded border bg-amber-50 p-3">Organization access: {user.organizationAccess || "Unavailable"}</p>
    <p>Contact an organization administrator to grant or restore your access. Your affiliation and contributions are retained.</p>
    <form className="space-y-3" onSubmit={event => { event.preventDefault(); void run(true); }}>
      <label className="block text-sm">Membership invitation token<input className="mt-1 w-full rounded border p-2" value={token} maxLength={128} onChange={e => setToken(e.target.value)} /></label>
      <button className="rounded bg-indigo-600 px-4 py-2 text-white disabled:opacity-50" disabled={busy || !token.trim()}>Accept invitation</button>
    </form>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <div className="flex gap-4"><button disabled={busy} className="text-indigo-700 underline" onClick={() => void run(false)}>Check access again</button><button onClick={signOut}>Sign out</button></div>
  </div></main>;
}
