"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import apiClient from "@/api/axios";
import OrganizationChoice from "@/components/auth/OrganizationChoice";
import { acceptOrganizationInvitation, organizationError, type OrganizationInvitation, type OrganizationSelection } from "@/api/organizations";
import { useAuth } from "@/context/AuthContext";
import { safeReturnTo } from "@/lib/authRedirect";

export default function RegisterForm() {
  const router = useRouter();
  const { user, refreshUserData } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [selection, setSelection] = useState<OrganizationSelection>({ organizationName: "" });
  const [token, setToken] = useState<string | null>(null);
  const [invitation, setInvitation] = useState<OrganizationInvitation | null>(null);
  const [returnTo, setReturnTo] = useState("/dashboard");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setReturnTo(safeReturnTo(params.get("returnTo")));
    const inviteToken = params.get("invitation"); setToken(inviteToken);
    if (inviteToken) apiClient.get<OrganizationInvitation>(`/api/v1/auth/organization-invitations/${encodeURIComponent(inviteToken)}`)
      .then(response => { setInvitation(response.data); setEmail(response.data.email); })
      .catch(error => setError(organizationError(error)));
  }, []);
  const pendingInvitation = invitation?.status === "PENDING";
  const act = async (action: "accept" | "decline") => {
    if (!token) return;
    setIsLoading(true); setError("");
    try {
      const response = action === "accept" ? await acceptOrganizationInvitation(token)
        : await apiClient.post<OrganizationInvitation>(`/api/v1/auth/organization-invitations/${encodeURIComponent(token)}/decline`);
      setInvitation(response.data); setMessage(action === "accept" ? "Invitation accepted. Organization access granted." : "Invitation declined.");
      if (action === "accept") { await refreshUserData(); router.push("/organization"); }
    } catch (error) { setError(organizationError(error)); }
    finally { setIsLoading(false); }
  };
  return <div className="my-8 w-full max-w-lg rounded-xl border bg-slate-50 p-6">
    <h1 className="mb-6 text-2xl font-bold">{token ? "Organization invitation" : "Create your account"}</h1>
    {token && <div className="mb-5 rounded-md border bg-white p-4 text-sm">
      {invitation ? <><p>{invitation.organization.name} · ID {invitation.organization.id}</p><p>Invited email: {invitation.email}</p><p>Status: {invitation.status}</p><p>Expires: {new Date(invitation.expiresAt).toLocaleString()}</p></> : <p>Loading invitation…</p>}
    </div>}
    {error && <p role="alert" className="mb-4 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="mb-4 text-sm">{message}</p>}
    {user && token ? <div className="space-y-4">
      <p>Signed in as {user.email}. An invitation cannot change your account’s organization.</p>
      <Button disabled={isLoading || !pendingInvitation} onClick={() => void act("accept")}>Accept invitation</Button>
      <Button disabled={isLoading || !pendingInvitation} onClick={() => void act("decline")}>Decline</Button>
    </div> : <form className="space-y-5" onSubmit={async event => {
      event.preventDefault(); setIsLoading(true); setError("");
      try {
        await apiClient.post("/api/v1/auth/register", { email, password, name, ...(token ? { invitationToken: token } : selection) });
        router.push(`/login?status=registration-submitted&returnTo=${encodeURIComponent(returnTo)}`);
      } catch (error) { setError(organizationError(error)); }
      finally { setIsLoading(false); }
    }}>
      <div><Label htmlFor="name">Full name</Label><Input id="name" required maxLength={255} autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></div>
      {!token && <OrganizationChoice value={selection} onChange={setSelection} disabled={isLoading} />}
      <div><Label htmlFor="email">Email</Label><Input id="email" type="email" required maxLength={255} autoComplete="email" value={email} readOnly={!!token} onChange={e => setEmail(e.target.value)} /></div>
      <div><Label htmlFor="password">Password</Label><Input id="password" type="password" required minLength={12} maxLength={72} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></div>
      <Button type="submit" disabled={isLoading || !!token && !pendingInvitation}>{isLoading ? "Submitting…" : "Create account"}</Button>
      {token && <Button type="button" disabled={isLoading || !pendingInvitation} onClick={() => void act("decline")}>Decline invitation</Button>}
    </form>}
    <p className="mt-6 text-sm">Already have an account? <Link className="text-indigo-700 underline" href={`/login?returnTo=${encodeURIComponent(token ? `/register?invitation=${token}` : returnTo)}`}>Sign in</Link></p>
  </div>;
}
