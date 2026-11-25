import type { AssessmentResponse, TargetProfileConfiguration } from "@/api/types";
import { profilingPath } from "@/lib/targetProfiles";

export function hasTargetProfile(assessment: AssessmentResponse | null, config?: TargetProfileConfiguration | null, answers?: Record<string, string>) {
  if (assessment?.campaignId) return Boolean(assessment.targetProfile);
  if (answers && config) return Boolean(profilingPath(config, answers).selection.profileId);
  return Boolean(assessment?.profiling?.complete && assessment.profiling.profileId);
}
export function confirmMissingProfile(hasProfile: boolean, confirm: (message: string) => boolean): boolean {
  return hasProfile || confirm("Submit without a target profile? Your maturity level will still be calculated, but your result will have no profile evaluation.");
}
