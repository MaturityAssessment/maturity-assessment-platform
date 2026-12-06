import { useTranslations } from "next-intl";
import { useState } from "react";
import type { MaturityModelEditorDocument, ProfilingQuestion, TargetProfile, TargetProfileConfiguration, TargetProfileRequirement } from "@/api/types";
import { profilingPath, targetProfileIssues } from "@/lib/targetProfiles";
import { inputClass, Panel } from "../components/FormFields";

const option = (label = "") => ({ id: crypto.randomUUID(), label, destination: { type: "none" as const, id: null } });
const question = (): ProfilingQuestion => ({ id: crypto.randomUUID(), text: "", options: [option(), option()] });
const button = "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50";

export default function TargetProfilesStep({ document, onChange }: {
  document: MaturityModelEditorDocument;
  onChange: (document: MaturityModelEditorDocument) => void;
}) {
  const t = useTranslations("editor");
  const config = document.targetProfiles;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [previewAnswers, setPreviewAnswers] = useState<Record<string, string>>({});
  const update = (next: TargetProfileConfiguration | null) => onChange({ ...document, targetProfiles: next });
  const activeProfile = config?.profiles.find(profile => profile.id === selectedId) ?? config?.profiles[0];
  const updateProfile = (profile: TargetProfile) => config && update({ ...config, profiles: config.profiles.map(item => item.id === profile.id ? profile : item) });
  const updateQuestion = (next: ProfilingQuestion) => config && update({ ...config, questions: config.questions.map(item => item.id === next.id ? next : item) });
  const issues = targetProfileIssues(document, t);

  if (!config) return <Panel title={t("profilesStep")} description={t("profilesIntro")}>
    <p className="text-sm leading-6 text-slate-600">{t("profilesHelp")}</p>
    <button type="button" className={button + " mt-5"} onClick={() => {
      const profile: TargetProfile = { id: crypto.randomUUID(), name: "New profile", description: "", requirements: [], expectedLevel: null };
      const first = question();
      first.text = "Does this profile describe your organization?";
      first.options[0].label = "Yes";
      first.options[0].destination = { type: "profile", id: profile.id };
      first.options[1].label = "No";
      update({ version: 1, rootQuestionId: first.id, questions: [first], profiles: [profile] });
      setSelectedId(profile.id);
    }}>{t("addTargetProfiles")}</button>
  </Panel>;

  return <div className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><h2 className="text-xl font-semibold text-slate-950">{t("profilesStep")}</h2><p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">{t("profilesRoutingHelp")}</p></div>
      <button type="button" className={button} onClick={() => {
        if (window.confirm(t("removeProfilingConfirm"))) update(null);
      }}>{t("removeProfiling")}</button>
    </div>
    {issues.length > 0 && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4" role="status">
      <p className="font-medium text-amber-950">{t("reviewProfiling")}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900">{Array.from(new Set(issues.map(issue => issue.message))).map(message => <li key={message}>{message}</li>)}</ul>
    </div>}
    <Panel title={t("profileRequirements")} description={t("profileRequirementsHelp")}>
      <div className="grid gap-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="space-y-2">
          <div className="space-y-2" aria-label={t("profilesStep")}>
            {config.profiles.map(profile => <button key={profile.id} type="button" aria-pressed={activeProfile?.id === profile.id} onClick={() => setSelectedId(profile.id)} className={"w-full rounded-lg border px-3 py-3 text-left text-sm " + (activeProfile?.id === profile.id ? "border-portal-300 bg-portal-50 font-semibold text-portal-950" : "border-slate-200 text-slate-700")}>{profile.name || t("unnamedProfile")}</button>)}
          </div>
          <button type="button" className={button + " w-full"} disabled={config.profiles.length >= 128} onClick={() => {
            const profile: TargetProfile = { id: crypto.randomUUID(), name: "", description: "", requirements: [], expectedLevel: null };
            update({ ...config, profiles: [...config.profiles, profile] }); setSelectedId(profile.id);
          }}>{t("addProfile")}</button>
        </aside>
        {activeProfile && <div className="min-w-0 space-y-4">
          <label className="block text-sm font-medium text-slate-700">{t("profileName")}<input className={inputClass} maxLength={200} value={activeProfile.name} onChange={event => updateProfile({ ...activeProfile, name: event.target.value })} /></label>
          <label className="block text-sm font-medium text-slate-700">{t("description")}<textarea className={inputClass} rows={2} maxLength={4000} value={activeProfile.description ?? ""} onChange={event => updateProfile({ ...activeProfile, description: event.target.value })} /></label>
          <label className="block text-sm font-medium text-slate-700">{t("expectedOverallLevel")}<select className={inputClass} value={activeProfile.expectedLevel ?? ""} onChange={event => updateProfile({ ...activeProfile, expectedLevel: event.target.value === "" ? null : Number(event.target.value) })}>
            <option value="">{t("noOverallTarget")}</option>
            {activeProfile.expectedLevel != null && !document.levels.some(level => level.number === activeProfile.expectedLevel) && <option value={activeProfile.expectedLevel}>{t("removedLevelChoose")}</option>}
            {document.levels.map(level => <option key={level.number} value={level.number}>{level.number} — {level.name || t("unnamedLevel")}</option>)}
          </select></label>
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-950">{t("minimumScores")}</h3>
            {activeProfile.requirements.length === 0 && <p className="text-sm text-slate-500">{t("noMinima")}</p>}
            {activeProfile.requirements.map((requirement, index) => {
              const reference = JSON.stringify([requirement.elementType, requirement.dimensionCode, requirement.moduleCode]);
              const choices = document.dimensions.flatMap(dimension => [
                { value: JSON.stringify(["dimension", dimension.code, null]), label: dimension.name || dimension.code },
                ...dimension.modules.filter(item => item.visible !== false).map(item => ({ value: JSON.stringify(["module", dimension.code, item.code]), label: (dimension.name || dimension.code) + " / " + (item.name || item.code) })),
              ]);
              const change = (next: TargetProfileRequirement) => updateProfile({ ...activeProfile, requirements: activeProfile.requirements.map((item, position) => position === index ? next : item) });
              return <div key={index} className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-[minmax(0,1fr)_8rem_auto]">
                <label className="min-w-0 text-xs font-medium text-slate-600">{t("dimensionOrModule")}<select className={inputClass} value={reference} onChange={event => {
                  const [elementType, dimensionCode, moduleCode] = JSON.parse(event.target.value) as [TargetProfileRequirement["elementType"], string, string | null];
                  change({ ...requirement, elementType, dimensionCode, moduleCode });
                }}>
                  {!choices.some(choice => choice.value === reference) && <option value={reference}>{t("missingTargetChoose")}</option>}
                  {choices.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
                </select></label>
                <label className="text-xs font-medium text-slate-600">{t("minimumPercent")}<input type="number" min={0} max={100} step={0.1} className={inputClass} value={Number.isFinite(requirement.minimumScore) ? Math.round(requirement.minimumScore * 1000) / 10 : ""} onChange={event => change({ ...requirement, minimumScore: event.target.valueAsNumber / 100 })} /></label>
                <button type="button" aria-label={t("removeMinimumLabel", { number: index + 1 })} className={button + " self-end"} onClick={() => updateProfile({ ...activeProfile, requirements: activeProfile.requirements.filter((_, position) => position !== index) })}>{t("remove")}</button>
              </div>;
            })}
            <button type="button" className={button} disabled={!document.dimensions.length || activeProfile.requirements.length >= 2048} onClick={() => {
              const candidates = document.dimensions.flatMap(dimension => [
                { elementType: "dimension" as const, dimensionCode: dimension.code, moduleCode: null, minimumScore: 0 },
                ...dimension.modules.filter(item => item.visible !== false).map(item => ({ elementType: "module" as const, dimensionCode: dimension.code, moduleCode: item.code, minimumScore: 0 })),
              ]);
              const target = candidates.find(candidate => !activeProfile.requirements.some(item => item.elementType === candidate.elementType && item.dimensionCode === candidate.dimensionCode && item.moduleCode === candidate.moduleCode));
              if (target) updateProfile({ ...activeProfile, requirements: [...activeProfile.requirements, target] });
            }}>{t("addMinimum")}</button>
          </div>
          <button type="button" className={button + " text-red-700"} onClick={() => {
            if (window.confirm(t("deleteProfileConfirm"))) update({ ...config, profiles: config.profiles.filter(profile => profile.id !== activeProfile.id) });
          }}>{t("deleteProfile")}</button>
        </div>}
      </div>
    </Panel>
    <Panel title={t("profilingTree")} description={t("profilingTreeHelp")}>
      <label className="block max-w-xl text-sm font-medium text-slate-700">{t("firstProfilingQuestion")}<select className={inputClass} value={config.rootQuestionId} onChange={event => update({ ...config, rootQuestionId: event.target.value })}>
        {!config.questions.some(item => item.id === config.rootQuestionId) && <option value={config.rootQuestionId}>{t("selectFirstQuestion")}</option>}
        {config.questions.map((item, index) => <option key={item.id} value={item.id}>{index + 1}. {item.text || t("untitledQuestion")}</option>)}
      </select></label>
      <div className="mt-5 overflow-x-auto rounded-xl border border-portal-100 bg-portal-50/40 p-4" aria-label={t("profilingTreeOverview")}>
        <ProfilingTree config={config} questionId={config.rootQuestionId} visited={[]} />
      </div>
      <div className="mt-5 space-y-4">
        {config.questions.map((item, index) => <div key={item.id} id={"profiling-question-" + item.id} className="scroll-mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3"><h3 className="font-semibold text-slate-950">{t("profilingQuestionHeading", { number: index + 1, start: item.id === config.rootQuestionId ? "yes" : "no" })}</h3>
            <button type="button" className={button} onClick={() => {
              if (window.confirm(t("deleteProfilingQuestionConfirm"))) update({ ...config, questions: config.questions.filter(candidate => candidate.id !== item.id) });
            }}>{t("deleteProfilingQuestion")}</button>
          </div>
          <label className="mt-3 block text-sm font-medium text-slate-700">{t("questionText")}<input maxLength={1000} className={inputClass} value={item.text} onChange={event => updateQuestion({ ...item, text: event.target.value })} /></label>
          <div className="mt-3 space-y-3">
            {item.options.map((answer, position) => {
              const value = answer.destination.type + (answer.destination.id ? ":" + answer.destination.id : "");
              const destinations = [{ value: "none", label: t("noTargetProfile") },
                ...config.profiles.map(profile => ({ value: "profile:" + profile.id, label: t("profileDestination", { name: profile.name || t("unnamedProfile") }) })),
                ...config.questions.filter(candidate => candidate.id !== item.id).map(candidate => ({ value: "question:" + candidate.id, label: t("questionDestination", { number: config.questions.indexOf(candidate) + 1, text: candidate.text || t("untitledQuestion") }) })),
              ];
              const change = (next: typeof answer) => updateQuestion({ ...item, options: item.options.map((candidate, offset) => offset === position ? next : candidate) });
              return <div key={answer.id} className="grid gap-3 rounded-lg bg-white p-3 sm:grid-cols-[1fr_1.2fr_auto]">
                <label className="min-w-0 text-xs font-medium text-slate-600">{t("profilingAnswer", { number: position + 1 })}<input maxLength={200} className={inputClass} value={answer.label} onChange={event => change({ ...answer, label: event.target.value })} /></label>
                <label className="min-w-0 text-xs font-medium text-slate-600">{t("thenGoTo")}<select className={inputClass} value={value} onChange={event => {
                  const [type, id] = event.target.value.split(":");
                  change({ ...answer, destination: { type: type as typeof answer.destination.type, id: id ?? null } });
                }}>{!destinations.some(destination => destination.value === value) && <option value={value}>{t("missingDestinationChoose")}</option>}{destinations.map(destination => <option key={destination.value} value={destination.value}>{destination.label}</option>)}</select></label>
                <button type="button" className={button + " self-end"} aria-label={t("removeProfilingAnswer", { answer: position + 1, question: index + 1 })} disabled={item.options.length <= 2} onClick={() => updateQuestion({ ...item, options: item.options.filter(candidate => candidate.id !== answer.id) })}>{t("remove")}</button>
              </div>;
            })}
          </div>
          <button type="button" className={button + " mt-3"} disabled={item.options.length >= 32} onClick={() => updateQuestion({ ...item, options: [...item.options, option()] })}>{t("addProfilingAnswer")}</button>
        </div>)}
      </div>
      <button type="button" className={button + " mt-4"} disabled={config.questions.length >= 128} onClick={() => update({ ...config, questions: [...config.questions, question()] })}>{t("addProfilingQuestion")}</button>
    </Panel>
    <Panel title={t("tryProfiling")} description={t("tryProfilingHelp")}>
      <div className="space-y-4">
        {profilingPath(config, previewAnswers).questions.map(item => <fieldset key={item.id} className="rounded-lg border border-slate-200 p-4"><legend className="px-1 text-sm font-semibold text-slate-900">{item.text || t("untitledQuestion")}</legend><div className="flex flex-wrap gap-3">{item.options.map(answer => <label key={answer.id} className="inline-flex items-center gap-2 text-sm text-slate-700"><input type="radio" name={"preview-" + item.id} checked={previewAnswers[item.id] === answer.id} onChange={() => setPreviewAnswers(profilingPath(config, { ...previewAnswers, [item.id]: answer.id }).selection.answers)} />{answer.label || t("unnamedAnswer")}</label>)}</div></fieldset>)}
        {profilingPath(config, previewAnswers).selection.complete && <p role="status" className="rounded-lg bg-portal-50 p-4 text-sm font-semibold text-portal-950">{profilingPath(config, previewAnswers).selection.profileName || t("noProfileApplies")}</p>}
        <button type="button" className={button} onClick={() => setPreviewAnswers({})}>{t("resetProfilingPreview")}</button>
      </div>
    </Panel>
  </div>;
}

function ProfilingTree({ config, questionId, visited }: { config: TargetProfileConfiguration; questionId: string; visited: string[] }) {
  const t = useTranslations("editor");
  const current = config.questions.find(item => item.id === questionId);
  if (!current || visited.includes(questionId)) return <p className="text-sm text-rose-700">{t("profilingTreeBroken")}</p>;
  if (visited.length > 16) return <a className="text-sm text-portal-700 underline" href={"#profiling-question-" + questionId}>{t("continueProfiling", { text: current.text || t("untitledQuestion") })}</a>;
  return <div className="min-w-0 text-sm">
    <a className="inline-block max-w-lg rounded-lg border border-portal-200 bg-white px-3 py-2 font-semibold text-portal-950 hover:underline" href={"#profiling-question-" + current.id}>{current.text || t("untitledQuestion")}</a>
    <ul className="ml-3 mt-2 space-y-3 border-l-2 border-portal-200 pl-4">
      {current.options.map(answer => <li key={answer.id}>
        <p className="mb-1 text-xs font-medium text-slate-600">{answer.label || t("unnamedAnswer")} →</p>
        {answer.destination.type === "question" ? <ProfilingTree config={config} questionId={answer.destination.id ?? ""} visited={[...visited, questionId]} /> : <span className={"inline-block rounded-lg border px-3 py-2 " + (answer.destination.type === "profile" ? "border-emerald-200 bg-emerald-50 text-emerald-950" : "border-slate-200 bg-white text-slate-600")}>{answer.destination.type === "profile" ? config.profiles.find(profile => profile.id === answer.destination.id)?.name || t("missingProfile") : t("noTargetProfile")}</span>}
      </li>)}
    </ul>
  </div>;
}
