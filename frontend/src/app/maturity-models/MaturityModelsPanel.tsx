"use client";

import { useTranslations, useFormatter, useLocale } from "next-intl";

import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Play,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { Domain, MaturityModelSummary } from "@/api/types";
import {
  AssessmentIcon,
  DashboardPanel,
  EmptyState,
} from "@/components/dashboard/DashboardPrimitives";
import type { MaturityModelGroup } from "./catalog";
import { getVersionSummary } from "./catalog";
import { ModelStatus } from "@/components/maturity-models/ModelCatalogMetadata";

type SortKey = "name" | "domain" | "questions" | "versions" | "status";
type SortDirection = "asc" | "desc";
type StatusFilter = "all" | "active" | "inactive";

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
        className="group/sort inline-flex items-center gap-1.5 rounded py-1 text-left transition hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-portal-300"
      >
        {label}
        <SortIcon
          className={`h-3.5 w-3.5 ${
            isActive
              ? "text-portal-action"
              : "text-slate-300 group-hover/sort:text-slate-500"
          }`}
          aria-hidden="true"
        />
      </button>
    </th>
  );
}

export default function MaturityModelsPanel({
  groups,
  domains,
  canManage,
  canCreate,
  checkingModelId,
  onOpen,
  onStart,
}: {
  groups: MaturityModelGroup[];
  domains: Domain[];
  canManage: boolean;
  canCreate: boolean;
  checkingModelId: number | null;
  onOpen: (modelId: number) => void;
  onStart: (model: MaturityModelSummary) => void;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const locale = useLocale();
  const [searchQuery, setSearchQuery] = useState("");
  const [domainFilter, setDomainFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

  const visibleGroups = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLocaleLowerCase(locale);
    const filtered = groups.filter((group) => {
      const model = group.representative;
      const matchesSearch =
        normalizedQuery.length === 0 ||
        [model.name, model.description, model.domainName].some((value) =>
          value?.toLocaleLowerCase(locale).includes(normalizedQuery)
        );
      const matchesDomain =
        domainFilter === "all" || String(model.domainId) === domainFilter;
      const matchesStatus =
        !canManage ||
        statusFilter === "all" ||
        (statusFilter === "active"
          ? Boolean(group.activeVersion)
          : !group.activeVersion);

      return matchesSearch && matchesDomain && matchesStatus;
    });

    return [...filtered].sort((a, b) => {
      const aModel = a.representative;
      const bModel = b.representative;
      let comparison = 0;
      switch (sortKey) {
        case "domain":
          comparison = (aModel.domainName ?? "").localeCompare(
            bModel.domainName ?? "", locale
          );
          break;
        case "questions":
          comparison = aModel.totalQuestions - bModel.totalQuestions;
          break;
        case "versions":
          comparison = a.versions.length - b.versions.length;
          break;
        case "status":
          comparison =
            Number(Boolean(a.activeVersion)) -
            Number(Boolean(b.activeVersion));
          break;
        case "name":
          comparison = aModel.name.localeCompare(bModel.name, locale);
          break;
      }

      if (comparison === 0) {
        comparison = aModel.name.localeCompare(bModel.name, locale);
      }
      return sortDirection === "asc" ? comparison : -comparison;
    });
  }, [
    canManage,
    domainFilter,
    groups,
    searchQuery,
    sortDirection,
    sortKey,
    statusFilter,
    locale,
  ]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    domainFilter !== "all" ||
    (canManage && statusFilter !== "all");

  const handleSort = (nextSortKey: SortKey) => {
    if (nextSortKey === sortKey) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(nextSortKey);
    setSortDirection("asc");
  };

  const clearFilters = () => {
    setSearchQuery("");
    setDomainFilter("all");
    setStatusFilter("all");
  };

  return (
    <DashboardPanel
      id="all-maturity-models"
      helpTourTarget="models-overview"
      title={t("models.all")}
      description={t("models.availableCount", { count: groups.length })}
    >
      {groups.length === 0 ? (
        <EmptyState
          title={canManage ? t("models.empty") : t("models.noActiveModels")}
          description={
            canCreate
              ? t("models.createStructure")
              : t("models.noModelsForAssessment")
          }
          href={canCreate ? "/maturity-models/new" : undefined}
          action={canCreate ? t("models.create") : undefined}
        />
      ) : (
        <>
          <div data-help-tour="models-filters" className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">{t("models.search")}</span>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={t("models.search")}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-portal-400 focus:ring-2 focus:ring-portal-100"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-portal-300"
                  aria-label={t("common.actions.clearSearch")}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </label>

            <div className="flex flex-col gap-3 sm:flex-row">
              {canManage && (
                <label className="relative">
                  <span className="sr-only">{t("models.filterStatus")}</span>
                  <SlidersHorizontal
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <select
                    value={statusFilter}
                    onChange={(event) =>
                      setStatusFilter(event.target.value as StatusFilter)
                    }
                    className="h-10 w-full min-w-40 rounded-lg border border-slate-200 bg-white pl-9 pr-8 text-sm text-slate-700 outline-none transition focus:border-portal-400 focus:ring-2 focus:ring-portal-100 sm:w-auto"
                  >
                    <option value="all">{t("common.anyStatus")}</option>
                    <option value="active">{t("models.active")}</option>
                    <option value="inactive">{t("models.withoutActiveVersion")}</option>
                  </select>
                </label>
              )}

              <label>
                <span className="sr-only">{t("common.filterDomain")}</span>
                <select
                  value={domainFilter}
                  onChange={(event) => setDomainFilter(event.target.value)}
                  className="h-10 w-full min-w-40 rounded-lg border border-slate-200 bg-white px-3 pr-8 text-sm text-slate-700 outline-none transition focus:border-portal-400 focus:ring-2 focus:ring-portal-100 sm:w-auto"
                >
                  <option value="all">{t("common.anyDomain")}</option>
                  {domains.map((domain) => (
                    <option key={domain.id} value={domain.id}>
                      {domain.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="mb-2 flex min-h-6 items-center justify-between gap-4 text-xs text-slate-500">
            <span aria-live="polite">
              {t("models.showing", { visible: visibleGroups.length, total: groups.length })}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="font-semibold text-portal-action hover:text-portal-800 focus:outline-none focus:ring-2 focus:ring-portal-300"
              >
                {t("common.actions.clearFilters")}
              </button>
            )}
          </div>

          {visibleGroups.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-8 text-center">
              <h3 className="font-semibold text-slate-900">{t("models.noResults")}</h3>
              <p className="mt-1 text-sm text-slate-500">
                {t("common.adjustFilters")}
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 text-sm font-semibold text-portal-action hover:text-portal-800 focus:outline-none focus:ring-2 focus:ring-portal-300"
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
                      label={t("models.model")}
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
                      label={t("models.questions")}
                      sortKey="questions"
                      activeSortKey={sortKey}
                      direction={sortDirection}
                      onSort={handleSort}
                      className="px-5 pb-2"
                    />
                    <SortableHeader
                      label={t("models.versions")}
                      sortKey="versions"
                      activeSortKey={sortKey}
                      direction={sortDirection}
                      onSort={handleSort}
                      className="px-5 pb-2"
                    />
                    {canManage && (
                      <SortableHeader
                        label={t("common.statusLabel")}
                        sortKey="status"
                        activeSortKey={sortKey}
                        direction={sortDirection}
                        onSort={handleSort}
                        className="px-5 pb-2"
                      />
                    )}
                    <th className="pb-3 pl-5 text-right">{t("common.actionsLabel")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleGroups.map((group) => {
                    const model = group.representative;
                    const startModel = group.activeVersion;

                    return (
                      <tr key={group.baseModelId} className="group">
                        <td className="py-4 pr-5">
                          <button
                            type="button"
                            onClick={() => onOpen(group.baseModelId)}
                            className="flex max-w-sm items-center gap-3 text-left focus:outline-none focus:ring-2 focus:ring-portal-300"
                          >
                            <AssessmentIcon
                              iconKey={model.domainIconKey}
                              colorKey={model.domainColorKey}
                              domainName={model.domainName}
                            />
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold text-slate-900 group-hover:text-portal-700">
                                {model.name}
                              </span>
                              <span className="mt-0.5 block truncate text-xs text-slate-500">
                                {canManage
                                  ? getVersionSummary(group, t)
                                  : model.version != null
                                    ? t("models.version", { version: model.version })
                                    : t("models.currentVersion")}
                              </span>
                            </span>
                          </button>
                        </td>
                        <td className="px-5 py-4 text-sm text-slate-600">
                          {model.domainName || t("models.unassigned")}
                        </td>
                        <td className="px-5 py-4 text-sm font-medium tabular-nums text-slate-700">
                          {format.number(model.totalQuestions)}
                        </td>
                        <td className="px-5 py-4 text-sm text-slate-600">
                          {format.number(group.versions.length)}
                        </td>
                        {canManage && (
                          <td className="px-5 py-4">
                            <ModelStatus group={group} />
                          </td>
                        )}
                        <td className="py-4 pl-5">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              data-help-tour="models-details"
                              type="button"
                              onClick={() => onOpen(group.baseModelId)}
                              className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-300"
                            >
                              {t("models.details")}
                            </button>
                            {startModel && (
                              <button
                                data-help-tour="models-start"
                                type="button"
                                onClick={() => onStart(startModel)}
                                disabled={checkingModelId !== null}
                                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold text-portal-action transition hover:bg-portal-50 focus:outline-none focus:ring-2 focus:ring-portal-300 disabled:cursor-wait disabled:opacity-60"
                              >
                                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                                {checkingModelId === startModel.id
                                  ? t("models.checkingDrafts")
                                  : t("dashboard.startAssessment")}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </DashboardPanel>
  );
}
