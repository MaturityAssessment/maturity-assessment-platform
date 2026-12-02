"use client";

import { useTranslations, useFormatter } from "next-intl";
import { MaturityModelSummary } from "@/api/types";
import type { MaturityModelGroup } from "@/app/maturity-models/catalog";
import { Badge } from "@/components/ui/badge";

export function ModelStatus({ group }: { group: MaturityModelGroup }) {
  const t = useTranslations();
  const format = useFormatter();
  return (
    <Badge color={group.activeVersion ? "emerald" : "gray"} dot outlined className="font-medium">
      {group.activeVersion ? t("models.active") : t("models.noActiveVersion")}
    </Badge>
  );
}

export function ModelMetrics({ model }: { model: MaturityModelSummary }) {
  const t = useTranslations();
  const format = useFormatter();
  const metrics = [
    ["levels", model.levelCount],
    ["dimensions", model.dimensionCount],
    ["modules", model.moduleCount],
    ["questions", model.totalQuestions],
  ] as const;

  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
      {metrics.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-gray-500">{t(`models.${label}`)}</dt>
          <dd className="mt-0.5 text-base font-semibold tabular-nums text-gray-900">
            {format.number(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
