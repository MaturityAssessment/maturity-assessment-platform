"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import type { AssessmentResponse } from "@/api/types";
import { campaignHref } from "@/app/organization/campaigns/campaignParticipation";
import { useAuth } from "@/context";

/** One consistent campaign line on work cards, assessment tables and the assessment itself. */
export default function AssessmentCampaignContext({ assessment, showDeadline = true, onOpenCampaign }: {
  assessment: AssessmentResponse; showDeadline?: boolean;
  onOpenCampaign?: (campaignId: number, assignmentId?: number | null) => void;
}) {
  const t = useTranslations("participation");
  const format = useFormatter();
  const { user } = useAuth();
  if (!assessment.campaignId || !assessment.campaignName) return null;
  const belongsToOrganization = !assessment.assessedOrganizationId || assessment.assessedOrganizationId === user?.organizationId;
  const deadline = showDeadline && assessment.status === "DRAFT" && assessment.campaignEndsAt;
  const actionClass = "rounded text-left font-semibold text-indigo-700 underline decoration-indigo-200 underline-offset-2 hover:decoration-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300";
  return (
    <p className="mt-1.5 break-words text-xs leading-5 text-slate-600">
      {t("campaignLabel")}{" "}
      {belongsToOrganization ? onOpenCampaign
        ? <button type="button" className={actionClass} onClick={() => onOpenCampaign(assessment.campaignId!, assessment.campaignParticipantId)}>{assessment.campaignName}</button>
        : <Link href={campaignHref(assessment.campaignId, assessment.campaignParticipantId)} className={actionClass}>{assessment.campaignName}</Link>
        : assessment.campaignName}
      {deadline && <span> · {t("deadline", { date: format.dateTime(new Date(deadline), { day: "numeric", month: "short", year: "numeric" }) })}</span>}
    </p>
  );
}
