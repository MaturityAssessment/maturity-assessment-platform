import type { AssessmentResponse, UserDTO } from "@/api/types";
import type { AssessmentTranslator } from "@/app/assessment/assessmentMessages";
import type { CollaborationPerson, CollaborationState, ModuleContributor } from "./sharedAssessments";

export type TeamModule = {
  moduleId: number;
  name: string;
  dimensionName: string;
  /** People assigned to the module who still have reading access. */
  assignees: CollaborationPerson[];
  /** Assigned people who lost reading access; saving the module's assignees drops them. */
  inactiveAssignees: CollaborationPerson[];
  contributors: ModuleContributor[];
  historicalAttributionIncomplete: boolean;
  answeredPractices: number;
  totalPractices: number;
  /** Name of someone editing one of this module's practices right now. */
  activeEditorName?: string;
};

type ModuleInput = { moduleId: number; name: string; dimensionName: string; practiceIds: number[]; answeredPractices: number };

/**
 * Combines the model's modules with collaboration state into Team tab rows.
 * Only managers receive the member list; for everyone else every assignee counts as active.
 */
export function buildTeamModules(modules: ModuleInput[], state: CollaborationState | null, manager = true): TeamModule[] {
  const eligible = new Set(manager ? state?.eligiblePeople.map(person => person.id)
    : state?.assignments.flatMap(assignment => assignment.people.map(person => person.id)));
  return modules.map(module => {
    const people = state?.assignments.find(assignment => assignment.moduleId === module.moduleId)?.people ?? [];
    const editors = state?.practices.filter(practice => module.practiceIds.includes(practice.practiceId));
    const contributions = state?.contributors?.find(item => item.moduleId === module.moduleId);
    return {
      moduleId: module.moduleId, name: module.name, dimensionName: module.dimensionName,
      assignees: people.filter(person => eligible.has(person.id)),
      inactiveAssignees: people.filter(person => !eligible.has(person.id)),
      contributors: contributions?.people ?? [],
      historicalAttributionIncomplete: contributions?.historicalAttributionIncomplete ?? false,
      answeredPractices: module.answeredPractices, totalPractices: module.practiceIds.length,
      activeEditorName: editors?.length ? [...new Set(editors.map(editor => editor.editorName))].join(", ") : undefined,
    };
  });
}

/** Saved history supplies open-mode filters; current grants and assignments do not. */
export function contributorPeople(modules: TeamModule[]): ModuleContributor[] {
  return [...new Map(modules.flatMap(module => module.contributors).map(person => [person.userId, person])).values()];
}
export function contributedModules(modules: TeamModule[], userId: number | null): TeamModule[] {
  return userId === null ? modules : modules.filter(module => module.contributors.some(person => person.userId === userId));
}

/** Team members a viewer can see: managers get everyone with access, others only people with modules. */
export function teamPeople(state: CollaborationState | null, manager: boolean): CollaborationPerson[] {
  if (!state) return [];
  if (manager) return state.eligiblePeople;
  const people = new Map<number, CollaborationPerson>();
  for (const assignment of state.assignments) for (const person of assignment.people) people.set(person.id, person);
  return [...people.values()];
}

/** Number of modules each person can edit. */
export function moduleCounts(modules: TeamModule[]) {
  const counts = new Map<number, number>();
  for (const row of modules) for (const person of row.assignees) counts.set(person.id, (counts.get(person.id) ?? 0) + 1);
  return counts;
}

/** null means no filter; an empty array means no matches. */
export type PeopleSelection = readonly number[] | null;
export function visiblePeople(people: CollaborationPerson[], selected: PeopleSelection) {
  return selected === null ? people : people.filter(person => selected.includes(person.id));
}

/**
 * "Only people with modules" edits the selection: it drops selected people without modules,
 * or, when no filter is applied, selects everyone who has at least one.
 */
export function keepPeopleWithModules(people: CollaborationPerson[], selected: PeopleSelection, counts: Map<number, number>) {
  return visiblePeople(people, selected).filter(person => (counts.get(person.id) ?? 0) > 0).map(person => person.id);
}

/** Modules shown in the list view: all of them, or those with a selected assignee. */
export function visibleModules(modules: TeamModule[], selected: PeopleSelection) {
  return selected === null ? modules : modules.filter(module => module.assignees.some(person => selected.includes(person.id)));
}

/** The viewer first, then people with the most modules, for the quick avatar filter. */
export function rankPeople(people: CollaborationPerson[], counts: Map<number, number>, viewerId?: number) {
  return [...people].sort((a, b) => Number(b.id === viewerId) - Number(a.id === viewerId)
    || (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || personLabel(a).localeCompare(personLabel(b)));
}

export function searchPeople(people: CollaborationPerson[], query: string) {
  const text = query.trim().toLowerCase();
  if (!text) return people;
  return people.filter(person => `${person.name} ${person.email} ${person.organizationName}`.toLowerCase().includes(text));
}

export function groupByOrganization(ta: AssessmentTranslator, people: CollaborationPerson[]) {
  const groups = new Map<string, CollaborationPerson[]>();
  for (const person of people) {
    const key = person.organizationName || "";
    groups.set(key, [...(groups.get(key) ?? []), person]);
  }
  return [...groups].map(([key, members]) => ({ key, organization: key || ta("individuallyInvited"), members }));
}

export function personLabel(person: Pick<CollaborationPerson, "name" | "email">) {
  return person.name || person.email;
}

export function initials(person: Pick<CollaborationPerson, "name" | "email">) {
  const words = (person.name || person.email.split("@")[0]).split(/[\s._-]+/)
    .map(word => word.replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? "?").slice(0, 2)).toUpperCase();
}

/** Shared drafts can change until the campaign deadline; returned corrections stay editable. */
export function isSharedWorkEditable(assessment: Pick<AssessmentResponse, "status" | "campaignEndsAt">, now = Date.now()) {
  return assessment.status === "CHANGES_REQUESTED"
    || assessment.status === "DRAFT" && (!assessment.campaignEndsAt || Date.parse(assessment.campaignEndsAt) > now);
}
