"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import apiClient from "@/api/axios";
import OrganizationChoice from "@/components/auth/OrganizationChoice";
import { acceptOrganizationInvitation, type OrganizationInvitation, type OrganizationSelection } from "@/api/organizations";
import { useAuth } from "@/context/AuthContext";
import { safeReturnTo } from "@/lib/authRedirect";
import { emailIssue, nameIssue, passwordIssue } from "@/lib/authValidation";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";

const invitationStatuses = {
  PENDING: "pending", ACCEPTED: "accepted", DECLINED: "declined", REVOKED: "revoked",
  EXPIRED: "expired", ACCOUNT_REJECTED: "accountRejected",
} as const;

export default function RegisterForm() {
  const t = useTranslations("auth");
  const errors = useTranslations("errors");
  const format = useFormatter();
  const router = useRouter();
  const { user, refreshUserData } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [selection, setSelection] = useState<OrganizationSelection>({ organizationName: "" });
  const [token, setToken] = useState<string | null>(null);
  const [invitation, setInvitation] = useState<OrganizationInvitation | null>(null);
  const [invitationLoading, setInvitationLoading] = useState(false);
  const [returnTo, setReturnTo] = useState("/dashboard");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const [message, setMessage] = useState<"accepted" | "declined" | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setReturnTo(safeReturnTo(params.get("returnTo")));
    const inviteToken = params.get("invitation");
    setToken(inviteToken);
    if (!inviteToken) return;
    let active = true;
    setInvitationLoading(true);
    apiClient.get<OrganizationInvitation>(`/api/v1/auth/organization-invitations/${encodeURIComponent(inviteToken)}`)
      .then(response => { if (active) { setInvitation(response.data); setEmail(response.data.email); } })
      .catch(failure => { if (active) setError(requestErrorKey(failure, "invitationLoadFailed")); })
      .finally(() => { if (active) setInvitationLoading(false); });
    return () => { active = false; };
  }, []);
  const pendingInvitation = invitation?.status === "PENDING";
  const act = async (action: "accept" | "decline") => {
    if (!token || isLoading || !pendingInvitation) return;
    setIsLoading(true); setError(null); setMessage(null);
    try {
      const response = action === "accept" ? await acceptOrganizationInvitation(token)
        : await apiClient.post<OrganizationInvitation>(`/api/v1/auth/organization-invitations/${encodeURIComponent(token)}/decline`);
      setInvitation(response.data); setMessage(action === "accept" ? "accepted" : "declined");
      if (action === "accept") { await refreshUserData(); router.push("/organization"); }
    } catch (failure) { setError(requestErrorKey(failure, action === "accept" ? "invitationAcceptFailed" : "invitationDeclineFailed")); }
    finally { setIsLoading(false); }
  };
  const register = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isLoading || token && !pendingInvitation) return;
    const issue = nameIssue(name) ?? emailIssue(email) ?? passwordIssue(password)
      ?? (!token && !selection.organizationId && (!selection.organizationName?.trim() || selection.organizationName.trim().length > 255) ? "organizationRequired" : null);
    setError(issue);
    if (issue) return;
    setIsLoading(true);
    try {
      await apiClient.post("/api/v1/auth/register", { email, password, name, ...(token ? { invitationToken: token } : selection) });
      router.push(`/login?status=registration-submitted&returnTo=${encodeURIComponent(returnTo)}`);
    } catch (failure) { setError(requestErrorKey(failure, "registrationFailed")); }
    finally { setIsLoading(false); }
  };
  return <div className="my-16 w-full max-w-lg rounded-xl border bg-slate-50 p-6">
    <h1 className="mb-6 text-2xl font-bold">{token ? t("invitation.title") : t("register.title")}</h1>
    {token && <div className="mb-5 rounded-md border bg-white p-4 text-sm break-words">
      {invitation ? <>
        <p>{t("invitation.organization", { name: invitation.organization.name, id: String(invitation.organization.id) })}</p>
        <p>{t("invitation.email", { email: invitation.email })}</p>
        <p>{t("invitation.status", { status: t(`invitation.statuses.${invitationStatuses[invitation.status]}`) })}</p>
        <p>{t("invitation.expires", { date: format.dateTime(new Date(invitation.expiresAt), { dateStyle: "medium", timeStyle: "short", timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }) })}</p>
      </> : <p>{invitationLoading ? t("invitation.loading") : t("invitation.unavailable")}</p>}
    </div>}
    {error && <p role="alert" className="mb-4 text-sm text-red-700">{errors(error)}</p>}
    {message && <p role="status" className="mb-4 text-sm">{t(`invitation.${message}`)}</p>}
    {user && token ? <div className="space-y-4">
      <p>{t("invitation.signedIn", { email: user.email })}</p>
      <Button disabled={isLoading || !pendingInvitation} onClick={() => void act("accept")}>{t("invitation.accept")}</Button>
      <Button disabled={isLoading || !pendingInvitation} onClick={() => void act("decline")}>{t("invitation.decline")}</Button>
    </div> : <form noValidate className="space-y-5" onSubmit={register}>
      <div><Label htmlFor="name">{t("fields.name")}</Label><Input id="name" required maxLength={255} autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></div>
      {!token && <OrganizationChoice value={selection} onChange={setSelection} disabled={isLoading} />}
      <div><Label htmlFor="email">{t("fields.email")}</Label><Input id="email" type="email" required maxLength={255} autoComplete="email" value={email} readOnly={!!token} onChange={e => setEmail(e.target.value)} /></div>
      <div><Label htmlFor="password">{t("fields.password")}</Label><Input id="password" type="password" required minLength={12} aria-describedby="registration-password-guidance" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
        <p id="registration-password-guidance" className="mt-2 text-xs text-slate-600">{errors("invalidNewPassword")}</p>
      </div>
      <Button type="submit" disabled={isLoading || !!token && !pendingInvitation}>{isLoading ? t("register.submitting") : t("register.submit")}</Button>
      {token && <Button type="button" disabled={isLoading || !pendingInvitation} onClick={() => void act("decline")}>{t("invitation.declineInvitation")}</Button>}
    </form>}
    <p className="mt-6 text-sm">{t.rich("register.hasAccount", { login: chunks => <Link className="text-indigo-700 underline" href={`/login?returnTo=${encodeURIComponent(token ? `/register?invitation=${token}` : returnTo)}`}>{chunks}</Link> })}</p>
  </div>;
}
