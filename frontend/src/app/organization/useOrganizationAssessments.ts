"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import apiClient from "@/api/axios";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import type { AssessmentResponse, MaturityModelSummary } from "@/api/types";
import type { CollaborationPerson, CollaborationState } from "@/app/assessment/sharedAssessments";
import { latestResultsByModel, teamAssessmentsInProgress } from "./organizationView";

/** Organization assessments for the overview: shared work in progress and the latest result per model. */
export default function useOrganizationAssessments(organizationId: number | undefined) {
  const [assessments, setAssessments] = useState<AssessmentResponse[]>([]);
  const [models, setModels] = useState<Record<number, MaturityModelSummary>>({});
  const [teams, setTeams] = useState<Record<number, CollaborationPerson[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<RequestErrorKey | null>(null);

  const load = useCallback(async () => {
    if (organizationId == null) return;
    try {
      const [visible, modelList] = await Promise.all([
        apiClient.get<AssessmentResponse[]>("/api/v1/assessments/visible"),
        apiClient.get<MaturityModelSummary[]>("/api/v1/maturity-model"),
      ]);
      setAssessments(visible.data);
      setModels(Object.fromEntries(modelList.data.map(model => [model.id, model])));
      setError(null);
      const inProgress = teamAssessmentsInProgress(visible.data, organizationId);
      const states = await Promise.allSettled(inProgress.map(item => apiClient.get<CollaborationState>(`/api/v1/assessments/${item.id}/collaboration`)));
      setTeams(Object.fromEntries(states.flatMap((state, index) => {
        if (state.status !== "fulfilled") return [];
        const people = new Map<number, CollaborationPerson>();
        if (inProgress[index].moduleAssignmentsEnabled) state.value.data.assignments.forEach(assignment => assignment.people.forEach(person => people.set(person.id, person)));
        else state.value.data.contributors?.forEach(module => module.people.forEach(person => people.set(person.userId, { id: person.userId, name: person.name, email: "", organizationName: person.organizationName })));
        return [[inProgress[index].id, [...people.values()]]];
      })));
    } catch (loadError) {
      setError(requestErrorKey(loadError, "organizationAssessmentsLoad"));
    } finally { setLoading(false); }
  }, [organizationId]);

  useEffect(() => { void load(); }, [load]);

  const inProgress = useMemo(() => teamAssessmentsInProgress(assessments, organizationId), [assessments, organizationId]);
  const latestResults = useMemo(() => latestResultsByModel(assessments, organizationId, assessment => {
    const model = assessment.maturityModelId ? models[assessment.maturityModelId] : undefined;
    return String(model?.baseModelId ?? model?.id ?? assessment.maturityModelId ?? `assessment-${assessment.id}`);
  }), [assessments, models, organizationId]);

  return { inProgress, latestResults, models, teams, loading, error, reload: load };
}
