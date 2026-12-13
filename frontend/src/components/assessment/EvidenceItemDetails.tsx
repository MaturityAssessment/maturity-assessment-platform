"use client";
import { formatCalendarDate } from "@/app/assessment/assessmentDates";
import { useFormatter } from "next-intl";

import type { RequestIssue } from "@/i18n/requestError";
import { useTranslations } from "next-intl";

import apiClient from "@/api/axios";
import type { AssessmentEvidenceInputItem } from "@/api/types";
import { isPlainEvidenceNote } from "@/app/assessment/assessmentEvidence";
import { freshnessLabel } from "@/app/assessment/evidenceLifecycle";
import { evidenceItemLabel } from "@/app/assessment/evidenceReferences";
import { Button } from "@/components/ui/button";
import { Download, ExternalLink } from "lucide-react";
import { useState } from "react";
import { EvidenceQuestionReferenceChips, type EvidenceReferenceProps } from "./EvidenceQuestionReferences";

export async function downloadEvidenceItem(item: AssessmentEvidenceInputItem) {
  let blob: Blob;
  if (item.file) blob = item.file;
  else {
    if (!item.evidenceId) return;
    const context = new URLSearchParams(window.location.search);
    const campaignId = context.has("draftId") ? null : context.get("campaignId");
    const response = await apiClient.get(campaignId
      ? `/api/v1/campaign-response/${campaignId}/evidence/${item.evidenceId}/download`
      : `/api/v1/evidence/${item.evidenceId}/download`, { responseType: "blob" });
    blob = response.data;
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = item.fileName || `evidence-${item.evidenceId}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export default function EvidenceItemDetails({ item, questions, inactiveQuestionIds, onDownload, evidenceRequirements = [], currentEvidenceFreshness, historicalEvidenceValidity }: EvidenceReferenceProps & {
  item: AssessmentEvidenceInputItem; onDownload?: () => void;
}) {
  const format = useFormatter();
  const te = useTranslations("evidence");
  const errors = useTranslations("errors");
  const [error, setError] = useState<RequestIssue | null>(null);
  const current = currentEvidenceFreshness?.indicators.flatMap(item => item.records).find(record => record.evidenceId === item.evidenceId && record.collectedAt === (item.collectedAt || null));
  const historical = historicalEvidenceValidity?.indicators.flatMap(item => item.records).find(record => record.evidenceId === item.evidenceId && record.collectedAt === (item.collectedAt || null));
  return <div className="space-y-3">
    <p className="break-words text-sm font-medium text-slate-900">{evidenceItemLabel(te, item)}</p>
    {item.description && <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">{item.description}</p>}
    {(!isPlainEvidenceNote(item) || item.collectedAt) && <p className="text-xs text-slate-500">{te("evidenceDateLabel")} {item.collectedAt ? formatCalendarDate(format, item.collectedAt) : te("unknown")}</p>}
    {current && <p className={`text-xs ${current.status === "OUTDATED" ? "text-amber-800" : "text-slate-500"}`}>{te("todayLabel")} {freshnessLabel(te, current.status)}{current.validThrough ? te("validThrough", { date: formatCalendarDate(format, current.validThrough) }) : ""}</p>}
    {historical && <p className="text-xs text-slate-500">{te("historicalRecord", { date: formatCalendarDate(format, historicalEvidenceValidity!.evaluatedOn), status: freshnessLabel(te, historical.status) })}</p>}
    {item.requirementCode && <p className="text-xs text-indigo-700">{te("requirementLabel")} {evidenceRequirements.find(requirement => requirement.code === item.requirementCode)?.name || item.requirementCode}</p>}
    <EvidenceQuestionReferenceChips questions={questions} inactiveQuestionIds={inactiveQuestionIds} referencedQuestionIds={item.referencedQuestionIds} />
    {item.type === "file" && <Button type="button" variant="outline" size="sm" onClick={async () => {
      setError(null);
      try { if (onDownload) onDownload(); else await downloadEvidenceItem(item); }
      catch { setError({ key: "evidenceDownload" }); }
    }}><Download aria-hidden="true" className="h-4 w-4" /> {te("download")}</Button>}
    {item.type === "link" && item.url.startsWith("https://") && <Button type="button" variant="outline" size="sm" asChild>
      <a href={item.url} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden="true" className="h-4 w-4" /> {te("openLink")}</a>
    </Button>}
    {error && <p role="alert" className="text-sm text-red-700">{errors(error.key, error.values)}</p>}
  </div>;
}
