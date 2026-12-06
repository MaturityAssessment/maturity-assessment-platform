"use client";
import { useTranslations, useFormatter } from "next-intl";

import { useMemo, useState } from "react";
import { Search, Trash2, X } from "lucide-react";
import type { AssessmentResponse } from "@/api/types";
import {
  buildAssessmentView,
  type ModelDetails,
  type DashboardTranslator,
  type DashboardFormatter,
} from "../../dashboard/dashboardAssessments";
import type { DashboardAssessmentView } from "../../dashboard/types";
import {
  AssessmentIcon,
  DashboardPanel,
  StatusBadge,
} from "@/components/dashboard/DashboardPrimitives";
import { formatScore1ToN } from "@/lib/maturityFormat";

type AssessmentMode = "NORMAL" | "CAMPAIGN";

type AssessmentItem = {
  assessment: AssessmentResponse;
  view: DashboardAssessmentView;
};

function isCampaignAssessment(assessment: AssessmentResponse) {
  return assessment.campaignId != null;
}

function resultSummary(item: AssessmentItem, models: ModelDetails, t: DashboardTranslator, format: DashboardFormatter) {
  const { assessment, view } = item;

  if (view.isCompleted) {
    const scaleMax = assessment.maturityModelId
      ? (models[assessment.maturityModelId]?.levelCount ?? 5)
      : 5;
    return {
      primary: formatScore1ToN(assessment.overallAverage, scaleMax, format),
      secondary: assessment.overallMaturityLevel || t("admin.levelUnavailable"),
    };
  }
  if (view.status === "pending-review") {
    return { primary: t("admin.awaitingEvaluation"), secondary: t("admin.resultsPending") };
  }
  if (view.status === "changes-requested") {
    return { primary: t("common.status.changesRequested"), secondary: t("admin.awaitingResubmission") };
  }
  return {
    primary: t("common.progress.complete", { progress: format.number(view.progress / 100, { style: "percent" }) }),
    secondary: t("admin.draftAssessment"),
  };
}

export default function AssessmentsPanel({
  assessments,
  models,
  deletingAssessmentId,
  onOpen,
  onReview,
  onDelete,
}: {
  assessments: AssessmentResponse[];
  models: ModelDetails;
  deletingAssessmentId: number | null;
  onOpen: (assessmentId: number) => void;
  onReview: (assessmentId: number) => void;
  onDelete: (assessment: AssessmentResponse) => void;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const [activeMode, setActiveMode] = useState<AssessmentMode>("NORMAL");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const items = useMemo<AssessmentItem[]>(
    () =>
      assessments
        .map((assessment) => ({
          assessment,
          view: buildAssessmentView(assessment, models, t, format),
        }))
        .sort((left, right) => right.view.updatedAtTime - left.view.updatedAtTime),
    [assessments, models, t, format]
  );

  const normalItems = useMemo(
    () => items.filter((item) => !isCampaignAssessment(item.assessment)),
    [items]
  );
  const campaignItems = useMemo(
    () => items.filter((item) => isCampaignAssessment(item.assessment)),
    [items]
  );
  const sourceItems = activeMode === "NORMAL" ? normalItems : campaignItems;

  const visibleItems = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLocaleLowerCase();

    return sourceItems.filter((item) => {
      const matchesStatus =
        statusFilter === "all" || item.view.status === statusFilter;
      const matchesSearch =
        !normalizedQuery ||
        [
          item.view.name,
          item.view.domain,
          item.assessment.userEmail,
          item.assessment.campaignName,
          item.assessment.overallMaturityLevel,
          t("admin.assessmentId", { id: item.assessment.id }),
          item.view.version == null ? "" : t("models.version", { version: item.view.version }),
        ].some((value) =>
          value?.toLocaleLowerCase().includes(normalizedQuery)
        );
      return matchesStatus && matchesSearch;
    });
  }, [searchQuery, sourceItems, statusFilter, t]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || statusFilter !== "all";

  const clearFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
  };

  return (
    <DashboardPanel
      id="all-assessments"
      title={t("admin.allAssessments")}
      description={t("admin.assessmentCount", { count: assessments.length })}
    >
      <div
        role="tablist"
        aria-label={t("admin.assessmentType")}
        className="-mx-5 mb-5 flex flex-wrap gap-x-7 gap-y-3 border-b border-slate-200 px-5 sm:-mx-6 sm:px-6"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeMode === "NORMAL"}
          onClick={() => setActiveMode("NORMAL")}
          className={`relative pb-3 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300 ${
            activeMode === "NORMAL"
              ? "text-portal-700 after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-portal-action"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          {t("admin.normalAssessments")}
          <span
            className={`ml-2 tabular-nums ${
              activeMode === "NORMAL" ? "text-portal-500" : "text-slate-400"
            }`}
          >
            {format.number(normalItems.length)}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeMode === "CAMPAIGN"}
          onClick={() => setActiveMode("CAMPAIGN")}
          className={`relative pb-3 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300 ${
            activeMode === "CAMPAIGN"
              ? "text-portal-700 after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-portal-action"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          {t("admin.campaignAssessments")}
          <span
            className={`ml-2 tabular-nums ${
              activeMode === "CAMPAIGN"
                ? "text-portal-500"
                : "text-slate-400"
            }`}
          >
            {format.number(campaignItems.length)}
          </span>
        </button>
      </div>

      <div className="mb-2 grid gap-3 sm:grid-cols-[minmax(0,1fr)_190px]">
        <label className="relative block min-w-0">
          <span className="sr-only">{t("admin.searchAssessments")}</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label={t("admin.searchAssessments")}
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={t("admin.searchAssessmentsPlaceholder")}
            className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-portal-400 focus:ring-2 focus:ring-portal-100"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-portal-300"
              aria-label={t("common.actions.clearSearch")}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </label>

        <label>
          <span className="sr-only">{t("admin.filterStatus")}</span>
          <select
            aria-label={t("admin.filterStatus")}
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-portal-400 focus:ring-2 focus:ring-portal-100"
          >
            <option value="all">{t("common.allStatuses")}</option>
            <option value="draft">{t("assessment.draft")}</option>
            <option value="pending-review">{t("common.status.pendingReview")}</option>
            <option value="changes-requested">{t("common.status.changesRequested")}</option>
            <option value="completed">{t("common.status.completed")}</option>
          </select>
        </label>
      </div>

      <div className="mb-2 flex min-h-6 items-center justify-between gap-4 text-xs text-slate-500">
        <span aria-live="polite">
          {t("admin.showingAssessments", { visible: visibleItems.length, total: sourceItems.length })}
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

      {visibleItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-8 text-center">
          <h3 className="font-semibold text-slate-900">
            {hasActiveFilters
              ? t("admin.noMatchingAssessments")
              : activeMode === "NORMAL"
                ? t("admin.noNormalAssessments")
                : t("admin.noCampaignAssessments")}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            {hasActiveFilters
              ? t("admin.adjustAssessmentFilters")
              : activeMode === "NORMAL"
                ? t("admin.normalEmptyHelp")
                : t("admin.campaignEmptyHelp")}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 text-sm font-semibold text-portal-action hover:text-portal-800 focus:outline-none focus:ring-2 focus:ring-portal-300"
            >
              {t("common.actions.clearFilters")}
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1020px] border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="pb-3 pr-5">{t("admin.assessment")}</th>
                {activeMode === "NORMAL" ? (
                  <>
                    <th className="px-5 pb-3">{t("common.roles.user")}</th>
                    <th className="px-5 pb-3">{t("admin.domain")}</th>
                  </>
                ) : (
                  <>
                    <th className="px-5 pb-3">{t("admin.campaign")}</th>
                    <th className="px-5 pb-3">{t("admin.participant")}</th>
                  </>
                )}
                <th className="px-5 pb-3">{t("common.statusLabel")}</th>
                <th className="px-5 pb-3">{t("admin.result")}</th>
                <th className="px-5 pb-3">{t("admin.updated")}</th>
                <th className="pb-3 pl-5 text-right">{t("common.actionsLabel")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleItems.map((item) => {
                const { assessment, view } = item;
                const result = resultSummary(item, models, t, format);
                const deleting = deletingAssessmentId === assessment.id;

                return (
                  <tr key={assessment.id} className="group">
                    <td className="py-4 pr-5">
                      <div className="flex max-w-sm items-center gap-3">
                        <AssessmentIcon
                          iconKey={view.domainIconKey}
                          colorKey={view.domainColorKey}
                          domainName={view.domain}
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-slate-900">
                            {view.name}
                          </span>
                          <span className="mt-0.5 block text-xs text-slate-500">
                            {view.version != null
                              ? t("admin.versionAssessmentId", { version: view.version, id: assessment.id })
                              : t("admin.assessmentId", { id: assessment.id })}
                          </span>
                        </span>
                      </div>
                    </td>
                    {activeMode === "NORMAL" ? (
                      <>
                        <td className="max-w-56 px-5 py-4 text-sm text-slate-600">
                          <span
                            className="block truncate"
                            title={assessment.userEmail || undefined}
                          >
                            {assessment.userEmail || t("admin.unknownUser")}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-sm text-slate-600">
                          {view.domain}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="max-w-56 px-5 py-4 text-sm text-slate-600">
                          <span
                            className="block truncate font-medium text-slate-700"
                            title={assessment.campaignName || undefined}
                          >
                            {assessment.campaignName ||
                              t("admin.campaignId", { id: assessment.campaignId ?? "" })}
                          </span>
                        </td>
                        <td className="max-w-56 px-5 py-4 text-sm text-slate-600">
                          <span
                            className="block truncate"
                            title={assessment.userEmail || undefined}
                          >
                            {assessment.userEmail || t("admin.unknownParticipant")}
                          </span>
                        </td>
                      </>
                    )}
                    <td className="px-5 py-4">
                      <StatusBadge status={view.status} />
                    </td>
                    <td className="px-5 py-4">
                      <span className="block text-sm font-semibold text-slate-800">
                        {result.primary}
                      </span>
                      <span className="mt-0.5 block max-w-44 truncate text-xs text-slate-500">
                        {result.secondary}
                      </span>
                    </td>
                    <td
                      className="whitespace-nowrap px-5 py-4 text-sm text-slate-600"
                      title={Number.isFinite(view.updatedAtTime) ? format.dateTime(new Date(view.updatedAtTime), { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, dateStyle: "short", timeStyle: "medium" }) : t("models.unavailable")}
                    >
                      {view.updatedLabel}
                    </td>
                    <td className="py-4 pl-5">
                      <div className="flex items-center justify-end gap-1">
                        {view.status === "pending-review" && (
                          <button
                            type="button"
                            onClick={() => onReview(assessment.id)}
                            disabled={deleting}
                            className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-portal-action transition hover:bg-portal-50 focus:outline-none focus:ring-2 focus:ring-portal-300 disabled:opacity-50"
                          >
                            {t("admin.review")}
                          </button>
                        )}
                        {view.isCompleted && (
                          <button
                            type="button"
                            onClick={() => onOpen(assessment.id)}
                            disabled={deleting}
                            className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-portal-action transition hover:bg-portal-50 focus:outline-none focus:ring-2 focus:ring-portal-300 disabled:opacity-50"
                          >
                            {t("admin.viewResults")}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDelete(assessment)}
                          disabled={deleting}
                          className="rounded-md p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-700 focus:outline-none focus:ring-2 focus:ring-red-300 disabled:cursor-wait disabled:opacity-50"
                          aria-label={t("admin.deleteAssessmentLabel", { id: assessment.id })}
                          title={t("admin.deleteAssessment")}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </DashboardPanel>
  );
}
