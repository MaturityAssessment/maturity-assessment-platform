"use client";

import AssessmentCampaignContext from "@/components/assessment/AssessmentCampaignContext";
import { useTranslations, useFormatter, useLocale } from "next-intl";


import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { AssessmentResponse } from "@/api/types";
import type {
  DashboardAssessmentStatus,
  DashboardAssessmentView,
} from "../types";
import {
  AssessmentIcon,
  DashboardPanel,
  EmptyState,
  ProgressResult,
  StatusBadge,
} from "@/components/dashboard/DashboardPrimitives";

type StatusFilter = "all" | DashboardAssessmentStatus;
type SortKey = "name" | "domain" | "status" | "outcome" | "updated";
type SortDirection = "asc" | "desc";


const STATUS_SORT_ORDER: Record<DashboardAssessmentStatus, number> = {
  draft: 0,
  "changes-requested": 1,
  "pending-review": 2,
  completed: 3,
};

function getOutcomeSortValue(assessment: DashboardAssessmentView) {
  const statusValue = STATUS_SORT_ORDER[assessment.status] * 1000;
  if (assessment.status === "draft") {
    return statusValue + assessment.progress;
  }
  if (assessment.status === "completed") {
    return statusValue + (assessment.assessment.overallAverage ?? 0);
  }
  return statusValue;
}

function SortableHeader({
  label,
  sortKey,
  activeSortKey,
  direction,
  onSort,
  className = "",
}: {
  label: string;
  sortKey: SortKey;
  activeSortKey: SortKey;
  direction: SortDirection;
  onSort: (key: SortKey) => void;
  className?: string;
}) {
  const isActive = sortKey === activeSortKey;
  const SortIcon = !isActive
    ? ArrowUpDown
    : direction === "asc"
      ? ArrowUp
      : ArrowDown;

  return (
    <th
      className={className}
      aria-sort={
        isActive ? (direction === "asc" ? "ascending" : "descending") : "none"
      }
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className="group/sort inline-flex items-center gap-1.5 rounded py-1 text-left transition hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-300"
      >
        {label}
        <SortIcon
          className={`h-3.5 w-3.5 ${
            isActive
              ? "text-indigo-600"
              : "text-slate-300 group-hover/sort:text-slate-500"
          }`}
          aria-hidden="true"
        />
      </button>
    </th>
  );
}

export default function AllAssessmentsPanel({
  assessments,
  onOpen,
  scope = "workspace",
  action,
}: {
  assessments: DashboardAssessmentView[];
  onOpen: (assessment: AssessmentResponse) => void;
  scope?: "workspace" | "organization";
  action?: ReactNode;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const locale = useLocale();
  const evidenceWarning = (summary?: AssessmentResponse["currentEvidenceFreshness"]) => {
    if (summary?.outdatedIndicatorCount) return t("dashboard.outdatedEvidence", { count: summary.outdatedIndicatorCount });
    if (summary?.unknownDateIndicatorCount) return t("dashboard.unknownEvidenceDate", { count: summary.unknownDateIndicatorCount });
    return null;
  };
  const checkedDate = (value?: string) => {
    if (!value) return t("models.unavailable");
    const [year, month, day] = value.split("-").map(Number);
    // Calendar dates retain their day in the browser's timezone.
    const date = new Date(year, month - 1, day);
    return Number.isNaN(date.getTime()) ? t("models.unavailable") : format.dateTime(date, { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, dateStyle: "medium" });
  };
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [domainFilter, setDomainFilter] = useState("all");
  const [campaignFilter, setCampaignFilter] = useState("all");
  const campaigns = useMemo(() => Array.from(new Map(assessments.filter(item => item.assessment.campaignId).map(item => [String(item.assessment.campaignId), item.assessment.campaignName || ""])).entries()).sort((a, b) => a[1].localeCompare(b[1], locale)), [assessments, locale]);
  const [sortKey, setSortKey] = useState<SortKey>("updated");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");

  const domains = useMemo(
    () =>
      Array.from(new Map(assessments.map((assessment) => [assessment.domainKey, assessment.domain])).entries())
        .sort((a, b) => a[1].localeCompare(b[1], locale)),
    [assessments, locale]
  );

  const visibleAssessments = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLocaleLowerCase(locale);
    const filtered = assessments.filter((assessment) => {
      const matchesSearch =
        normalizedQuery.length === 0 ||
        [
          assessment.name,
          assessment.assessment.campaignName || "",
          assessment.domain,
          t(assessment.status === "draft" ? "common.status.inProgress" : assessment.status === "changes-requested" ? "common.status.changesRequested" : assessment.status === "completed" ? "common.status.completed" : "common.status.pendingReview"),
          assessment.status === "completed" ? assessment.maturityLevel : "",
          assessment.version == null ? "" : t("models.version", { version: assessment.version }),
        ].some((value) =>
          value.toLocaleLowerCase(locale).includes(normalizedQuery)
        );
      const matchesStatus =
        statusFilter === "all" || assessment.status === statusFilter;
      const matchesDomain =
        domainFilter === "all" || assessment.domainKey === domainFilter;

      return matchesSearch && matchesStatus && matchesDomain && (campaignFilter === "all" || (campaignFilter === "independent" ? !assessment.assessment.campaignId : String(assessment.assessment.campaignId) === campaignFilter));
    });

    return [...filtered].sort((a, b) => {
      let comparison = 0;
      switch (sortKey) {
        case "name":
          comparison = a.name.localeCompare(b.name, locale);
          break;
        case "domain":
          comparison = a.domain.localeCompare(b.domain, locale);
          break;
        case "status":
          comparison =
            STATUS_SORT_ORDER[a.status] - STATUS_SORT_ORDER[b.status];
          break;
        case "outcome":
          comparison = getOutcomeSortValue(a) - getOutcomeSortValue(b);
          break;
        case "updated":
          comparison = a.updatedAtTime - b.updatedAtTime;
          break;
      }

      if (comparison === 0) comparison = a.name.localeCompare(b.name, locale);
      return sortDirection === "asc" ? comparison : -comparison;
    });
  }, [
    assessments,
    domainFilter,
    campaignFilter,
    searchQuery,
    sortDirection,
    sortKey,
    statusFilter,
    locale, t,
  ]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== "all" ||
    domainFilter !== "all" || campaignFilter !== "all";

  const handleSort = (nextSortKey: SortKey) => {
    if (nextSortKey === sortKey) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(nextSortKey);
    setSortDirection(nextSortKey === "updated" ? "desc" : "asc");
  };

  const clearFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setDomainFilter("all");
    setCampaignFilter("all");
  };

  return (
    <DashboardPanel
      id="all-assessments"
      helpTourTarget="assessments-overview"
      title={scope === "organization" ? t("dashboard.history") : t("dashboard.all")}
      description={t(scope === "organization" ? "dashboard.organizationCount" : "dashboard.workspaceCount", { count: assessments.length })}
      titleAs={scope === "workspace" ? "h1" : "h2"}
      action={action}
    >
      {assessments.length === 0 ? (
        <EmptyState
          title={scope === "organization" ? t("dashboard.noAssessments") : t("dashboard.empty")}
          description={scope === "organization" ? t("dashboard.organizationEmpty") : t("dashboard.emptyDescription")}
          href={scope === "workspace" && !action ? "/assessment/setup" : undefined}
          action={scope === "workspace" && !action ? t("dashboard.startAssessment") : undefined}
        />
      ) : (
        <>
          <div data-help-tour="assessments-filters" className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">{t("dashboard.search")}</span>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={t("dashboard.search")}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-300"
                  aria-label={t("common.actions.clearSearch")}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </label>

            <div className="flex flex-col flex-wrap gap-3 sm:flex-row">
              {campaigns.length > 0 && <label><span className="sr-only">{t("participation.filterCampaigns")}</span><select value={campaignFilter} onChange={event => setCampaignFilter(event.target.value)} className="h-10 w-full min-w-40 max-w-full rounded-lg border border-slate-200 bg-white px-3 pr-8 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-100 sm:w-auto"><option value="all">{t("participation.allCampaigns")}</option><option value="independent">{t("participation.independent")}</option>{campaigns.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>}
              <label className="relative">
                <span className="sr-only">{t("dashboard.filterStatus")}</span>
                <SlidersHorizontal
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <select
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(event.target.value as StatusFilter)
                  }
                  className="h-10 w-full min-w-40 rounded-lg border border-slate-200 bg-white pl-9 pr-8 text-sm text-slate-700 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 sm:w-auto"
                >
                  <option value="all">{t("common.anyStatus")}</option>
                  <option value="draft">{t("common.status.inProgress")}</option>
                  <option value="changes-requested">
                    {t("common.status.changesRequested")}
                  </option>
                  <option value="pending-review">{t("common.status.pendingReview")}</option>
                  <option value="completed">{t("common.status.completed")}</option>
                </select>
              </label>

              <label>
                <span className="sr-only">{t("common.filterDomain")}</span>
                <select
                  value={domainFilter}
                  onChange={(event) => setDomainFilter(event.target.value)}
                  className="h-10 w-full min-w-40 rounded-lg border border-slate-200 bg-white px-3 pr-8 text-sm text-slate-700 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 sm:w-auto"
                >
                  <option value="all">{t("common.anyDomain")}</option>
                  {domains.map(([value, domain]) => (
                    <option key={value} value={value}>
                      {domain}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="mb-2 flex min-h-6 items-center justify-between gap-4 text-xs text-slate-500">
            <span aria-live="polite">
              {t("dashboard.showing", { visible: visibleAssessments.length, total: assessments.length })}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="font-semibold text-indigo-600 hover:text-indigo-800 focus:outline-none focus:ring-2 focus:ring-indigo-300"
              >
                {t("common.actions.clearFilters")}
              </button>
            )}
          </div>

          {visibleAssessments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-8 text-center">
              <h3 className="font-semibold text-slate-900">
                {t("dashboard.noMatches")}
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                {t("common.adjustFilters")}
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 text-sm font-semibold text-indigo-600 hover:text-indigo-800 focus:outline-none focus:ring-2 focus:ring-indigo-300"
              >
                {t("common.actions.clearFilters")}
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <SortableHeader
                      label={t("dashboard.assessment")}
                      sortKey="name"
                      activeSortKey={sortKey}
                      direction={sortDirection}
                      onSort={handleSort}
                      className="pb-2 pr-5"
                    />
                    <SortableHeader
                      label={t("models.domain")}
                      sortKey="domain"
                      activeSortKey={sortKey}
                      direction={sortDirection}
                      onSort={handleSort}
                      className="px-5 pb-2"
                    />
                    <SortableHeader
                      label={t("common.statusLabel")}
                      sortKey="status"
                      activeSortKey={sortKey}
                      direction={sortDirection}
                      onSort={handleSort}
                      className="px-5 pb-2"
                    />
                    <SortableHeader
                      label={t("dashboard.outcome")}
                      sortKey="outcome"
                      activeSortKey={sortKey}
                      direction={sortDirection}
                      onSort={handleSort}
                      className="px-5 pb-2"
                    />
                    <SortableHeader
                      label={t("dashboard.updated")}
                      sortKey="updated"
                      activeSortKey={sortKey}
                      direction={sortDirection}
                      onSort={handleSort}
                      className="px-5 pb-2"
                    />
                    <th className="pb-3 pl-5 text-right">{t("common.actionsLabel")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleAssessments.map((assessment) => (
                    <tr key={assessment.id} className="group">
                      <td className="py-4 pr-5">
                        <button
                          type="button"
                          disabled={!assessment.canOpen}
                          onClick={() => onOpen(assessment.assessment)}
                          className="flex max-w-sm items-center gap-3 text-left disabled:cursor-default focus:outline-none focus:ring-2 focus:ring-indigo-300"
                        >
                          <AssessmentIcon
                            iconKey={assessment.domainIconKey}
                            colorKey={assessment.domainColorKey}
                            domainName={assessment.domain}
                          />
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-slate-900 group-hover:text-indigo-700">
                              {assessment.name}
                            </span>
                            <span className="mt-1 block text-xs text-slate-500">{assessment.assessment.assessedOrganizationName} · {assessment.assessment.permissions?.canManage ? t("dashboard.manageSubmit") : assessment.assessment.permissions?.canEditResponses ? t("common.actions.edit") : t("dashboard.read")}</span>
                            {assessment.assessment.profiling && <span className="mt-1 block text-xs text-indigo-700">{assessment.assessment.profiling.complete ? t("dashboard.profile", { name: assessment.assessment.profiling.profileName || t("dashboard.noProfile") }) : t("dashboard.profilingIncomplete")}</span>}
                            {assessment.version != null && (
                              <span className="mt-0.5 block text-xs text-slate-500">
                                {t("models.version", { version: assessment.version })}
                              </span>
                            )}
                          </span>
                        </button>
                        <AssessmentCampaignContext assessment={assessment.assessment} />
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-600">
                        {assessment.domain}
                      </td>
                      <td data-help-tour="assessments-status" className="px-5 py-4">
                        <StatusBadge status={assessment.status} />
                        {evidenceWarning(assessment.assessment.currentEvidenceFreshness) && <button type="button"
                          className="mt-2 block max-w-56 text-left text-xs font-medium text-amber-800 underline"
                          onClick={() => onOpen(assessment.assessment)} title={t("dashboard.checked", { date: checkedDate(assessment.assessment.currentEvidenceFreshness?.evaluatedOn) })}>
                          {evidenceWarning(assessment.assessment.currentEvidenceFreshness)}
                        </button>}
                      </td>
                      <td className="px-5 py-4">
                        <ProgressResult assessment={assessment} />
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-600">
                        {assessment.updatedLabel}
                      </td>
                      <td className="py-4 pl-5">
                        <div className="flex items-center justify-end gap-1">
                          {assessment.canOpen && (
                            <button
                              data-help-tour="assessments-open"
                              type="button"
                              onClick={() => onOpen(assessment.assessment)}
                              className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-300"
                            >
                              {assessment.isDraft
                                ? t("common.actions.continue")
                                : assessment.hasChangesRequested
                                  ? t("dashboard.reviewChanges")
                                : assessment.isCompleted ? t("dashboard.viewResults") : t("dashboard.readAssessment")}
                            </button>
                          )}

                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </DashboardPanel>
  );
}
