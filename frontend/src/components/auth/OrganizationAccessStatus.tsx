"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { safeReturnTo } from "@/lib/authRedirect";
import type { UserDTO } from "@/api/types";
import { acceptOrganizationInvitation } from "@/api/organizations";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";

const accessStatuses = { REQUESTED: "requested", ACTIVE: "active", DENIED: "denied", REVOKED: "revoked" } as const;

export default function OrganizationAccessStatus({ user, refresh, signOut }: {
  user: UserDTO; refresh: () => Promise<void>; signOut: () => void;
}) {
  const t = useTranslations("auth");
  const errors = useTranslations("errors");
  const navigation = useTranslations("navigation");
  const pathname = usePathname();
  const [token, setToken] = useState("");
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const nested = new URL(safeReturnTo(query.get("returnTo")), window.location.origin);
    setToken(query.get("invitation") || nested.searchParams.get("invitation") || "");
  }, [pathname]);
  const run = async (accept: boolean) => {
    if (busy) return;
    setBusy(true); setError(null);
    try { if (accept) await acceptOrganizationInvitation(token.trim()); await refresh(); }
    catch (failure) { setError(requestErrorKey(failure, accept ? "invitationAcceptFailed" : "accessCheckFailed")); }
    finally { setBusy(false); }
  };
  return <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6"><div className="w-full max-w-lg space-y-5 rounded-xl border bg-white p-6 shadow-sm">
    <h1 className="text-2xl font-semibold">{t("organization.title")}</h1>
    <p>{t("invitation.organization", { name: user.organizationName || "", id: String(user.organizationId ?? "") })}</p>
    <p>{t("organization.signedIn", { email: user.email })}</p>
    <p className="rounded border bg-amber-50 p-3">{t("organization.access", { status: t(`organization.statuses.${user.organizationAccess ? accessStatuses[user.organizationAccess] ?? "unavailable" : "unavailable"}`) })}</p>
    <p>{t("organization.guidance")}</p>
    {user.approvalStatus === "APPROVED" && <Link className="inline-block text-indigo-700 underline" href="/maturity-models">{t("organization.browseModels")}</Link>}
    <form className="space-y-3" onSubmit={event => { event.preventDefault(); void run(true); }}>
      <label className="block text-sm">{t("organization.token")}<input className="mt-1 w-full rounded border p-2" value={token} maxLength={128} onChange={e => setToken(e.target.value)} /></label>
      <button className="rounded bg-indigo-600 px-4 py-2 text-white disabled:opacity-50" disabled={busy || !token.trim()}>{t("invitation.accept")}</button>
    </form>
    {error && <p role="alert" className="text-red-700">{errors(error)}</p>}
    {busy && <p role="status">{t("organization.busy")}</p>}
    <div className="flex gap-4"><button disabled={busy} className="text-indigo-700 underline" onClick={() => void run(false)}>{t("organization.check")}</button><button onClick={signOut}>{navigation("signOut")}</button></div>
  </div></main>;
}
