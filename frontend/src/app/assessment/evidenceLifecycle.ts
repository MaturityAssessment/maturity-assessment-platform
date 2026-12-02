import type { EvidenceFreshnessStatus, EvidenceFreshnessSummary, EvidenceRequirement } from "@/api/types";
import type { EvidenceTranslator } from "./assessmentMessages";

export const EVIDENCE_AGE_DEFAULTS = { adhoc: null, monthly: 31, quarterly: 92, yearly: 366 } as const;
export function effectiveMaxAgeDays(requirement: EvidenceRequirement) {
  return requirement.maxAgeDays ?? EVIDENCE_AGE_DEFAULTS[requirement.frequency ?? "adhoc"];
}
export function freshnessLabel(te: EvidenceTranslator, status: EvidenceFreshnessStatus) {
  return te(({ MISSING: "missing", CURRENT: "current", OUTDATED: "outdated", UNKNOWN_DATE: "unknownDate", NO_EXPIRY: "noExpiry" } as const)[status]);
}

/** Midnight refresh also updates displayed ages; visibility/focus refresh catches missed timers. */
export function nextFreshnessRefresh(nextRefreshAt?: string | null, now = Date.now()) {
  const tomorrow = new Date(now);
  tomorrow.setUTCHours(24, 0, 0, 0);
  const transition = nextRefreshAt ? Date.parse(nextRefreshAt) : NaN;
  return Math.max(1000, Math.min(tomorrow.getTime(), Number.isFinite(transition) && transition > now ? transition : Infinity) - now);
}

export function freshnessWarning(te: EvidenceTranslator, summary?: EvidenceFreshnessSummary) {
  if (!summary) return null;
  if (summary.outdatedIndicatorCount) return te("outdatedWarning", { count: summary.outdatedIndicatorCount });
  if (summary.unknownDateIndicatorCount) return te("unknownWarning", { count: summary.unknownDateIndicatorCount });
  return null;
}
