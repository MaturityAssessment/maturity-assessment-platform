import type { AssessmentPracticeStep } from "./AssessmentStep";
import type { CollaborationState } from "./sharedAssessments";

/** Width limits of the contents menu, in pixels. */
export const CONTENTS_MIN_WIDTH = 240;
export const CONTENTS_MAX_WIDTH = 480;
export const CONTENTS_DEFAULT_WIDTH = 320;
export const CONTENTS_WIDTH_STEP = 16;
export const CONTENTS_WIDTH_KEY = "assessment.contents.width";
export const CONTENTS_PINNED_KEY = "assessment.contents.pinned";

export function clampContentsWidth(width: number) {
  if (!Number.isFinite(width)) return CONTENTS_DEFAULT_WIDTH;
  return Math.round(Math.min(CONTENTS_MAX_WIDTH, Math.max(CONTENTS_MIN_WIDTH, width)));
}

export function readContentsWidth(value: string | null) {
  return value === null ? CONTENTS_DEFAULT_WIDTH : clampContentsWidth(Number(value));
}

export type AssessmentPresencePerson = { id: number; name: string; where?: string };

/** Teammates editing a practice now, other than the viewer, with the module they are in. */
export function buildAssessmentPresence(
  practices: CollaborationState["practices"] | undefined,
  steps: AssessmentPracticeStep[],
  viewerId: number | undefined
): AssessmentPresencePerson[] {
  const people = new Map<number, AssessmentPresencePerson>();
  for (const practice of practices ?? []) {
    if (practice.editorId === viewerId || people.has(practice.editorId)) continue;
    const where = steps.find(step => step.practice.id === practice.practiceId)?.module.name;
    people.set(practice.editorId, { id: practice.editorId, name: practice.editorName, where });
  }
  return [...people.values()];
}

/** Practice keys a teammate is editing now, with their name. The viewer's own practice is left out. */
export function buildLiveEditors(
  practices: CollaborationState["practices"] | undefined,
  steps: AssessmentPracticeStep[],
  viewerId: number | undefined
): ReadonlyMap<string, string> {
  const editors = new Map<string, string>();
  for (const practice of practices ?? []) {
    if (practice.editorId === viewerId) continue;
    const step = steps.find(item => item.practice.id === practice.practiceId);
    if (step) editors.set(step.key, practice.editorName);
  }
  return editors;
}

export type ModuleAnswerers = { mine: boolean; others: string[] };

/** Who answers a module of a shared assessment: the viewer and anyone else assigned to it. */
export function getModuleAnswerers(
  assignments: CollaborationState["assignments"] | undefined,
  moduleId: number | undefined,
  viewerId: number | undefined,
  assignedToViewer: boolean
): ModuleAnswerers {
  const people = assignments?.find(item => item.moduleId === moduleId)?.people ?? [];
  return {
    mine: assignedToViewer || people.some(person => person.id === viewerId),
    others: people.filter(person => person.id !== viewerId).map(person => person.name),
  };
}

export type ContentsPracticeState = "flagged" | "done" | "live" | "warning" | "started" | "todo" | "locked";

/** The status a practice row shows in the contents menu. Being the open practice is shown separately. */
export function getContentsPracticeState(practice: {
  isRequiredComplete: boolean;
  answeredCount: number;
  outstandingFlaggedCount: number;
  hasWarning?: boolean;
}, options: { live?: boolean; locked?: boolean } = {}): ContentsPracticeState {
  if (options.locked) return "locked";
  if (practice.outstandingFlaggedCount > 0) return "flagged";
  if (practice.isRequiredComplete) return "done";
  if (options.live) return "live";
  if (practice.hasWarning) return "warning";
  return practice.answeredCount > 0 ? "started" : "todo";
}
