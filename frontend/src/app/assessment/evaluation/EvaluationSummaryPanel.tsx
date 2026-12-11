"use client";

import { useFormatter, useTranslations } from "next-intl";
import { formatAssessmentTimestamp } from "../assessmentDates";
import AssessmentCompletionResults from "../AssessmentCompletionResults";
import { CalendarDays, FileStack, Gauge, UserRound } from "lucide-react";
import { formatScore1ToN, formatLevelWithNumber } from "@/lib/maturityFormat";
import type { AssessmentDetail } from "./types";
import type { MaturityModel } from "@/api/types";

interface EvaluationSummaryPanelProps {
  assessment: AssessmentDetail;
  maturityModel: MaturityModel | null;
  evidenceCount: number;
}

export default function EvaluationSummaryPanel({
  assessment,
  maturityModel,
  evidenceCount,
}: EvaluationSummaryPanelProps) {
  const t = useTranslations("evaluation");
  const ta = useTranslations("assessment");
  const tm = useTranslations("models");
  const format = useFormatter();
  const scaleN = Math.max(2, maturityModel?.levels?.length ?? 5);
  const stats = [
    {
      label: t("respondent"),
      value: assessment.assessedOrganizationName || t("unknownUser"),
      icon: UserRound,
    },
    {
      label: t("submitted"),
      value: assessment.createdAt
        ? formatAssessmentTimestamp(format, assessment.createdAt, false)
        : ta("notAvailable"),
      icon: CalendarDays,
    },
    {
      label: t("preliminaryLevel"),
      value: assessment.scoreState === "withheld" ? ta("withheld") : formatLevelWithNumber(
        assessment.overallMaturityLevel,
        maturityModel?.levels ?? null,
        scaleN,
        values => t("levelWithNumber", values),
        ta("notAvailable")
      ),
      icon: Gauge,
    },
    {
      label: t("preliminaryScore"),
      value: assessment.scoreState === "withheld" ? ta("withheld") : formatScore1ToN(assessment.overallAverage, scaleN, format),
      icon: Gauge,
    },
    {
      label: t("evidenceCount"),
      value: format.number(evidenceCount),
      icon: FileStack,
    },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-1">
          <p className="text-xs font-semibold uppercase text-gray-500">
            {t("assessmentReview")}
          </p>
          <h2 className="text-lg font-semibold text-slate-900">
            {maturityModel?.name || tm("model")}
          </h2>
          <p className="text-sm text-gray-600">
            {assessment.domainName || maturityModel?.domain?.name || tm("unassignedDomain")}{" "}
            {assessment.maturityModelVersion || maturityModel?.version
              ? `/ ${t("version", { version: assessment.maturityModelVersion || maturityModel?.version || 0 })}`
              : ""}
          </p>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {stats.map((stat, index) => {
            const Icon = stat.icon;
            return (
              <div
                key={index}
                className="min-w-0"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-gray-500">
                  <Icon className="h-4 w-4" />
                  {stat.label}
                </div>
                <p className="mt-2 break-words text-sm font-semibold text-gray-950">
                  {stat.value}
                </p>
              </div>
            );
          })}
        </div>

      </section>
      <AssessmentCompletionResults elements={assessment.elementResults} />
    </div>
  );
}

