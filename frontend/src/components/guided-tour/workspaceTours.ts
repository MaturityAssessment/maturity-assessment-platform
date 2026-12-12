import type { useTranslations } from "next-intl";
import type { GuidedTourStep } from "./GuidedTour";

export const WORKSPACE_TOURS = {
  assessments: { key: "my-assessments", path: "/assessments" },
  organization: { key: "organization", path: "/organization" },
  organizationPeople: { key: "organization-people", path: "/organization/people" },
  organizationHistory: { key: "organization-history", path: "/organization/history" },
  organizationDetails: { key: "organization-details", path: "/organization/details" },
  campaigns: { key: "campaigns", path: "/curator/campaigns" },
  models: { key: "model-library", path: "/maturity-models" },
  domains: { key: "domains", path: "/domains" },
} as const;

export type WorkspaceTourPage = keyof typeof WORKSPACE_TOURS;
export interface WorkspaceTourContext {
  empty?: boolean;
  administrator?: boolean;
  canStart?: boolean;
}

/** Content teaches the page's tasks; shared navigation is explained only on Home. */
export function workspaceTourSteps(
  t: ReturnType<typeof useTranslations<never>>,
  page: WorkspaceTourPage,
  { empty = false, administrator = false, canStart = true }: WorkspaceTourContext = {},
): GuidedTourStep[] {
  const step = (id: string, target: string, copy = id): GuidedTourStep => ({
    id, target,
    title: t(`tours.pages.${page}.${copy}.title` as Parameters<typeof t>[0]),
    description: t(`tours.pages.${page}.${copy}.description` as Parameters<typeof t>[0]),
    placement: "bottom",
  });
  switch (page) {
    case "assessments":
      return [
        step("overview", "assessments-overview", empty ? "empty" : "overview"),
        ...(canStart ? [step("start", "assessments-start")] : []),
        ...(!empty ? [step("filters", "assessments-filters"), step("status", "assessments-status"), step("open", "assessments-open")] : []),
      ];
    case "organization":
      return [
        step("overview", "organization-overview", administrator ? "administrator" : "member"),
        step("work", "organization-work", empty ? (administrator ? "emptyAdmin" : "emptyMember") : (administrator ? "workAdmin" : "workMember")),
        step("results", "organization-results"),
        ...(administrator ? [step("decisions", "organization-decisions"), step("people", "organization-people")] : []),
        step("profile", "organization-profile"),
      ];
    case "organizationPeople":
      return [step("invite", "organization-invite"), step("filters", "organization-people-filters"), step("access", "organization-access"), step("edit", "organization-person-edit")];
    case "organizationHistory":
      return [
        step("overview", "assessments-overview", empty ? "empty" : "overview"),
        ...(!empty ? [step("filters", "assessments-filters"), step("status", "assessments-status"), step("open", "assessments-open")] : []),
      ];
    case "organizationDetails":
      return [step("name", "organization-name"), step("save", "organization-save"), step("reference", "organization-reference")];
    case "campaigns":
      return [
        step("overview", "campaigns-overview", empty ? "empty" : "overview"),
        step("create", "campaigns-create", canStart ? "create" : "unavailable"),
        ...(!empty ? [step("filters", "campaigns-filters"), step("progress", "campaigns-progress"), step("open", "campaigns-open")] : []),
      ];
    case "models":
      return [
        step("overview", "models-overview", empty ? "empty" : "overview"),
        ...(!empty ? [step("filters", "models-filters"), step("details", "models-details"), step("start", "models-start")] : []),
        step("domains", "model-library-tabs"),
      ];
    case "domains":
      return [
        step("overview", "domains-overview", empty ? "empty" : "overview"),
        ...(!empty ? [step("search", "domains-search"), step("availability", "domains-availability")] : []),
        step("models", "model-library-tabs"),
      ];
  }
}
