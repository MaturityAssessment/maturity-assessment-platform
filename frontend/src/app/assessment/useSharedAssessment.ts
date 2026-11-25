"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import apiClient from "@/api/axios";
import { organizationError } from "@/api/organizations";
import type { AssessmentResponse } from "@/api/types";
import type { AssessmentPracticeStep } from "./AssessmentStep";
import type { SharedSaveSnapshot } from "./useAssessmentAutosave";
import { buildEvidencePayload, getPracticeEvidenceField } from "./assessmentEvidence";
import { practiceResponses, type CollaborationState, type PracticeLease } from "./sharedAssessments";

type Options = {
  assessment: AssessmentResponse | null;
  activePracticeId?: number;
  steps: AssessmentPracticeStep[];
  flush: () => Promise<boolean>;
  hasUnsaved: () => boolean;
  onRefresh: (assessment: AssessmentResponse, preservePracticeId?: number) => void;
};
export default function useSharedAssessment(options: Options) {
  const latest = useRef(options); latest.current = options;
  const [state, setState] = useState<CollaborationState | null>(null);
  const [lease, setLease] = useState<PracticeLease | null>(null);
  const leaseRef = useRef<PracticeLease | null>(null);
  const loseRef = useRef<(message: string) => void>(() => {});
  const recovery = useRef<PracticeLease | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const assessmentId = options.assessment?.shared ? options.assessment.id : null;
  const activeToken = lease?.token;
  const base = assessmentId ? `/api/v1/assessments/${assessmentId}` : "";
  const refresh = useCallback(async () => {
    if (!base) return;
    const startingToken = leaseRef.current?.token;
    const [collaboration, snapshot] = await Promise.all([
      apiClient.get<CollaborationState>(`${base}/collaboration`), apiClient.get<AssessmentResponse>(base),
    ]);
    setState(collaboration.data);
    const current = leaseRef.current;
    const moduleId = latest.current.steps.find(s => s.practice.id === current?.practiceId)?.module.id;
    if (current && startingToken === current.token && (!snapshot.data.permissions?.canEditResponses ||
        !snapshot.data.permissions.assignedModuleIds.includes(moduleId!) ||
        new Date(current.expiresAt).getTime() <= Date.now() ||
        !["DRAFT", "CHANGES_REQUESTED"].includes(snapshot.data.status || ""))) {
      loseRef.current("Your editing authority ended or the assessment was submitted.");
    }
    latest.current.onRefresh(snapshot.data, leaseRef.current?.practiceId ?? recovery.current?.practiceId);
  }, [base]);
  const lose = useCallback((message: string) => {
    if (leaseRef.current && latest.current.hasUnsaved()) recovery.current = leaseRef.current;
    leaseRef.current = null; setLease(null);
    setError(`${message} Unsaved work has been kept in this tab and was not marked saved.`);
  }, []);
  loseRef.current = lose;
  useEffect(() => {
    if (!base) return;
    let active = true;
    const poll = async () => {
      try { if (active) await refresh(); }
      catch (e) {
        if (!active) return;
        const status = (e as { response?: { status?: number } }).response?.status;
        if (leaseRef.current && (status === 401 || status === 403)) loseRef.current(organizationError(e));
        else setError(organizationError(e));
      }
    };
    void poll(); const timer = setInterval(() => void poll(), 8000);
    return () => { active = false; clearInterval(timer); };
  }, [base, refresh]);
  useEffect(() => {
    if (!base || !activeToken) return;
    const heartbeat = async () => {
      const current = leaseRef.current; if (!current) return;
      try {
        const response = await apiClient.put<PracticeLease>(`${base}/practices/${current.practiceId}/lease`, { token: current.token });
        if (leaseRef.current?.token === current.token) {
          // A save can increment the revision while this heartbeat is in flight.
          leaseRef.current = { ...response.data, revision: Math.max(response.data.revision, leaseRef.current.revision),
            expiresAt: response.data.expiresAt > leaseRef.current.expiresAt ? response.data.expiresAt : leaseRef.current.expiresAt };
          setLease(leaseRef.current);
        }
      } catch (e) { if (leaseRef.current?.token === current.token) lose(organizationError(e)); }
    };
    const timer = setInterval(() => void heartbeat(), 25000);
    return () => clearInterval(timer);
  }, [base, activeToken, lose]);
  const leave = useCallback(async () => {
    const current = leaseRef.current;
    if (!current) return !recovery.current;
    if (!await latest.current.flush()) return false;
    try {
      await apiClient.post(`${base}/practices/${current.practiceId}/lease/release`, { token: current.token });
      if (leaseRef.current?.token === current.token) { leaseRef.current = null; setLease(null); }
      setError(null); await refresh(); return true;
    } catch (e) { lose(organizationError(e)); return false; }
  }, [base, lose, refresh]);
  const leavingRef = useRef(false);
  useEffect(() => {
    if (!lease || options.activePracticeId === lease.practiceId || leavingRef.current) return;
    leavingRef.current = true;
    void leave().finally(() => { leavingRef.current = false; });
  }, [options.activePracticeId, lease, leave]);
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (latest.current.hasUnsaved()) { event.preventDefault(); event.returnValue = ""; }
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, []);
  const acquire = async (practiceId: number) => {
    if (busy) return;
    if (leaseRef.current) { setError("Save and leave the current practice first."); return; }
    if (recovery.current && recovery.current.practiceId !== practiceId) { setError("Recover or discard your unsaved work in the previous practice first."); return; }
    setBusy(true); setError(null);
    try {
      const response = await apiClient.post<PracticeLease>(`${base}/practices/${practiceId}/lease`);
      leaseRef.current = response.data;
      const snapshot = await apiClient.get<AssessmentResponse>(base);
      const preserve = recovery.current?.practiceId === practiceId;
      if (preserve && recovery.current!.revision !== response.data.revision &&
          !window.confirm("This practice has changed since your session ended. Restore your unsaved work over the latest saved version? Cancel loads the current saved version.")) recovery.current = null;
      latest.current.onRefresh(snapshot.data, recovery.current?.practiceId);
      recovery.current = null; setLease(response.data);
    } catch (e) {
      const current = leaseRef.current;
      if (current) { void apiClient.post(`${base}/practices/${current.practiceId}/lease/release`, { token: current.token }); leaseRef.current = null; }
      setError(organizationError(e));
    } finally { setBusy(false); }
  };
  const saveSnapshot = useCallback(async (snapshot: SharedSaveSnapshot): Promise<AssessmentResponse> => {
    const current = leaseRef.current;
    if (!current) throw new Error("Your editing session ended. Reacquire it to save the work retained in this tab.");
    const step = latest.current.steps.find(s => s.practice.id === current.practiceId);
    if (!step) throw new Error("Practice is unavailable.");
    const responses = practiceResponses(snapshot.questionResponses, new Set(step.practice.questions.map(q => q.id!)));
    const evidenceField = getPracticeEvidenceField(current.practiceId);
    const evidence = new Map([[evidenceField, snapshot.evidenceFiles.get(evidenceField) ?? []]]);
    const { metadata, uploads } = buildEvidencePayload(evidence);
    const payload = new FormData();
    payload.append("practice", JSON.stringify({ token: current.token, revision: current.revision, questionResponses: responses,
      respondentUpdatedResponseKeys: snapshot.respondentUpdatedResponseKeys.filter(key => step.practice.questions.some(q => key.endsWith(`_${current.practiceId}_${q.id}`))),
    }));
    payload.append("evidenceMetadata", JSON.stringify(metadata));
    uploads.forEach(({ itemKey, file }) => { payload.append("evidenceFile", file); payload.append("evidenceFileKey", itemKey); });
    try {
      const response = await apiClient.put<{ assessment: AssessmentResponse; lease: PracticeLease }>(`${base}/practices/${current.practiceId}`, payload);
      if (leaseRef.current?.token !== current.token) throw new Error("Editing session ended while saving. Refresh to check saved content.");
      leaseRef.current = response.data.lease;
      setLease(response.data.lease);
      return response.data.assessment;
    } catch (e) {
      const status = (e as { response?: { status?: number } })?.response?.status;
      if (status === 401 || status === 403 || status === 409) lose(organizationError(e));
      throw e;
    }
  }, [base, lose]);
  const discardRecovery = async () => {
    if (!window.confirm("Discard the unsaved work retained in this tab and load current saved content?")) return;
    recovery.current = null; setError(null); await refresh();
  };
  return { state, lease, error, busy, refresh, acquire, leave, saveSnapshot, discardRecovery,
    hasRecovery: Boolean(recovery.current),
    canEditPractice: Boolean(lease && lease.practiceId === options.activePracticeId && new Date(lease.expiresAt).getTime() > Date.now()),
  };
}
