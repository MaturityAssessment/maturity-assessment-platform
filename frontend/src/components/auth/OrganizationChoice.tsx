"use client";
import { Combobox, ComboboxButton, ComboboxInput, ComboboxOption, ComboboxOptions } from "@headlessui/react";
import { Building2, Check, ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useState, type ReactNode } from "react";
import apiClient from "@/api/axios";
import type { OrganizationSelection, OrganizationSummary } from "@/api/organizations";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";

// Same look as the shared Input, so the picker sits naturally among the form's other fields.
const field = "h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-base shadow-xs outline-none transition-[color,box-shadow] placeholder:text-slate-400 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm";

/**
 * Join an existing organization or name a new one. An empty value starts on "Existing";
 * a value with organizationName starts on "New". Without hints it shows the registration guidance.
 */
export default function OrganizationChoice({ value, onChange, disabled = false, label, hints }: {
  value: OrganizationSelection; onChange: (value: OrganizationSelection) => void; disabled?: boolean;
  label?: string; hints?: Record<"join" | "create", ReactNode>;
}) {
  const t = useTranslations("auth.choice");
  const id = useId();
  const [mode, setMode] = useState<"join" | "create">(value.organizationName === undefined ? "join" : "create");
  const [selected, setSelected] = useState<OrganizationSummary | null>(null);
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
  const switchMode = (next: "join" | "create") => {
    setMode(next); setSelected(null); onChange(next === "create" ? { organizationName: "" } : {});
  };
  const hint = hints ? hints[mode] : t("guidance");

  return <div role="group" aria-labelledby={`${id}-label`} className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <span id={`${id}-label`} className="text-sm font-medium leading-none">{label ?? t("legend")}</span>
      <Segmented label={label ?? t("legend")} value={mode} onChange={switchMode} disabled={disabled}
        options={[{ value: "join", label: t("join") }, { value: "create", label: t("create") }]} />
    </div>
    {mode === "join" ? <Combobox value={selected} by="id" disabled={disabled} onClose={() => setQuery("")}
      onChange={(organization: OrganizationSummary | null) => { setSelected(organization); onChange(organization ? { organizationId: organization.id } : {}); }}>
      <div className="relative">
        <Building2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <ComboboxInput aria-label={t("search")} aria-describedby={`${id}-hint`} placeholder={t("search")} required
          displayValue={(organization: OrganizationSummary | null) => organization?.name ?? ""} onChange={event => setQuery(event.target.value)}
          className={cn(field, "pl-9 pr-9")} />
        <ComboboxButton aria-label={t("search")} className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-slate-400 hover:text-slate-600">
          <ChevronDown className="size-4" aria-hidden="true" />
        </ComboboxButton>
      </div>
      <ComboboxOptions anchor="bottom start" className="z-[60] max-h-64 w-[var(--input-width)] overflow-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg [--anchor-gap:4px] empty:invisible">
        {organizations.map(organization => <ComboboxOption key={organization.id} value={organization}
          className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 text-sm text-slate-800 data-[focus]:bg-portal-50 data-[focus]:text-portal-900">
          {organization.name}{selected?.id === organization.id && <Check className="size-4 text-portal-action" aria-hidden="true" />}
        </ComboboxOption>)}
      </ComboboxOptions>
    </Combobox> : <input aria-label={t("name")} aria-describedby={`${id}-hint`} placeholder={t("name")} required maxLength={255}
      autoComplete="organization" disabled={disabled} value={value.organizationName || ""} onChange={event => onChange({ organizationName: event.target.value })}
      className={field} />}
    {failed && mode === "join" && <p role="alert" className="text-sm text-red-700">{t("loadFailed")}</p>}
    <div id={`${id}-hint`} className="text-xs leading-5 text-slate-600">{hint}</div>
  </div>;
}
