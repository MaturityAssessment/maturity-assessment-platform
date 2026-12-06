"use client";

import { useEffect, useMemo, useState } from "react";
import apiClient from "@/api/axios";
import type { AssessmentLogPage, MaturityModel } from "@/api/types";
import type { CollaborationState } from "@/app/assessment/sharedAssessments";
import {
  buildWorkDetail,
  mergeActivity,
  questionModules,
  summarizeActivity,
  type HomeActivity,
  type HomeWorkDetail,
  type HomeWorkItem,
} from "../homeWork";

type HomeWorkDetails = {
  details: Record<number, HomeWorkDetail>;
  activity: HomeActivity[];
  /** True while details for the current assessment snapshot are loading. */
  loading: boolean;
};

const EMPTY: HomeWorkDetails = { details: {}, activity: [], loading: false };
const LOADING: HomeWorkDetails = { ...EMPTY, loading: true };
type HomeWorkSnapshot = { items: HomeWorkItem[]; userId?: number; value: HomeWorkDetails };

/**
 * Loads what the work cards need beyond the assessment list: each model's structure, and for
 * team work the module assignments and the log behind Team activity. A failed request only
 * leaves that card with its summary, so Home never blocks on it.
 */
export default function useHomeWork(items: HomeWorkItem[], userId?: number): HomeWorkDetails {
  const active = useMemo(
    () => items.filter(item => item.stage === "answering" || item.stage === "changes"),
    [items],
  );
  const [snapshot, setSnapshot] = useState<HomeWorkSnapshot | null>(null);

  useEffect(() => {
    if (!active.length) { setSnapshot(null); return; }
    let cancelled = false;

    void (async () => {
      const modelIds = [...new Set(active.map(item => item.assessment.maturityModelId).filter((id): id is number => id != null))];
      const models = new Map<number, MaturityModel>();
      await Promise.allSettled(modelIds.map(async id => {
        models.set(id, (await apiClient.get<MaturityModel>(`/api/v1/maturity-model/${id}`)).data);
      }));

      const details: Record<number, HomeWorkDetail> = {};
      const activity: HomeActivity[][] = [];
      await Promise.allSettled(active.map(async ({ assessment }) => {
        const model = assessment.maturityModelId != null ? models.get(assessment.maturityModelId) : undefined;
        if (!model) return;
        if (!assessment.shared) { details[assessment.id] = buildWorkDetail(assessment, model, null); return; }
        const base = `/api/v1/assessments/${assessment.id}`;
        const [collaboration, logs] = await Promise.allSettled([
          apiClient.get<CollaborationState>(`${base}/collaboration`),
          apiClient.get<AssessmentLogPage>(`${base}/logs`, { params: { page: 0 } }),
        ]);
        details[assessment.id] = buildWorkDetail(assessment, model, collaboration.status === "fulfilled" ? collaboration.value.data : null);
        if (logs.status === "fulfilled") activity.push(summarizeActivity(logs.value.data.entries, questionModules(model), userId));
      }));

      if (!cancelled) setSnapshot({ items: active, userId, value: { details, activity: mergeActivity(activity), loading: false } });
    })();

    return () => { cancelled = true; };
    // Focus refreshes the assessment list, including assignments that do not change updatedAt.
  }, [active, userId]);

  if (!active.length) return EMPTY;
  // Never recommend a practice using details from an older permission snapshot.
  return snapshot?.items === active && snapshot.userId === userId ? snapshot.value : LOADING;
}
