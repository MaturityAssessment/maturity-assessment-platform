"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import apiClient from "@/api/axios";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { nameIssue } from "@/lib/authValidation";

export default function CompleteProfileForm({ onSuccess }: { onSuccess: () => Promise<void> }) {
  const t = useTranslations("auth.profile");
  const errors = useTranslations("errors");
  const [name, setName] = useState("");
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const [saving, setSaving] = useState(false);
  return <form noValidate className="space-y-4" onSubmit={async (event) => {
    event.preventDefault();
    if (saving) return;
    const issue = nameIssue(name);
    setError(issue);
    if (issue) return;
    setSaving(true);
    try {
      await apiClient.put("/api/v1/user/me/profile", { name: name.trim() });
      await onSuccess();
    } catch (failure) { setError(requestErrorKey(failure, "profileSaveFailed")); }
    finally { setSaving(false); }
  }}>
    <h1 className="text-xl font-semibold">{t("title")}</h1>
    <p>{t("description")}</p>
    <label className="block">{t("name")}<input className="mt-1 w-full rounded border p-2" required maxLength={255} autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></label>
    {error && <p role="alert">{errors(error)}</p>}
    <button className="rounded bg-indigo-600 px-4 py-2 text-white" disabled={saving || !name.trim()}>{saving ? t("saving") : t("continue")}</button>
  </form>;
}
