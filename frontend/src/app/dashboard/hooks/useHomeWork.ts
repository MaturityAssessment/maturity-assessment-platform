"use client";

import { useEffect, useState } from "react";
import apiClient from "@/api/axios";
import type { AssessmentLog, AssessmentLogPage, MaturityModel } from "@/api/types";
import type { CollaborationState } from "@/app/assessment/sharedAssessments";
import {
  buildWorkDetail,
  HOME_UPDATE_LIMIT,
  mergeUpdates,
  summarizeUpdates,
  withResultUpdate,
  type HomeUpdate,
  type HomeWorkDetail,
  type HomeWorkItem,
} from "../homeWork";

type HomeWorkDetails = {
  details: Record<number, HomeWorkDetail>;
  updates: HomeUpdate[];
  /** True while details for the current assessment snapshot are loading. */
  loading: boolean;
};

const EMPTY: HomeWorkDetails = { details: {}, updates: [], loading: false };
const LOADING: HomeWorkDetails = { ...EMPTY, loading: true };
type HomeWorkSnapshot = { items: HomeWorkItem[]; userId?: number; value: HomeWorkDetails };

/** Fetch status events directly so answer edits cannot crowd them out of the newest page. */
async function statusLogs(base: string): Promise<AssessmentLog[]> {
  const entries: AssessmentLog[] = [];
  for (let page = 0; ; page++) {
    const { data } = await apiClient.get<AssessmentLogPage>(`${base}/logs`, { params: { page, category: "STATUS_UPDATES" } });
    entries.push(...data.entries);
    // One extra group closes the fifth group, even when joins or assignments span pages.
    if (!data.hasMore || summarizeUpdates(entries, HOME_UPDATE_LIMIT + 1).length > HOME_UPDATE_LIMIT) return entries;
  }
}

/**
 * Loads what Home needs beyond the assessment list: for work still being answered, each model's
 * structure and the module assignments; for every item, the log behind Status updates. A failed
 * request only leaves that item with its summary, so Home never blocks on it.
 */
export default function useHomeWork(items: HomeWorkItem[], userId?: number): HomeWorkDetails {
  const [snapshot, setSnapshot] = useState<HomeWorkSnapshot | null>(null);

  useEffect(() => {
    if (!items.length) { setSnapshot(null); return; }
    let cancelled = false;

    void (async () => {
      const active = items.filter(item => item.stage === "answering" || item.stage === "changes");
      const modelIds = [...new Set(active.map(item => item.assessment.maturityModelId).filter((id): id is number => id != null))];
      const models = new Map<number, MaturityModel>();
      await Promise.allSettled(modelIds.map(async id => {
        models.set(id, (await apiClient.get<MaturityModel>(`/api/v1/maturity-model/${id}`)).data);
      }));

      const details: Record<number, HomeWorkDetail> = {};
      const updates: HomeUpdate[][] = [];
      await Promise.allSettled(items.map(async item => {
        const { assessment } = item;
        const base = `/api/v1/assessments/${assessment.id}`;
        const model = active.includes(item) && assessment.maturityModelId != null ? models.get(assessment.maturityModelId) : undefined;
        const [collaboration, logs] = await Promise.allSettled([
          model ? apiClient.get<CollaborationState>(`${base}/collaboration`).then(response => response.data) : Promise.resolve(null),
          statusLogs(base),
        ]);
        if (model) details[assessment.id] = buildWorkDetail(assessment, model, collaboration.status === "fulfilled" ? collaboration.value : null);
        updates.push(withResultUpdate(item, logs.status === "fulfilled" ? summarizeUpdates(logs.value) : []));
      }));

      if (!cancelled) setSnapshot({ items, userId, value: { details, updates: mergeUpdates(updates), loading: false } });
    })();

    return () => { cancelled = true; };
    // Focus refreshes the assessment list, including assignments that do not change updatedAt.
  }, [items, userId]);

  if (!items.length) return EMPTY;
  // Never recommend a practice using details from an older permission snapshot.
  return snapshot?.items === items && snapshot.userId === userId ? snapshot.value : LOADING;
}
