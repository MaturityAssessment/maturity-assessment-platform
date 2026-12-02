"use client";

import { useTranslations } from "next-intl";

import Link from "next/link";
import { DocumentTextIcon, PlusIcon } from "@heroicons/react/24/outline";

type ModelCatalogEmptyStateProps = {
  filtered: boolean;
  canCreate: boolean;
  domainsUnavailable: boolean;
  onCreate: () => void;
  onClearFilters: () => void;
  onRetry: () => void;
};

export default function ModelCatalogEmptyState({
  filtered,
  canCreate,
  domainsUnavailable,
  onCreate,
  onClearFilters,
  onRetry,
}: ModelCatalogEmptyStateProps) {
  const t = useTranslations();
  return (
    <div className="rounded-xl border border-dashed border-gray-300 bg-white px-6 py-14 text-center">
      <DocumentTextIcon
        className="mx-auto h-11 w-11 text-gray-400"
        aria-hidden="true"
      />
      <h2 className="mt-4 text-lg font-semibold text-gray-900">
        {filtered ? t("models.noMatches") : t("models.empty")}
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-600">
        {filtered
          ? t("models.adjustSearch")
          : domainsUnavailable
            ? t("models.domainsUnavailable")
            : canCreate
              ? t("models.createFirst")
              : t("models.domainFirst")}
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        {filtered ? (
          <button
            type="button"
            onClick={onClearFilters}
            className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {t("common.actions.clearFilters")}
          </button>
        ) : domainsUnavailable ? (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          >
            {t("common.actions.retry")}
          </button>
        ) : canCreate ? (
          <button
            type="button"
            onClick={onCreate}
            className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          >
            <PlusIcon className="h-5 w-5" aria-hidden="true" />
            {t("models.create")}
          </button>
        ) : (
          <Link
            href="/domains"
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          >
            {t("models.domainManagement")}
          </Link>
        )}
      </div>
    </div>
  );
}

export function ModelCatalogLoadError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations();
  return (
    <div className="rounded-xl border border-gray-200 bg-white px-6 py-12 text-center shadow-sm">
      <h2 className="text-lg font-semibold text-gray-900">
        {t("models.catalogLoadTitle")}
      </h2>
      <p className="mt-2 text-sm text-gray-600">
        {t("models.catalogLoadDescription")}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-5 rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
      >
        {t("common.actions.retry")}
      </button>
    </div>
  );
}
