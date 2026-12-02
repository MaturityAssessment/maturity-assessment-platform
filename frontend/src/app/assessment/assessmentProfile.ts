import type { AssessmentResponse, TargetProfileConfiguration } from "@/api/types";
import { profilingPath } from "@/lib/targetProfiles";
import type { AssessmentTranslator } from "./assessmentMessages";

export function hasTargetProfile(assessment: AssessmentResponse | null, config?: TargetProfileConfiguration | null, answers?: Record<string, string>) {
  if (assessment?.campaignId) return Boolean(assessment.targetProfile);
  if (answers && config) return Boolean(profilingPath(config, answers).selection.profileId);
  return Boolean(assessment?.profiling?.complete && assessment.profiling.profileId);
}
export function confirmMissingProfile(ta: AssessmentTranslator, hasProfile: boolean, confirm: (message: string) => boolean): boolean {
  return hasProfile || confirm(ta("confirmWithoutProfile"));
}
