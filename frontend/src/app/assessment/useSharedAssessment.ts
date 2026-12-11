"use client";
import { canEditModule } from "./sharedAssessments";
import apiClient from "@/api/axios";
import type { AssessmentResponse } from "@/api/types";
import { ACCESS_TOKEN_STORAGE_KEY } from "@/config/authStorage";
import { requestErrorKey, type RequestIssue } from "@/i18n/requestError";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { buildEvidencePayload, getPracticeEvidenceField } from "./assessmentEvidence";
import type { AssessmentPracticeStep } from "./AssessmentStep";
import { practiceResponses, type CollaborationState, type PracticeLease } from "./sharedAssessments";
import type { SharedSaveSnapshot } from "./useAssessmentAutosave";

/** Holding a practice without any input for this long saves and releases it. */
export const SHARED_IDLE_RELEASE_MS = 10 * 60 * 1000;
const ACTIVITY_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart", "mousemove"] as const;
const ACQUIRE_RETRY_MS = 5000;
/** Away: released after idle time. Back: the person returned after an idle release. */
export type IdleNotice = "away" | "back" | null;

type Options = {
  assessment: AssessmentResponse | null;
  activePracticeId?: number;
  /** Practice this person may edit now; opening it takes it automatically. */
  autoEditPracticeId?: number;
  userId?: number;
  steps: AssessmentPracticeStep[];
  flush: () => Promise<boolean>;
  hasUnsaved: () => boolean;
  onRefresh: (assessment: AssessmentResponse, preservePracticeId?: number) => void;
};
export default function useSharedAssessment(options: Options) {
  const ta = useTranslations("assessment");
  const errors = useTranslations("errors");
  const latest = useRef(options); latest.current = options;
  const [state, setState] = useState<CollaborationState | null>(null);
  const [lease, setLease] = useState<PracticeLease | null>(null);
  const leaseRef = useRef<PracticeLease | null>(null);
  const loseRef = useRef<(message: RequestIssue) => void>(() => {});
  const recovery = useRef<PracticeLease | null>(null);
  const [issue, setError] = useState<(RequestIssue & { retained?: boolean }) | null>(null);
  const error = issue ? issue.retained ? errors("sharedRetainedWork", { reason: errors(issue.key, issue.values) }) : errors(issue.key, issue.values) : null;
  const [refreshIssue, setRefreshError] = useState<RequestIssue | null>(null);
  const refreshError = refreshIssue ? errors(refreshIssue.key, refreshIssue.values) : null;
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // Practice this tab stopped editing because another view took over or the session ended; it waits for "Edit here".
  const [suspended, setSuspended] = useState<number | null>(null);
  const [idleNotice, setIdleNotice] = useState<IdleNotice>(null);
  const idleRef = useRef(false);
  const [failed, setFailed] = useState<{ practiceId: number; retry: boolean } | null>(null);
  const leavingRef = useRef<Promise<boolean> | null>(null);
  const assessmentId = options.assessment?.id ?? null;
  const activeToken = lease?.token;
  const base = assessmentId ? `/api/v1/assessments/${assessmentId}` : "";
  const refresh = useCallback(async () => {
    if (!base) return;
    const startingToken = leaseRef.current?.token;
    const [collaboration, snapshot] = await Promise.all([
      apiClient.get<CollaborationState>(`${base}/collaboration`), apiClient.get<AssessmentResponse>(base),
    ]);
    if (latest.current.assessment?.id !== assessmentId) return;
    setState(collaboration.data);
    setRefreshError(null);
    const current = leaseRef.current;
    const moduleId = latest.current.steps.find(s => s.practice.id === current?.practiceId)?.module.id;
    if (current && startingToken === current.token && (!snapshot.data.permissions?.canEditResponses ||
        (snapshot.data.collaborationRevision! > (latest.current.assessment?.collaborationRevision ?? 0) &&
          !collaboration.data.practices.some(p => p.practiceId === current.practiceId && p.editorId === latest.current.userId)) ||
        !canEditModule(snapshot.data,moduleId) ||
        new Date(current.expiresAt).getTime() <= Date.now() ||
        !["DRAFT", "CHANGES_REQUESTED"].includes(snapshot.data.status || ""))) {
      loseRef.current({ key: "sharedAuthorityEnded" });
    }
    latest.current.onRefresh(snapshot.data, leaseRef.current?.practiceId ?? recovery.current?.practiceId);
  }, [base, assessmentId]);
  const lose = useCallback((message: RequestIssue) => {
    if (leaseRef.current) setSuspended(leaseRef.current.practiceId);
    if (leaseRef.current && latest.current.hasUnsaved()) recovery.current = leaseRef.current;
    leaseRef.current = null; setLease(null);
    setError({ ...message, retained: true });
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
        if (leaseRef.current && (status === 401 || status === 403)) loseRef.current({ key: requestErrorKey(e, "sharedOperation") });
        else setRefreshError({ key: requestErrorKey(e, "sharedOperation") });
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
      } catch (e) { if (leaseRef.current?.token === current.token) lose({ key: requestErrorKey(e, "sharedOperation") }); }
    };
    const timer = setInterval(() => void heartbeat(), 25000);
    return () => clearInterval(timer);
  }, [base, activeToken, lose]);
  const leave = useCallback((): Promise<boolean> => {
    if (leavingRef.current) return leavingRef.current;
    const current = leaseRef.current;
    if (!current) return Promise.resolve(!recovery.current);
    setLeaving(true);
    const pending = (async () => {
      try {
        if (!await latest.current.flush()) {
          if (leaseRef.current?.token === current.token) setError({ key: "sharedReleaseSave" });
          return false;
        }
        if (leaseRef.current?.token !== current.token) return false;
        await apiClient.post(`${base}/practices/${current.practiceId}/lease/release`, { token: current.token });
      } catch (e) {
        const status = (e as { response?: { status?: number } }).response?.status;
        if (leaseRef.current?.token === current.token) {
          if (status === 401 || status === 403 || status === 409) lose({ key: requestErrorKey(e, "sharedOperation") });
          else setError({ key: requestErrorKey(e, "sharedOperation") });
        }
        return false;
      }
      if (leaseRef.current?.token === current.token) { leaseRef.current = null; setLease(null); }
      setError(null);
      // Refresh failure cannot undo a successful release or suspend the next session.
      try { await refresh(); } catch (e) { setError({ key: requestErrorKey(e, "sharedOperation") }); }
      return true;
    })().finally(() => { leavingRef.current = null; setLeaving(false); });
    leavingRef.current = pending;
    return pending;
  }, [base, lose, refresh]);
  useEffect(() => {
    if (!lease || options.activePracticeId === lease.practiceId || leavingRef.current) return;
    void leave();
  }, [options.activePracticeId, lease, leave]);
  // Closing or hiding the page releases a practice with nothing left to save, so the person can return at once.
  // With unsaved changes the browser warns first and the lease expires on its own if they leave anyway.
  const releaseOnExit = useCallback(() => {
    const current = leaseRef.current;
    if (!current || !base || latest.current.hasUnsaved() || !window.fetch || !window.localStorage) return;
    leaseRef.current = null;
    const accessToken = window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
    void window.fetch(`${process.env.NEXT_PUBLIC_API_URL ?? ""}${base}/practices/${current.practiceId}/lease/release`, {
      method: "POST", keepalive: true, body: JSON.stringify({ token: current.token }),
      headers: { "Content-Type": "application/json", ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
    }).catch(() => {});
  }, [base]);
  useEffect(() => {
    const restored = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setFailed(null); setLease(leaseRef.current);
    };
    window.addEventListener("pagehide", releaseOnExit);
    window.addEventListener("pageshow", restored);
    return () => { window.removeEventListener("pagehide", releaseOnExit); window.removeEventListener("pageshow", restored); releaseOnExit(); };
  }, [releaseOnExit]);
  useEffect(() => {
    if (!base) return;
    let lastActivity = Date.now();
    let activityVersion = 0, releasing = false, active = true;
    const activity = () => {
      lastActivity = Date.now(); activityVersion++;
      if (idleRef.current && !releasing) { idleRef.current = false; setIdleNotice("back"); }
    };
    const timer = setInterval(() => {
      if (!leaseRef.current || idleRef.current || leavingRef.current || Date.now() - lastActivity < SHARED_IDLE_RELEASE_MS) return;
      // Pause acquisition during release, but announce "away" only once saving and release succeed.
      idleRef.current = true; releasing = true;
      const startedAtActivity = activityVersion;
      void leave().then(released => {
        if (!active) return;
        releasing = false;
        idleRef.current = released && activityVersion === startedAtActivity;
        setIdleNotice(released ? (idleRef.current ? "away" : "back") : null);
      });
    }, 30000);
    ACTIVITY_EVENTS.forEach(name => window.addEventListener(name, activity, { passive: true }));
    return () => { active = false; clearInterval(timer); ACTIVITY_EVENTS.forEach(name => window.removeEventListener(name, activity)); };
  }, [base, leave]);
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (latest.current.hasUnsaved()) { event.preventDefault(); event.returnValue = ""; }
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, []);
  const acquire = async (practiceId: number) => {
    if (busy) return;
    if (leaseRef.current) { setError({ key: "sharedPreviousSaving" }); return; }
    if (recovery.current && recovery.current.practiceId !== practiceId) {
      setFailed({ practiceId, retry: false });
      setError({ key: "sharedPreviousRecovery" });
      return;
    }
    setBusy(true); setError(null);
    try {
      const response = await apiClient.post<PracticeLease>(`${base}/practices/${practiceId}/lease`);
      if (latest.current.assessment?.id !== assessmentId) return;
      leaseRef.current = response.data;
      const snapshot = await apiClient.get<AssessmentResponse>(base);
      if (latest.current.assessment?.id !== assessmentId) return;
      const preserve = recovery.current?.practiceId === practiceId;
      if (preserve && recovery.current!.revision !== response.data.revision &&
          !window.confirm(ta("restorePracticeConfirm"))) recovery.current = null;
      latest.current.onRefresh(snapshot.data, recovery.current?.practiceId);
      recovery.current = null; setFailed(null); setSuspended(null); setLease(response.data);
    } catch (e) {
      const current = leaseRef.current;
      if (current) { void apiClient.post(`${base}/practices/${current.practiceId}/lease/release`, { token: current.token }).catch(() => {}); leaseRef.current = null; }
      const status = (e as { response?: { status?: number } }).response?.status;
      // Retry occupancy races and temporary transport/server failures after a cooldown.
      setFailed({ practiceId, retry: status === undefined || status === 408 || status === 409 || status === 429 || status >= 500 });
      // A 409 means someone else is editing: refresh occupancy so the notice can name them.
      if (status === 409) void refresh().catch(() => {}); else setError({ key: requestErrorKey(e, "sharedOperation") });
    } finally { setBusy(false); }
  };
  const target = options.autoEditPracticeId;
  useEffect(() => { setSuspended(current => current !== null && current !== target ? null : current); }, [target]);
  useEffect(() => { setIdleNotice(current => current === "back" ? null : current); }, [target]);
  useEffect(() => {
    if (!failed?.retry || failed.practiceId !== target) return;
    const timer = setTimeout(() => setFailed(null), ACQUIRE_RETRY_MS);
    return () => clearTimeout(timer);
  }, [failed, target]);
  useEffect(() => {
    if (!base || !target || busy || leaving || leaseRef.current || idleRef.current || suspended === target) return;
    const occupant = state?.practices.find(p => p.practiceId === target);
    if (occupant && (options.userId === undefined || occupant.editorId !== options.userId)) return;
    if (failed?.practiceId === target) return;
    void acquire(target);
    // acquire reads refs and current state; re-running on every render would only repeat these guards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, target, busy, leaving, lease, idleNotice, suspended, state, options.userId, failed]);
  /** Takes this practice back after another tab or window took over. */
  const editHere = () => { setFailed(null); setError(null); setSuspended(null); };
  const saveSnapshot = useCallback(async (snapshot: SharedSaveSnapshot): Promise<AssessmentResponse> => {
    const current = leaseRef.current;
    if (!current) throw Object.assign(new Error("Editing session ended."), { errorCode: "PRACTICE_SESSION_LOST" });
    const step = latest.current.steps.find(s => s.practice.id === current.practiceId);
    if (!step) throw Object.assign(new Error("Practice is unavailable."), { errorCode: "PRACTICE_SESSION_LOST" });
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
      if (leaseRef.current?.token !== current.token) throw Object.assign(new Error("Editing session ended while saving."), { errorCode: "PRACTICE_SESSION_LOST" });
      leaseRef.current = response.data.lease;
      setLease(response.data.lease);
      return response.data.assessment;
    } catch (e) {
      const status = (e as { response?: { status?: number } })?.response?.status;
      if (status === 401 || status === 403 || status === 409) lose({ key: requestErrorKey(e, "sharedOperation") });
      throw e;
    }
  }, [base, lose]);
  const discardRecovery = async () => {
    if (!window.confirm(ta("discardRecoveryConfirm"))) return;
    setBusy(true); recovery.current = null; setError(null);
    try { await refresh(); setFailed(null); setSuspended(null); }
    catch (e) { setError({ key: requestErrorKey(e, "sharedOperation") }); }
    finally { setBusy(false); }
  };
  return { state, lease, error, refreshError, busy, refresh, acquire, leave, saveSnapshot, discardRecovery, editHere,
    suspended: suspended !== null && suspended === target, idleNotice,
    hasRecovery: Boolean(recovery.current),
    canRetryAcquire: Boolean(target && failed?.practiceId === target && !busy && !lease && !recovery.current && suspended !== target),
    canEditPractice: Boolean(lease && lease.practiceId === options.activePracticeId && new Date(lease.expiresAt).getTime() > Date.now()),
  };
}
