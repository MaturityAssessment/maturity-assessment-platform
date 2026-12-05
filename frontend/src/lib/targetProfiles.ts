import type { AssessmentProfiling, MaturityModelEditorDocument, ProfilingQuestion, TargetProfileConfiguration, TargetProfileStatus } from "../api/types.ts";

export const reportTargetStatusLabel = (status: TargetProfileStatus) => ({ MET: "Met", NOT_MET: "Not met", NOT_EVALUATED: "Not evaluated" })[status];
export function reportTargetReasonLabel(reason: string | null | undefined): string {
  return ({ NO_PROFILE: "No target profile applies to this assessment.", PROFILING_INCOMPLETE: "Profiling was not completed.", PROFILE_UNAVAILABLE: "The selected profile is unavailable.", NO_REQUIREMENTS: "This profile has no requirements to compare.", SCORES_UNAVAILABLE: "Some required scores are unavailable or need review.", SCORE_UNAVAILABLE: "Score unavailable", REVIEW_REQUIRED: "Score needs review", PENDING_EVALUATION: "Comparison is available after evaluation." } as Record<string, string>)[reason ?? ""] ?? "";
}

/** Only answers on the active path survive an upstream change. No scored answers are touched. */
export function profilingPath(config: TargetProfileConfiguration, answers: Record<string, string>) {
  const questions: ProfilingQuestion[] = [];
  const retained: Record<string, string> = {};
  let id = config.rootQuestionId;
  const seen = new Set<string>();
  while (!seen.has(id)) {
    seen.add(id);
    const question = config.questions.find(item => item.id === id);
    if (!question) break;
    questions.push(question);
    const option = question.options.find(item => item.id === answers[id]);
    if (!option) break;
    retained[id] = option.id;
    if (option.destination.type === "question") { id = option.destination.id ?? ""; continue; }
    const profile = option.destination.type === "profile" ? config.profiles.find(item => item.id === option.destination.id) : null;
    const complete = option.destination.type === "none" || Boolean(profile);
    return { questions, selection: { complete, answers: retained, profileId: profile?.id ?? null, profileName: profile?.name ?? null } satisfies AssessmentProfiling };
  }
  return { questions, selection: { complete: false, answers: retained, profileId: null, profileName: null } satisfies AssessmentProfiling };
}

export type TargetProfileTranslator = (
  key: "profileVersionInvalid"
    | "profileCountInvalid"
    | "profilingQuestionCountInvalid"
    | "profileIdsInvalid"
    | "profileNameInvalid"
    | "profileDescriptionInvalid"
    | "profileLevelInvalid"
    | "profileNoTargets"
    | "profileRequirementCountInvalid"
    | "profileTargetInvalid"
    | "profileMinimumInvalid"
    | "profileDuplicateTarget"
    | "profilingQuestionIdsInvalid"
    | "profilingQuestionTextInvalid"
    | "profilingOptionCountInvalid"
    | "profilingOptionIdsInvalid"
    | "profilingOptionLabelInvalid"
    | "profilingRootInvalid"
    | "profilingMissingQuestion"
    | "profilingMultipleParents"
    | "profilingMissingProfile"
    | "profilingDestinationInvalid"
    | "profilingRootHasParent"
    | "profilingCycle"
    | "profilingDisconnected"
    | "profileNotLinked"
    | "profileFallback"
    | "noTargetProfiles"
    | "missingQuestion"
    | "removedLevel"
    | "targetMinimumSummary"
    | "targetLevelSummary"
    | "profilingStartSummary"
    | "unnamedProfile"
    | "untitledQuestion"
    | "missingProfile",
  values?: Record<string, string | number>
) => string;

export function targetProfileIssues(document: MaturityModelEditorDocument, t: TargetProfileTranslator): Array<{ severity: "error" | "warning"; message: string }> {
  const config = document.targetProfiles;
  if (!config) return [];
  const issues: Array<{ severity: "error" | "warning"; message: string }> = [];
  const error = (message: string) => issues.push({ severity: "error", message });
  const text = (value: string | null | undefined, max: number) => Boolean(value?.trim()) && value!.length <= max;
  const identity = (value: string) => /^[A-Za-z0-9_-]{1,80}$/.test(value);
  if (config.version !== 1) error(t("profileVersionInvalid"));
  if (!config.profiles.length || config.profiles.length > 128) error(t("profileCountInvalid"));
  if (!config.questions.length || config.questions.length > 128) error(t("profilingQuestionCountInvalid"));
  const questionIds = new Set<string>(), profileIds = new Set<string>();
  for (const profile of config.profiles) {
    if (!identity(profile.id) || profileIds.has(profile.id)) error(t("profileIdsInvalid"));
    profileIds.add(profile.id);
    if (!text(profile.name, 200)) error(t("profileNameInvalid"));
    if ((profile.description?.length ?? 0) > 4000) error(t("profileDescriptionInvalid"));
    if (profile.expectedLevel != null && !document.levels.some(level => level.number === profile.expectedLevel)) error(t("profileLevelInvalid", { name: profile.name || t("profileFallback") }));
    if (!profile.requirements.length && profile.expectedLevel == null) issues.push({ severity: "warning", message: t("profileNoTargets", { name: profile.name || t("profileFallback") }) });
    if (profile.requirements.length > 2048) error(t("profileRequirementCountInvalid"));
    const targets = new Set<string>();
    for (const requirement of profile.requirements) {
      const dimension = document.dimensions.find(item => item.code.toLowerCase() === requirement.dimensionCode.toLowerCase());
      const moduleItem = dimension?.modules.find(item => item.code.toLowerCase() === requirement.moduleCode?.toLowerCase());
      if (!dimension || (requirement.elementType === "module" && (!moduleItem || moduleItem.visible === false)) || (requirement.elementType === "dimension" && requirement.moduleCode != null)) error(t("profileTargetInvalid", { name: profile.name || t("profileFallback") }));
      if (!Number.isFinite(requirement.minimumScore) || requirement.minimumScore < 0 || requirement.minimumScore > 1) error(t("profileMinimumInvalid"));
      const key = [requirement.elementType, requirement.dimensionCode, requirement.moduleCode ?? ""].join("/").toLowerCase();
      if (targets.has(key)) error(t("profileDuplicateTarget"));
      targets.add(key);
    }
  }
  for (const question of config.questions) {
    if (!identity(question.id) || questionIds.has(question.id)) error(t("profilingQuestionIdsInvalid"));
    questionIds.add(question.id);
    if (!text(question.text, 1000)) error(t("profilingQuestionTextInvalid"));
    if (question.options.length < 2 || question.options.length > 32) error(t("profilingOptionCountInvalid"));
    const options = new Set<string>();
    for (const option of question.options) {
      if (!identity(option.id) || options.has(option.id)) error(t("profilingOptionIdsInvalid"));
      options.add(option.id);
      if (!text(option.label, 200)) error(t("profilingOptionLabelInvalid"));
    }
  }
  if (!questionIds.has(config.rootQuestionId)) error(t("profilingRootInvalid"));
  const incoming = new Set<string>();
  for (const question of config.questions) for (const option of question.options) {
    const destination = option.destination;
    if (destination.type === "question") {
      if (!questionIds.has(destination.id ?? "")) error(t("profilingMissingQuestion"));
      if (incoming.has(destination.id ?? "")) error(t("profilingMultipleParents"));
      incoming.add(destination.id ?? "");
    } else if (destination.type === "profile") {
      if (!profileIds.has(destination.id ?? "")) error(t("profilingMissingProfile"));
    } else if (destination.type !== "none" || destination.id != null) error(t("profilingDestinationInvalid"));
  }
  if (incoming.has(config.rootQuestionId)) error(t("profilingRootHasParent"));
  const visited = new Set<string>();
  const walk = (id: string, stack: Set<string>) => {
    if (stack.has(id)) { error(t("profilingCycle")); return; }
    if (visited.has(id)) return;
    visited.add(id);
    const next = new Set([...stack, id]);
    config.questions.find(item => item.id === id)?.options.forEach(option => {
      if (option.destination.type === "question" && questionIds.has(option.destination.id ?? "")) walk(option.destination.id!, next);
    });
  };
  if (questionIds.has(config.rootQuestionId)) walk(config.rootQuestionId, new Set());
  if (visited.size !== questionIds.size) error(t("profilingDisconnected"));
  for (const profile of config.profiles) {
    if (!config.questions.some(question => question.options.some(option => option.destination.type === "profile" && option.destination.id === profile.id))) {
      issues.push({ severity: "warning", message: t("profileNotLinked", { name: profile.name || t("profileFallback") }) });
    }
  }
  return issues;
}

/** Follow item identities through code changes and swaps. Keep deletions visibly broken. */
export function repairTargetReferences(before: MaturityModelEditorDocument, after: MaturityModelEditorDocument): MaturityModelEditorDocument {
  if (!after.targetProfiles || JSON.stringify(before.targetProfiles) !== JSON.stringify(after.targetProfiles)) return after;
  const profiles = after.targetProfiles.profiles.map(profile => ({ ...profile, requirements: profile.requirements.map(target => {
    const original = before.dimensions.find(item => item.code.toLowerCase() === target.dimensionCode.toLowerCase());
    if (!original) return target;
    const dimension = after.dimensions.find(item => item.clientKey === original.clientKey);
    const originalModule = original.modules.find(item => item.code.toLowerCase() === target.moduleCode?.toLowerCase());
    const moduleItem = originalModule && dimension?.modules.find(item => item.clientKey === originalModule.clientKey);
    return { ...target, dimensionCode: dimension?.code ?? "missing_" + original.clientKey, moduleCode: originalModule ? moduleItem?.code ?? "missing_" + originalModule.clientKey : target.moduleCode };
  }) }));
  return { ...after, targetProfiles: { ...after.targetProfiles, profiles } };
}

export function targetProfilesForComparison(document: MaturityModelEditorDocument) {
  if (!document.targetProfiles) return null;
  return { ...document.targetProfiles, profiles: document.targetProfiles.profiles.map(profile => ({ ...profile, requirements: profile.requirements.map(target => {
    const dimension = document.dimensions.find(item => item.code.toLowerCase() === target.dimensionCode.toLowerCase());
    return { ...target, dimensionCode: dimension?.clientKey ?? target.dimensionCode, moduleCode: dimension?.modules.find(item => item.code.toLowerCase() === target.moduleCode?.toLowerCase())?.clientKey ?? target.moduleCode };
  }) })) };
}

export function describeTargetProfiles(document: MaturityModelEditorDocument, t: TargetProfileTranslator, number: (value: number) => string): string {
  const config = document.targetProfiles;
  if (!config) return t("noTargetProfiles");
  return [
    ...config.profiles.map(profile => [
      profile.name || t("unnamedProfile"), profile.description,
      ...profile.requirements.map(target => {
        const dimension = document.dimensions.find(item => item.code.toLowerCase() === target.dimensionCode.toLowerCase());
        const moduleItem = dimension?.modules.find(item => item.code.toLowerCase() === target.moduleCode?.toLowerCase());
        return t("targetMinimumSummary", { name: (dimension?.name || target.dimensionCode) + (target.elementType === "module" ? " / " + (moduleItem?.name || target.moduleCode) : ""), score: number(Math.round(target.minimumScore * 1000) / 10) });
      }),
      profile.expectedLevel == null ? null : t("targetLevelSummary", { name: document.levels.find(level => level.number === profile.expectedLevel)?.name || t("removedLevel") }),
    ].filter(Boolean).join(" · ")),
    ...config.questions.map(question => (question.id === config.rootQuestionId ? t("profilingStartSummary", { text: question.text || t("untitledQuestion") }) : question.text || t("untitledQuestion")) + " — " + question.options.map(option => option.label + " → " + (option.destination.type === "none" ? t("noTargetProfiles") : option.destination.type === "profile" ? config.profiles.find(profile => profile.id === option.destination.id)?.name || t("missingProfile") : config.questions.find(item => item.id === option.destination.id)?.text || t("missingQuestion"))).join("; ")),
  ].join("\n");
}

type TargetResultTranslator = (key:
  | "targetMet" | "targetNotMet" | "targetNotEvaluated"
  | "targetNoProfile" | "targetProfilingIncomplete" | "targetUnavailable"
  | "targetNoRequirements" | "targetScoresUnavailable" | "targetScoreUnavailable"
  | "targetReviewRequired" | "targetPending"
) => string;

export function targetStatusLabel(ta: TargetResultTranslator, status: TargetProfileStatus) {
  return ta(({ MET: "targetMet", NOT_MET: "targetNotMet", NOT_EVALUATED: "targetNotEvaluated" } as const)[status]);
}
export function targetReasonLabel(ta: TargetResultTranslator, reason: string | null | undefined) {
  const keys = { NO_PROFILE: "targetNoProfile", PROFILING_INCOMPLETE: "targetProfilingIncomplete", PROFILE_UNAVAILABLE: "targetUnavailable", NO_REQUIREMENTS: "targetNoRequirements", SCORES_UNAVAILABLE: "targetScoresUnavailable", SCORE_UNAVAILABLE: "targetScoreUnavailable", REVIEW_REQUIRED: "targetReviewRequired", PENDING_EVALUATION: "targetPending" } as const;
  return reason && Object.hasOwn(keys, reason) ? ta(keys[reason as keyof typeof keys]) : "";
}
