import type { Evidence } from "@/api/types";
import type { AssessmentPracticeStep } from "./AssessmentStep";

export function buildAssessmentEvidenceExportData(evidence: Evidence[], practiceSteps: AssessmentPracticeStep[]) {
  const steps = new Map(practiceSteps.filter(step => step.module.visible !== false && step.practice.id != null).map(step => [step.practice.id!, step]));
  const usedPaths = new Set(["evidence/index.csv"]);
  const seen = new Set<number>();
  return evidence.flatMap(item => {
    const step = steps.get(item.practiceId);
    if (!step || seen.has(item.id)) return [];
    seen.add(item.id);
    const indicator = step.practice.evidenceRequirements?.find(requirement => requirement.code === item.requirementCode)?.name
      || item.requirementCode?.trim() || "Additional evidence";
    const archivePath = item.evidenceType === "URL" ? null : uniqueEvidencePath(
      item.evidenceType === "TEXT" ? `${indicator}.txt` : item.fileName || "evidence-file", usedPaths,
    );
    return [{
      id: item.id,
      type: item.evidenceType,
      dimensionId: step.dimension.id ?? "",
      dimension: step.dimension.name,
      moduleCode: step.module.code ?? "",
      module: step.module.name,
      practiceId: item.practiceId,
      practiceCode: step.practice.code ?? "",
      practice: step.practice.name,
      indicator,
      source: archivePath || item.url?.trim() || "Link not available",
      archivePath,
      description: item.description || "",
      collectedAt: item.collectedAt || "",
      referencedQuestionIds: item.referencedQuestionIds ?? [],
      questions: step.practice.questions.filter(question => question.id != null && item.referencedQuestionIds?.includes(question.id)).map(question => question.text),
    }];
  });
}

export type AssessmentExportEvidence = ReturnType<typeof buildAssessmentEvidenceExportData>[number];

/** Use names from the original upload, with safe, unique paths when extracted. */
function uniqueEvidencePath(name: string, usedPaths: Set<string>) {
  const leaf = (name.split(/[\\/]/).pop() || "evidence-file")
    .normalize("NFC").replace(/[<>:"|?*\u0000-\u001f\u007f]/g, "_").replace(/^[.\s]+|[.\s]+$/g, "") || "evidence-file";
  const dot = leaf.lastIndexOf(".");
  const extension = dot > 0 ? leaf.slice(dot).slice(0, 20) : "";
  let stem = (dot > 0 ? leaf.slice(0, dot) : leaf).slice(0, 120);
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(stem)) stem = `_${stem}`;
  let path = `evidence/${stem}${extension}`;
  let suffix = 2;
  while (usedPaths.has(path.toLowerCase())) path = `evidence/${stem} (${suffix++})${extension}`;
  usedPaths.add(path.toLowerCase());
  return path;
}

export function formatExportEvidenceContext(items: AssessmentExportEvidence[], questionId?: number) {
  const describe = (item: AssessmentExportEvidence) => `${item.indicator === "Additional evidence" ? "" : `${item.indicator}: `}${item.source}${item.description.trim() ? ` — ${item.description.trim()}` : ""}`;
  const linked = items.filter(item => questionId != null && item.referencedQuestionIds.includes(questionId));
  const general = items.filter(item => item.referencedQuestionIds.length === 0);
  return [
    linked.length ? `Linked to this question: ${linked.map(describe).join("\n")}` : "",
    general.length ? `General practice evidence: ${general.map(describe).join("\n")}` : "",
  ].filter(Boolean).join("\n");
}

export function readableExportEvidence(item: AssessmentExportEvidence) {
  return {
    indicator: item.indicator,
    type: item.type === "FILE" ? "File" : item.type === "URL" ? "Link" : "Note",
    source: item.source,
    ...(item.description ? { description: item.description } : {}),
    ...(item.collectedAt ? { collectedOn: item.collectedAt } : {}),
    ...(item.questions.length ? { linkedQuestions: item.questions } : {}),
  };
}

export function assessmentEvidenceExportRows(items: AssessmentExportEvidence[]): string[][] {
  return [
    ["Dimension", "Module", "Practice", "Indicator", "Type", "File or link", "Description", "Collected on", "Linked questions"],
    ...items.map(item => [item.dimension, item.module, item.practice, item.indicator, readableExportEvidence(item).type,
      item.source, item.description, item.collectedAt, item.questions.join("\n") || "General practice evidence"]),
  ];
}
