"use client";
import { useTranslations } from "next-intl";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { useAuth } from "@/context";
import { hasOrganizationDataAccess } from "@/lib/accountAccess";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import apiClient from "@/api/axios";
import type { AssessmentResponse, MaturityModelSummary } from "@/api/types";
import { buildDraftSelection, type DraftSelection } from "@/components/assessment/DraftSelectionModal";
import { assessmentHref } from "@/app/assessment/sharedAssessments";

export default function useModelAssessmentStart() {
  const router = useRouter(); const { user } = useAuth(); const t = useTranslations("errors");
  const canStart = hasOrganizationDataAccess(user) && user?.organizationAdministrator === true;
  const [selectedModel, setSelectedModel] = useState<MaturityModelSummary | null>(null);
  const [selection, setSelection] = useState<DraftSelection | null>(null);
  const [checkingModelId, setCheckingModelId] = useState<number | null>(null);
  const [actionInProgress, setActionInProgress] = useState<number | "start-fresh" | null>(null);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const startAssessment = useCallback(async (model: MaturityModelSummary) => {
    if (!hasOrganizationDataAccess(user)) { setError("organizationAccessRequired"); return; }
    if (checkingModelId !== null) return;
    setCheckingModelId(model.id); setError(null);
    try {
      const response = await apiClient.get<AssessmentResponse[]>(`/api/v1/assessments/drafts/by-model-lineage/${model.id}`);
      const choices = buildDraftSelection(response.data, model.id);
      if (choices) { setSelectedModel(model); setSelection(choices); }
      else if (canStart && model.isActive) router.push(`/assessment/setup?modelId=${model.id}`);
      else setError(!model.isActive ? "sharedModelInactive" : "organizationAdminRequired");
    } catch (e) { setError(requestErrorKey(e,"draftCheckFailed")); }
    finally { setCheckingModelId(null); }
  }, [user, canStart, checkingModelId, router]);
  const continueDraft = (assessment: AssessmentResponse) => { setActionInProgress(assessment.id); router.push(assessmentHref(assessment)); };
  const startNew = () => { if (selectedModel && canStart) { setSelection(null); router.push(`/assessment/setup?modelId=${selectedModel.id}`); } };
  const closeSelection = () => { setSelectedModel(null); setSelection(null); setError(null); setActionInProgress(null); };
  return { selectedModel, selection, checkingModelId, actionInProgress, error: error ? t(error) : null, canStart, startAssessment, continueDraft, startNew, closeSelection };
}
