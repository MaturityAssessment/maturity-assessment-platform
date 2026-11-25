"use client";

import type { MaturityModel, TargetProfile } from "@/api/types";
export type CampaignProfileSelection = { existingProfileId?: string; customProfile?: TargetProfile } | null;

export default function CampaignProfileEditor({ model, value, onChange, disabled = false }: {
  model: MaturityModel | null; value: CampaignProfileSelection;
  onChange: (value: CampaignProfileSelection) => void; disabled?: boolean;
}) {
  const profile = value?.customProfile;
  const mode = profile ? "custom" : value?.existingProfileId ? "existing" : "none";
  const update = (change: Partial<TargetProfile>) => onChange({ customProfile: { ...profile!, ...change } });
  const targets = model?.dimensions?.flatMap(d => [
    { key: `dimension/${d.id}`, elementType: "dimension" as const, dimensionCode: d.id!, moduleCode: null, label: d.name },
    ...d.modules.filter(m => m.visible !== false).map(m => ({ key: `module/${d.id}/${m.code}`, elementType: "module" as const, dimensionCode: d.id!, moduleCode: m.code!, label: `${d.name} / ${m.name}` })),
  ]) || [];
  return <fieldset disabled={disabled} className="space-y-3 rounded-lg border p-4">
    <legend className="px-1 font-semibold">Campaign target profile</legend>
    <p className="text-xs text-slate-600">Every assessment inherits this profile. It compares results against targets without changing maturity scores. The profile is fixed after the first submission.</p>
    <label className="grid gap-1 text-sm">Profile source
      <select className="rounded border p-2" value={mode} onChange={e => onChange(e.target.value === "custom" ? { customProfile: { id: "campaign-custom", name: "", description: "", requirements: [], expectedLevel: null } } : e.target.value === "existing" ? { existingProfileId: model?.targetProfiles?.profiles[0]?.id } : null)}>
        <option value="none">No target profile</option>
        <option value="existing" disabled={!model?.targetProfiles?.profiles.length}>Select an existing model profile</option>
        <option value="custom" disabled={!model}>Create a campaign-specific profile</option>
      </select>
    </label>
    {mode === "existing" && <label className="grid gap-1 text-sm">Model profile<select className="rounded border p-2" value={value?.existingProfileId} onChange={e => onChange({ existingProfileId: e.target.value })}>{model?.targetProfiles?.profiles.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
    {profile && <>
      <label className="grid gap-1 text-sm">Profile name<input className="rounded border p-2" required maxLength={200} value={profile.name} onChange={e => update({ name: e.target.value })} /></label>
      <label className="grid gap-1 text-sm">Description<textarea className="rounded border p-2" maxLength={4000} value={profile.description || ""} onChange={e => update({ description: e.target.value })} /></label>
      <label className="grid gap-1 text-sm">Expected maturity level<select className="rounded border p-2" value={profile.expectedLevel ?? ""} onChange={e => update({ expectedLevel: e.target.value ? Number(e.target.value) : null })}><option value="">No overall level target</option>{model?.levels?.map(l => <option key={l.number} value={l.number}>{l.number} · {l.name}</option>)}</select></label>
      <p className="text-sm font-medium">Optional dimension and module targets</p>
      <div className="max-h-64 space-y-2 overflow-y-auto">{targets.map(target => {
        const requirement = profile.requirements.find(r => r.elementType === target.elementType && r.dimensionCode === target.dimensionCode && r.moduleCode === target.moduleCode);
        const other = profile.requirements.filter(r => r !== requirement);
        return <div key={target.key} className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <label className="flex gap-2"><input type="checkbox" checked={!!requirement} onChange={e => update({ requirements: e.target.checked ? [...other, { elementType: target.elementType, dimensionCode: target.dimensionCode, moduleCode: target.moduleCode, minimumScore: 0.5 }] : other })} />{target.label}</label>
          {requirement && <label className="flex items-center gap-1">Minimum <input aria-label={`${target.label} minimum percentage`} className="w-20 rounded border p-1" type="number" min={0} max={100} step="any" required value={Math.round(requirement.minimumScore * 10000) / 100} onChange={e => update({ requirements: [...other, { ...requirement, minimumScore: Number(e.target.value) / 100 }] })} />%</label>}
        </div>;
      })}</div>
    </>}
    {!value && <p className="text-xs text-slate-600">Respondents can submit after confirming that their result will have no profile evaluation.</p>}
  </fieldset>;
}
