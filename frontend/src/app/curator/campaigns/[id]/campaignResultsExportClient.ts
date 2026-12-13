"use client";

import * as XLSX from "xlsx";
import type { CampaignTranslator } from "../campaignStages";
import type { CampaignDetail, CampaignResults } from "@/api/types";

export function exportCampaignResults(
  campaign: CampaignDetail,
  results: CampaignResults,
  scaleMax: number,
  t?: CampaignTranslator
) {
  XLSX.writeFile(createCampaignResultsWorkbook(campaign, results, scaleMax, t), `${slug(campaign.name)}-campaign-results.xlsx`, { compression: true });
}

export function createCampaignResultsWorkbook(campaign: CampaignDetail, results: CampaignResults, scaleMax: number, t?: CampaignTranslator) {
  const resultScaleMax = results.scoreScaleMaximum ?? scaleMax;
  const workbook = XLSX.utils.book_new();
  workbook.Props = {
    Title: `${campaign.name} aggregate results`,
    Subject: "Aggregated final campaign assessment results",
    CreatedDate: new Date(),
  };

  const summary = XLSX.utils.aoa_to_sheet([
    ["Campaign aggregate results"],
    [],
    ["Campaign", campaign.name],
    ["Maturity model", campaign.maturityModelName],
    ["Model version", campaign.maturityModelVersion],
    ["Requested assignments", results.requestedAssignmentCount],
    [t?.("campaignKind") ?? "Campaign kind", campaign.kind === "LEGACY_ARCHIVE" ? t?.("legacyArchive") ?? "Legacy archive" : t?.("organizationCampaign") ?? "Organization campaign"],
    [t?.("metricTiming") ?? "Contributor metric timing", results.frozenMetrics ? t?.("metricsRecorded") ?? "Recorded at finalization or archive" : t?.("metricsCurrent") ?? "Current"],
    [t?.("historicalContributors") ?? "Historical saved contributors", results.historicalContributorCount ?? 0],
    ["Participating organizations", results.participatingOrganizationCount],
    ["Invited people", results.invitedPeopleCount],
    ["Active collaborators", results.activeCollaboratorCount],
    ["Returned assessments", results.returnedAssessmentCount],
    ["Completion rate", results.completionRate],
    ["Included final results", results.includedResultCount],
    ["Withheld final results", results.withheldResultCount],
    ["Unavailable final results", results.unavailableResultCount],
    ["Submitted responses", results.submittedParticipantCount],
    ["Evaluated responses", results.evaluatedParticipantCount],
    ["Overall display score (1–N)", results.overallAverage ?? "Unavailable"],
    ["Overall normalized score (0–1)", results.overallNormalizedScore ?? "Unavailable"],
    ["Scale maximum", resultScaleMax],
  ]);
  summary["!cols"] = [{ wch: 28 }, { wch: 65 }];
  XLSX.utils.book_append_sheet(workbook, summary, "Summary");

  const requests = XLSX.utils.json_to_sheet((campaign.participants ?? []).filter(p => p.included !== false).map((request) => ({
    "Assignment ID": request.id,
    "Assignment target": request.recipientRejected ? "Rejected account" : request.displayName || request.organizationName || request.email,
    "Invitation": request.recipientRejected ? "Account rejected — invitation cannot be accepted" : request.invitationStatus,
    "Assessment ID": request.assessmentId ?? "",
  })));
  XLSX.utils.book_append_sheet(workbook, requests, "Requested assignments");

  const participantSheet = XLSX.utils.json_to_sheet(
    results.participants.map((participant) => ({
      "Assignment target": participant.displayName || participant.organizationName || participant.email,
      "Assignment ID": participant.participantId,
      "Score state": participant.scoreState,
      "Target outcome": participant.targetStatus ?? "Not evaluated",
      "Assessment ID": participant.assessmentId,
      "Maturity level": participant.overallMaturityLevel || "Not available",
      "Final score": participant.overallScore ?? (participant.scoreState === "withheld" ? "Withheld" : "Not available"),
      "Scale maximum": resultScaleMax,
      Evaluated: participant.evaluatedAt
        ? new Date(participant.evaluatedAt).toLocaleString()
        : "",
    }))
  );
  participantSheet["!cols"] = [
    { wch: 38 },
    { wch: 16 },
    { wch: 24 },
    { wch: 14 },
    { wch: 16 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(workbook, participantSheet, "Assignments");

  const dimensionSheet = XLSX.utils.json_to_sheet(
    results.dimensions.map((dimension) => ({
      Dimension: dimension.dimensionName,
      "Average display score (1–N)": dimension.averageScore ?? "Not available",
      "Average normalized score (0–1)": dimension.averageNormalizedScore ?? "",
      "Minimum normalized score (0–1)": dimension.minNormalizedScore ?? "",
      "Maximum normalized score (0–1)": dimension.maxNormalizedScore ?? "",
      "Target normalized score (0–1)": dimension.targetNormalizedScore ?? "",
      "Withheld results": dimension.withheldResultCount,
      "Unavailable results": dimension.unavailableResultCount,
      "Scale maximum": resultScaleMax,
      "Evaluated responses": dimension.responseCount,
    }))
  );
  dimensionSheet["!cols"] = [
    { wch: 32 },
    { wch: 16 },
    { wch: 16 },
    { wch: 22 },
  ];
  XLSX.utils.book_append_sheet(workbook, dimensionSheet, "Dimensions");

  const levelSheet = XLSX.utils.json_to_sheet(
    results.maturityLevels.map((level) => ({
      "Maturity level": level.maturityLevel,
      Assessments: level.participantCount,
      Percentage: level.percentage / 100,
    }))
  );
  levelSheet["!cols"] = [{ wch: 28 }, { wch: 16 }, { wch: 16 }];
  for (let row = 2; row <= results.maturityLevels.length + 1; row += 1) {
    const cell = levelSheet[`C${row}`];
    if (cell) cell.z = "0.0%";
  }
  XLSX.utils.book_append_sheet(workbook, levelSheet, "Maturity levels");

  return workbook;
}

function slug(value: string) {
  return (
    value
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "campaign"
  );
}
