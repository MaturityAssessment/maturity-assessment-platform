"use client";
import { useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";
import apiClient from "@/api/axios";
import type { OrganizationSelection, OrganizationSummary } from "@/api/organizations";

export default function OrganizationChoice({ value, onChange, disabled = false }: {
  value: OrganizationSelection; onChange: (value: OrganizationSelection) => void; disabled?: boolean;
}) {
  const t = useTranslations("auth.choice");
  const id = useId();
  const [mode, setMode] = useState<"create" | "join">(value.organizationId ? "join" : "create");
  const [query, setQuery] = useState("");
  const [organizations, setOrganizations] = useState<OrganizationSummary[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (mode !== "join") return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      apiClient.get<OrganizationSummary[]>("/api/v1/auth/organizations", { params: { query }, signal: abort.signal })
        .then(response => { setOrganizations(response.data); setFailed(false); })
        .catch(() => { if (!abort.signal.aborted) setFailed(true); });
    }, 200);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [mode, query]);
  return <fieldset disabled={disabled} className="space-y-3">
    <legend className="text-sm font-semibold">{t("legend")}</legend>
    <label className="mr-4 inline-flex gap-2 text-sm"><input type="radio" name={id} checked={mode === "create"} onChange={() => { setMode("create"); onChange({ organizationName: "" }); }} />{t("create")}</label>
    <label className="inline-flex gap-2 text-sm"><input type="radio" name={id} checked={mode === "join"} onChange={() => { setMode("join"); onChange({}); }} />{t("join")}</label>
    {mode === "create" ? <label className="block text-sm" htmlFor={`${id}-name`}>{t("name")}
      <input id={`${id}-name`} className="mt-1 w-full rounded-md border bg-white p-2" required maxLength={255} autoComplete="organization" value={value.organizationName || ""} onChange={e => onChange({ organizationName: e.target.value })} />
    </label> : <>
      <label className="block text-sm" htmlFor={`${id}-query`}>{t("search")}
        <input id={`${id}-query`} className="mt-1 w-full rounded-md border bg-white p-2" value={query} onChange={e => setQuery(e.target.value)} />
      </label>
      <div className="text-sm">
        <label className="block" htmlFor={`${id}-select`}>{t("select")}</label>
        <select id={`${id}-select`} className="mt-1 w-full rounded-md border bg-white p-2" required value={value.organizationId || ""} onChange={e => onChange(e.target.value ? { organizationId: Number(e.target.value) } : {})}>
          <option value="">{t("placeholder")}</option>
          {organizations.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}
        </select>
      </div>
      {failed && <p role="alert" className="text-sm text-red-700">{t("loadFailed")}</p>}
    </>}
    <p className="text-xs text-slate-600">{t("guidance")}</p>
  </fieldset>;
}
