import { useTranslations } from "next-intl";
import { useState } from "react";
import { ArrowRight, FlaskConical, Plus, RotateCcw, Target, Trash2, X } from "lucide-react";
import type { MaturityModelEditorDocument, ProfilingQuestion, TargetProfile, TargetProfileConfiguration, TargetProfileRequirement } from "@/api/types";
import { profilingPath, targetProfileIssues } from "@/lib/targetProfiles";
import { cn } from "@/lib/utils";
import { Card, inputClass, secondaryButtonClass } from "../components/FormFields";

const option = (label = "") => ({ id: crypto.randomUUID(), label, destination: { type: "none" as const, id: null } });
const question = (): ProfilingQuestion => ({ id: crypto.randomUUID(), text: "", options: [option(), option()] });
const MAX_PROFILES = 128;
const MAX_QUESTIONS = 128;
const MIN_ANSWERS = 2;
const MAX_ANSWERS = 32;
const MAX_REQUIREMENTS = 2048;
const field = `${inputClass} mt-0`;
const linkButton = "inline-flex h-8 items-center gap-1.5 rounded-lg px-1.5 text-[13px] font-semibold text-portal-700 hover:bg-portal-50 disabled:cursor-not-allowed disabled:opacity-50";
const iconButton = "grid size-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30 disabled:hover:bg-transparent";
const smallLabel = "block text-xs font-semibold text-slate-600";

/** Profiles, how people get one, and a way to try the questions, as approved in F4. */
export default function TargetProfilesStep({ document, onChange }: {
  document: MaturityModelEditorDocument;
  onChange: (document: MaturityModelEditorDocument) => void;
}) {
  const t = useTranslations("editor");
  const config = document.targetProfiles;
  const update = (next: TargetProfileConfiguration | null) => onChange({ ...document, targetProfiles: next });
  const updateProfile = (profile: TargetProfile) => config && update({ ...config, profiles: config.profiles.map(item => item.id === profile.id ? profile : item) });
  const updateQuestion = (next: ProfilingQuestion) => config && update({ ...config, questions: config.questions.map(item => item.id === next.id ? next : item) });
  const issues = targetProfileIssues(document, t);

  if (!config) return (
    <div className="mx-auto max-w-3xl">
      <h1 className="sr-only">{t("profilesStep")}</h1>
      <Card title={t("profilesStep")} description={t("profilesIntro")}>
        <p className="text-sm leading-6 text-slate-600">{t("profilesHelp")}</p>
        <button type="button" className={`${secondaryButtonClass} mt-5 h-10`} onClick={() => {
          const profile: TargetProfile = { id: crypto.randomUUID(), name: t("profileDefaultName"), description: "", requirements: [], expectedLevel: null };
          const first = question();
          first.text = t("profilingDefaultQuestion");
          first.options[0].label = t("profilingDefaultYes");
          first.options[0].destination = { type: "profile", id: profile.id };
          first.options[1].label = t("profilingDefaultNo");
          update({ version: 1, rootQuestionId: first.id, questions: [first], profiles: [profile] });
        }}><Plus className="size-4" aria-hidden="true" />{t("addTargetProfiles")}</button>
      </Card>
    </div>
  );

  const rootMissing = !config.questions.some(item => item.id === config.rootQuestionId);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <h1 className="sr-only">{t("profilesStep")}</h1>
      {issues.length > 0 && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4" role="status">
        <p className="font-semibold text-amber-950">{t("reviewProfiling")}</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900">{Array.from(new Set(issues.map(issue => issue.message))).map(message => <li key={message}>{message}</li>)}</ul>
      </div>}

      <section aria-labelledby="profiles-heading">
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <h2 id="profiles-heading" className="text-[17px] font-semibold text-slate-900">{t("profilesHeading")}</h2>
            <p className="mt-1 max-w-3xl text-[13px] leading-5 text-slate-600">{t("profilesRoutingHelp")} {t("profileRequirementsHelp")}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button type="button" className={secondaryButtonClass} onClick={() => {
              if (window.confirm(t("removeProfilingConfirm"))) update(null);
            }}>{t("removeProfiling")}</button>
            <button type="button" className={secondaryButtonClass} disabled={config.profiles.length >= MAX_PROFILES} onClick={() => {
              const profile: TargetProfile = { id: crypto.randomUUID(), name: "", description: "", requirements: [], expectedLevel: null };
              update({ ...config, profiles: [...config.profiles, profile] });
              window.setTimeout(() => window.document.getElementById(`profile-${profile.id}-name`)?.focus(), 0);
            }}><Plus className="size-4" aria-hidden="true" />{t("addProfile")}</button>
          </div>
        </div>
        {config.profiles.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-600">{t("noProfilesYet")}</p>
        ) : (
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,22rem),1fr))]">
            {config.profiles.map(profile => (
              <ProfileCard
                key={profile.id}
                profile={profile}
                document={document}
                onChange={updateProfile}
                onDelete={() => {
                  if (window.confirm(t("deleteProfileConfirm"))) update({ ...config, profiles: config.profiles.filter(item => item.id !== profile.id) });
                }}
              />
            ))}
          </div>
        )}
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <Card title={t("howProfilesWork")} description={t("profilingTreeHelp")}>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-4" aria-label={t("profilingTreeOverview")} role="group">
            <ProfilingTree config={config} questionId={config.rootQuestionId} visited={[]} />
          </div>
          {rootMissing && <p role="alert" className="mt-3 text-sm font-medium text-red-700">{t("firstQuestionMissing")}</p>}
          <div className="mt-4 space-y-3">
            {config.questions.map((item, index) => (
              <QuestionEditor
                key={item.id}
                item={item}
                index={index}
                config={config}
                onChange={updateQuestion}
                onMakeFirst={() => update({ ...config, rootQuestionId: item.id })}
                onDelete={() => {
                  if (window.confirm(t("deleteProfilingQuestionConfirm"))) update({ ...config, questions: config.questions.filter(candidate => candidate.id !== item.id) });
                }}
              />
            ))}
          </div>
          <button type="button" className={`${linkButton} mt-3`} disabled={config.questions.length >= MAX_QUESTIONS} onClick={() => update({ ...config, questions: [...config.questions, question()] })}>
            <Plus className="size-4" aria-hidden="true" />{t("addProfilingQuestion")}
          </button>
        </Card>
        <TryIt config={config} document={document} />
      </div>
    </div>
  );
}

function ProfileCard({ profile, document, onChange, onDelete }: {
  profile: TargetProfile;
  document: MaturityModelEditorDocument;
  onChange: (profile: TargetProfile) => void;
  onDelete: () => void;
}) {
  const t = useTranslations("editor");
  const name = profile.name || t("unnamedProfile");
  const levelMissing = profile.expectedLevel != null && !document.levels.some(level => level.number === profile.expectedLevel);
  const choices = document.dimensions.flatMap(dimension => [
    { value: JSON.stringify(["dimension", dimension.code, null]), label: dimension.name || dimension.code },
    ...dimension.modules.filter(item => item.visible !== false).map(item => ({ value: JSON.stringify(["module", dimension.code, item.code]), label: (dimension.name || dimension.code) + " / " + (item.name || item.code) })),
  ]);
  const change = (index: number, next: TargetProfileRequirement) => onChange({ ...profile, requirements: profile.requirements.map((item, position) => position === index ? next : item) });
  return (
    <section aria-label={name} className="flex min-w-0 flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <Target className="size-4 shrink-0 text-portal-700" aria-hidden="true" />
        <input id={`profile-${profile.id}-name`} aria-label={t("profileName")} placeholder={t("unnamedProfile")} maxLength={200}
          className={`${field} h-9 font-semibold`} value={profile.name} onChange={event => onChange({ ...profile, name: event.target.value })} />
        <button type="button" className={iconButton} aria-label={t("deleteProfileNamed", { name })} title={t("deleteProfile")} onClick={onDelete}>
          <Trash2 className="size-4" aria-hidden="true" />
        </button>
      </div>
      <label className={smallLabel}>{t("description")}
        <textarea className={`${inputClass} font-normal`} rows={2} maxLength={4000} value={profile.description ?? ""} onChange={event => onChange({ ...profile, description: event.target.value })} />
      </label>
      <label className={smallLabel}>{t("expectedOverallLevel")}
        <select className={cn(inputClass, "font-normal", levelMissing && "border-red-300")} aria-invalid={levelMissing || undefined} value={profile.expectedLevel ?? ""} onChange={event => onChange({ ...profile, expectedLevel: event.target.value === "" ? null : Number(event.target.value) })}>
          <option value="">{t("noOverallTarget")}</option>
          {levelMissing && <option value={profile.expectedLevel!}>{t("removedLevelChoose")}</option>}
          {document.levels.map(level => <option key={level.number} value={level.number}>{level.number} — {level.name || t("unnamedLevel")}</option>)}
        </select>
      </label>
      <div>
        <h3 className={smallLabel}>{t("minimumScores")}</h3>
        {profile.requirements.length === 0 && <p className="mt-1 text-[13px] text-slate-500">{t("noMinima")}</p>}
        <ul className="mt-1 divide-y divide-slate-100">
          {profile.requirements.map((requirement, index) => {
            const reference = JSON.stringify([requirement.elementType, requirement.dimensionCode, requirement.moduleCode]);
            const missing = !choices.some(choice => choice.value === reference);
            return (
              <li key={index} className="grid grid-cols-[minmax(0,1fr)_5.5rem_2rem] items-center gap-2 py-1.5">
                <select aria-label={t("dimensionOrModule")} className={cn(field, "h-9 py-1", missing && "border-red-300")} value={reference} onChange={event => {
                  const [elementType, dimensionCode, moduleCode] = JSON.parse(event.target.value) as [TargetProfileRequirement["elementType"], string, string | null];
                  change(index, { ...requirement, elementType, dimensionCode, moduleCode });
                }}>
                  {missing && <option value={reference}>{t("missingTargetChoose")}</option>}
                  {choices.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
                </select>
                <span className="relative">
                  <input type="number" min={0} max={100} step={0.1} aria-label={t("minimumPercent")}
                    className={`${field} h-9 pr-7 tabular-nums`}
                    value={Number.isFinite(requirement.minimumScore) ? Math.round(requirement.minimumScore * 1000) / 10 : ""}
                    onChange={event => change(index, { ...requirement, minimumScore: event.target.valueAsNumber / 100 })} />
                  <span aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">%</span>
                </span>
                <button type="button" className={iconButton} aria-label={t("removeMinimumLabel", { number: index + 1 })} title={t("remove")}
                  onClick={() => onChange({ ...profile, requirements: profile.requirements.filter((_, position) => position !== index) })}>
                  <X className="size-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className={`${linkButton} mt-1`} disabled={!document.dimensions.length || profile.requirements.length >= MAX_REQUIREMENTS} onClick={() => {
          const candidates = document.dimensions.flatMap(dimension => [
            { elementType: "dimension" as const, dimensionCode: dimension.code, moduleCode: null, minimumScore: 0 },
            ...dimension.modules.filter(item => item.visible !== false).map(item => ({ elementType: "module" as const, dimensionCode: dimension.code, moduleCode: item.code, minimumScore: 0 })),
          ]);
          const target = candidates.find(candidate => !profile.requirements.some(item => item.elementType === candidate.elementType && item.dimensionCode === candidate.dimensionCode && item.moduleCode === candidate.moduleCode));
          if (target) onChange({ ...profile, requirements: [...profile.requirements, target] });
        }}><Plus className="size-4" aria-hidden="true" />{t("addMinimum")}</button>
      </div>
    </section>
  );
}

function QuestionEditor({ item, index, config, onChange, onMakeFirst, onDelete }: {
  item: ProfilingQuestion;
  index: number;
  config: TargetProfileConfiguration;
  onChange: (question: ProfilingQuestion) => void;
  onMakeFirst: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("editor");
  const number = index + 1;
  const destinations = [{ value: "none", label: t("noTargetProfile") },
    ...config.profiles.map(profile => ({ value: "profile:" + profile.id, label: t("profileDestination", { name: profile.name || t("unnamedProfile") }) })),
    ...config.questions.filter(candidate => candidate.id !== item.id).map(candidate => ({ value: "question:" + candidate.id, label: t("questionDestination", { number: config.questions.indexOf(candidate) + 1, text: candidate.text || t("untitledQuestion") }) })),
  ];
  return (
    <div id={"profiling-question-" + item.id} className="scroll-mt-6 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap">
        <QuestionBadge number={number} />
        <input aria-label={t("profilingQuestionText", { number })} placeholder={t("untitledQuestion")} maxLength={1000}
          className={`${field} h-10 min-w-0 flex-1 basis-48 font-semibold`} value={item.text} onChange={event => onChange({ ...item, text: event.target.value })} />
        {item.id === config.rootQuestionId
          ? <span className="shrink-0 rounded-full bg-portal-50 px-2.5 py-0.5 text-xs font-semibold text-portal-800">{t("askedFirst")}</span>
          : <button type="button" className="shrink-0 rounded px-1 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:underline" onClick={onMakeFirst}>{t("makeFirst")}</button>}
        <button type="button" className={iconButton} aria-label={t("deleteProfilingQuestionNumber", { number })} title={t("deleteProfilingQuestion")} onClick={onDelete}>
          <Trash2 className="size-4" aria-hidden="true" />
        </button>
      </div>
      <div aria-hidden="true" className="mt-3 hidden grid-cols-[minmax(0,1fr)_1.5rem_minmax(0,1.15fr)_2rem] gap-2 text-xs text-slate-500 sm:grid">
        <span>{t("answerColumn")}</span><span /><span>{t("leadsToColumn")}</span><span />
      </div>
      <ul className="mt-1 space-y-2 sm:space-y-1">
        {item.options.map((answer, position) => {
          const value = answer.destination.type + (answer.destination.id ? ":" + answer.destination.id : "");
          const missing = !destinations.some(destination => destination.value === value);
          const change = (next: typeof answer) => onChange({ ...item, options: item.options.map((candidate, offset) => offset === position ? next : candidate) });
          return (
            <li key={answer.id} className="grid grid-cols-[minmax(0,1fr)_2rem] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_1.5rem_minmax(0,1.15fr)_2rem]">
              <input aria-label={t("profilingAnswerOf", { question: number, answer: position + 1 })} placeholder={t("unnamedAnswer")} maxLength={200}
                className={`${field} h-9`} value={answer.label} onChange={event => change({ ...answer, label: event.target.value })} />
              <ArrowRight className="hidden size-4 justify-self-center text-slate-400 sm:block" aria-hidden="true" />
              <select aria-label={t("profilingAnswerLeadsTo", { question: number, answer: position + 1 })}
                className={cn(field, "order-last col-span-2 h-9 py-1 font-semibold sm:order-none sm:col-span-1",
                  answer.destination.type === "profile" ? "border-portal-200 bg-portal-50 text-portal-900" : "text-slate-800",
                  missing && "border-red-300 bg-white")}
                value={value} onChange={event => {
                  const [type, id] = event.target.value.split(":");
                  change({ ...answer, destination: { type: type as typeof answer.destination.type, id: id ?? null } });
                }}>
                {missing && <option value={value}>{t("missingDestinationChoose")}</option>}
                {destinations.map(destination => <option key={destination.value} value={destination.value}>{destination.label}</option>)}
              </select>
              <button type="button" className={iconButton} aria-label={t("removeProfilingAnswer", { answer: position + 1, question: number })} title={t("remove")}
                disabled={item.options.length <= MIN_ANSWERS} onClick={() => onChange({ ...item, options: item.options.filter(candidate => candidate.id !== answer.id) })}>
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className={`${linkButton} mt-2`} disabled={item.options.length >= MAX_ANSWERS} onClick={() => onChange({ ...item, options: [...item.options, option()] })}>
        <Plus className="size-4" aria-hidden="true" />{t("addProfilingAnswer")}
      </button>
    </div>
  );
}

function TryIt({ config, document }: { config: TargetProfileConfiguration; document: MaturityModelEditorDocument }) {
  const t = useTranslations("editor");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const path = profilingPath(config, answers);
  const profile = path.selection.profileId ? config.profiles.find(item => item.id === path.selection.profileId) : null;
  return (
    <aside aria-labelledby="try-profiling" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:sticky xl:top-0">
      <h2 id="try-profiling" className="flex items-center gap-2 text-[15px] font-semibold text-slate-900">
        <FlaskConical className="size-4 text-portal-700" aria-hidden="true" />{t("tryProfiling")}
      </h2>
      <p className="mt-1 text-[13px] leading-5 text-slate-600">{t("tryProfilingHelp")}</p>
      <div className="mt-4 space-y-4">
        {path.questions.map(item => (
          <fieldset key={item.id}>
            <legend className="mb-1.5 text-[13px] font-semibold text-slate-900">{item.text || t("untitledQuestion")}</legend>
            <div className="space-y-1.5">
              {item.options.map(answer => {
                const checked = answers[item.id] === answer.id;
                return (
                  <label key={answer.id} className={cn("flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm",
                    checked ? "border-portal-500 bg-portal-50 font-semibold text-portal-950" : "border-slate-200 text-slate-700 hover:bg-slate-50")}>
                    <input type="radio" className="size-4 text-portal-700 focus:ring-portal-400" name={"preview-" + item.id} checked={checked}
                      onChange={() => setAnswers(profilingPath(config, { ...answers, [item.id]: answer.id }).selection.answers)} />
                    {answer.label || t("unnamedAnswer")}
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>
      {path.selection.complete && (
        <div role="status" className="mt-4 rounded-lg border border-portal-200 bg-portal-50 px-3.5 py-3">
          <p className="text-xs font-semibold text-portal-800">{t("tryResult")}</p>
          <p className="mt-0.5 text-[15px] font-bold text-portal-950">{path.selection.profileName || t("noProfileApplies")}</p>
          {profile && <ProfileSummary profile={profile} document={document} />}
        </div>
      )}
      <button type="button" className="mt-3 inline-flex items-center gap-1.5 rounded text-[13px] font-semibold text-slate-600 hover:text-slate-900" onClick={() => setAnswers({})}>
        <RotateCcw className="size-3.5" aria-hidden="true" />{t("resetProfilingPreview")}
      </button>
    </aside>
  );
}

function ProfileSummary({ profile, document }: { profile: TargetProfile; document: MaturityModelEditorDocument }) {
  const t = useTranslations("editor");
  const level = document.levels.find(item => item.number === profile.expectedLevel);
  const target = (requirement: TargetProfileRequirement) => {
    const dimension = document.dimensions.find(item => item.code === requirement.dimensionCode);
    const targetModule = requirement.moduleCode ? dimension?.modules.find(item => item.code === requirement.moduleCode) : null;
    return requirement.moduleCode ? targetModule?.name || requirement.moduleCode : dimension?.name || requirement.dimensionCode;
  };
  return (
    <ul className="mt-1.5 space-y-0.5 text-[13px] text-slate-700">
      <li>{level ? t("tryExpectedLevel", { number: level.number, name: level.name || t("unnamedLevel") }) : t("noOverallTarget")}</li>
      {profile.requirements.map((requirement, index) => (
        <li key={index}>{t("tryMinimum", { target: target(requirement) ?? "", value: Number.isFinite(requirement.minimumScore) ? Math.round(requirement.minimumScore * 1000) / 10 : 0 })}</li>
      ))}
    </ul>
  );
}

function QuestionBadge({ number }: { number: number }) {
  return <span aria-hidden="true" className="grid h-6 min-w-6 shrink-0 place-items-center rounded-md bg-slate-900 px-1 text-[11px] font-bold text-white">Q{number}</span>;
}

function ProfilingTree({ config, questionId, visited }: { config: TargetProfileConfiguration; questionId: string; visited: string[] }) {
  const t = useTranslations("editor");
  const current = config.questions.find(item => item.id === questionId);
  if (!current || visited.includes(questionId)) return <p className="text-sm text-rose-700">{t("profilingTreeBroken")}</p>;
  const number = config.questions.indexOf(current) + 1;
  if (visited.length > 16) return <a className="text-sm text-portal-700 underline" href={"#profiling-question-" + questionId}>{t("continueProfiling", { text: current.text || t("untitledQuestion") })}</a>;
  return <div className="min-w-0 text-sm">
    <a className="inline-flex max-w-lg items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-900 hover:underline" href={"#profiling-question-" + current.id}>
      <QuestionBadge number={number} /><span className="min-w-0">{current.text || t("untitledQuestion")}</span>
    </a>
    <ul className="ml-4 mt-1">
      {current.options.map((answer, index) => {
        const last = index === current.options.length - 1;
        return <li key={answer.id} className="relative pl-6 pt-2">
          <span aria-hidden="true" className={cn("absolute left-0 top-0 border-l-2 border-slate-200", last ? "h-6" : "bottom-0")} />
          <span aria-hidden="true" className="absolute left-0 top-6 w-4 border-t-2 border-slate-200" />
          <div className="flex flex-wrap items-start gap-x-2.5 gap-y-1">
            <span className="whitespace-nowrap pt-1.5 text-[13px] text-slate-700">{answer.label || t("unnamedAnswer")} <span className="text-slate-400">→</span></span>
            {answer.destination.type === "question"
              ? <ProfilingTree config={config} questionId={answer.destination.id ?? ""} visited={[...visited, questionId]} />
              : <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-semibold",
                answer.destination.type === "profile" ? "border-portal-200 bg-portal-50 text-portal-900" : "border-slate-200 bg-white text-slate-600")}>
                {answer.destination.type === "profile" && <Target className="size-3.5" aria-hidden="true" />}
                {answer.destination.type === "profile" ? config.profiles.find(profile => profile.id === answer.destination.id)?.name || t("missingProfile") : t("noTargetProfile")}
              </span>}
          </div>
        </li>;
      })}
    </ul>
  </div>;
}
