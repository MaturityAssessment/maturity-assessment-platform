"use client";

import { useTranslations } from "next-intl";

import {
  Bars3BottomLeftIcon,
  MagnifyingGlassIcon,
  Squares2X2Icon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { Domain } from "@/api/types";
import {
  CatalogView,
  SortOrder,
  StatusFilter,
} from "./catalog";

type ModelCatalogToolbarProps = {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  domains: Domain[];
  selectedDomainId: number | null;
  onDomainChange: (value: number | null) => void;
  statusFilter: StatusFilter;
  onStatusChange: (value: StatusFilter) => void;
  sortOrder: SortOrder;
  onSortChange: (value: SortOrder) => void;
  view: CatalogView;
  onViewChange: (view: CatalogView) => void;
  resultCount: number;
  totalCount: number;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
};

export default function ModelCatalogToolbar({
  searchQuery,
  onSearchChange,
  domains,
  selectedDomainId,
  onDomainChange,
  statusFilter,
  onStatusChange,
  sortOrder,
  onSortChange,
  view,
  onViewChange,
  resultCount,
  totalCount,
  hasActiveFilters,
  onClearFilters,
}: ModelCatalogToolbarProps) {
  const t = useTranslations();
  const selectClassName =
    "h-10 w-full rounded-md border border-gray-300 bg-white pl-3 pr-9 text-sm text-gray-800 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20";
  const activeFilterLabels = [
    searchQuery.trim() ? t("models.searchFilter", { query: searchQuery.trim() }) : null,
    selectedDomainId != null
      ? t("models.domainFilter", { name: domains.find(domain => domain.id === selectedDomainId)?.name ?? t("models.selected") })
      : null,
    statusFilter === "active"
      ? t("models.statusActive")
      : statusFilter === "inactive"
        ? t("models.statusInactive")
        : null,
  ].filter((label): label is string => Boolean(label));

  return (
    <section
      aria-label={t("models.discoveryControls")}
      className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm"
    >
      <div className="grid gap-3 lg:grid-cols-[minmax(240px,1.5fr)_repeat(3,minmax(150px,0.7fr))_auto]">
        <div className="relative">
          <label htmlFor="model-search" className="sr-only">
            {t("models.search")}
          </label>
          <MagnifyingGlassIcon
            className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400"
            aria-hidden="true"
          />
          <input
            id="model-search"
            type="search"
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={t("models.searchPlaceholder")}
            className="h-10 w-full rounded-md border border-gray-300 bg-white pl-10 pr-9 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label={t("common.actions.clearSearch")}
              className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <XMarkIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <label>
          <span className="sr-only">{t("common.filterDomain")}</span>
          <select
            value={selectedDomainId ?? ""}
            onChange={(event) =>
              onDomainChange(
                event.target.value ? Number(event.target.value) : null
              )
            }
            className={selectClassName}
          >
            <option value="">{t("domains.all")}</option>
            {domains.map((domain) => (
              <option key={domain.id} value={domain.id}>
                {domain.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span className="sr-only">{t("models.filterStatus")}</span>
          <select
            value={statusFilter}
            onChange={(event) =>
              onStatusChange(event.target.value as StatusFilter)
            }
            className={selectClassName}
          >
            <option value="all">{t("common.allStatuses")}</option>
            <option value="active">{t("models.active")}</option>
            <option value="inactive">{t("models.withoutActiveVersion")}</option>
          </select>
        </label>

        <label>
          <span className="sr-only">{t("models.sort")}</span>
          <select
            value={sortOrder}
            onChange={(event) =>
              onSortChange(event.target.value as SortOrder)
            }
            className={selectClassName}
          >
            <option value="created-desc">{t("models.newest")}</option>
            <option value="created-asc">{t("models.oldest")}</option>
            <option value="name-asc">{t("models.nameAscending")}</option>
            <option value="name-desc">{t("models.nameDescending")}</option>
            <option value="domain">{t("models.domain")}</option>
            <option value="questions-desc">{t("models.mostQuestions")}</option>
            <option value="questions-asc">{t("models.fewestQuestions")}</option>
            <option value="versions-desc">{t("models.mostVersions")}</option>
          </select>
        </label>

        <div
          className="inline-flex h-10 self-start rounded-md border border-gray-300 bg-gray-50 p-1"
          aria-label={t("models.catalogView")}
        >
          <button
            type="button"
            onClick={() => onViewChange("cards")}
            aria-label={t("models.showCards")}
            aria-pressed={view === "cards"}
            className={`inline-flex h-8 w-9 items-center justify-center rounded transition focus:outline-none focus:ring-2 focus:ring-blue-500 ${
              view === "cards"
                ? "bg-white text-blue-600 shadow-sm"
                : "text-gray-500 hover:text-gray-900"
            }`}
          >
            <Squares2X2Icon className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onViewChange("rows")}
            aria-label={t("models.showRows")}
            aria-pressed={view === "rows"}
            className={`inline-flex h-8 w-9 items-center justify-center rounded transition focus:outline-none focus:ring-2 focus:ring-blue-500 ${
              view === "rows"
                ? "bg-white text-blue-600 shadow-sm"
                : "text-gray-500 hover:text-gray-900"
            }`}
          >
            <Bars3BottomLeftIcon className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-sm text-gray-600" aria-live="polite">
            {t("models.showing", { visible: resultCount, total: totalCount })}
          </p>
          {activeFilterLabels.length > 0 && (
            <p className="text-xs text-gray-500">
              {activeFilterLabels.join(" · ")}
            </p>
          )}
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="text-sm font-medium text-blue-600 hover:text-blue-800 focus:outline-none focus:underline"
          >
            {t("common.actions.clearFilters")}
          </button>
        )}
      </div>
    </section>
  );
}
