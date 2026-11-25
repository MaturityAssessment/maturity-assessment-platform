"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import type {
  AssessmentData,
  AssessmentResponse,
  QuestionResponseRequest,
} from "@/api/types";
import apiClient from "@/api/axios";
import {
  buildEvidencePayload,
  validateEvidenceForSave,
  type AssessmentEvidenceByField,
} from "./assessmentEvidence";
import {
  cloneEvidenceSnapshot,
  reconcileSavedEvidence,
  SingleFlightAutosaveQueue,
  type AssessmentSaveStatus,
} from "./assessmentAutosave";

type LatestAssessmentState = {
  enabled: boolean;
  draftId: number | null;
  maturityModelId: number | null;
  referenceDate?: string;
  profilingAnswers?: Record<string, string>;
  revision: number;
  evidenceRevision: number;
  formData: AssessmentData;
  evidenceFiles: AssessmentEvidenceByField;
  respondentUpdatedResponseKeys: string[];
  campaignId?: string | null;
  buildResponses: (
    formData: AssessmentData
  ) => Record<string, QuestionResponseRequest>;
};

type AssessmentAutosaveOptions = LatestAssessmentState & {
  saveSnapshot?: (snapshot: SharedSaveSnapshot) => Promise<AssessmentResponse>;
  setEvidenceFiles: Dispatch<
    SetStateAction<AssessmentEvidenceByField>
  >;
  debounceMs?: number;
  onSaved?: (assessment: AssessmentResponse) => void;
};

export type SharedSaveSnapshot = {
  questionResponses: Record<string, QuestionResponseRequest>;
  evidenceFiles: AssessmentEvidenceByField;
  respondentUpdatedResponseKeys: string[];
};

export type AssessmentAutosaveController = {
  acceptPersistedSnapshot: () => void;
  status: AssessmentSaveStatus;
  error: string | null;
  isDirty: boolean;
  retry: () => Promise<boolean>;
  flush: () => Promise<boolean>;
  getEvidenceFiles: () => AssessmentEvidenceByField;
};

export default function useAssessmentAutosave({
  enabled,
  draftId,
  maturityModelId,
  referenceDate,
  profilingAnswers,
  revision,
  evidenceRevision,
  formData,
  evidenceFiles,
  respondentUpdatedResponseKeys,
  campaignId = null,
  buildResponses,
  setEvidenceFiles,
  debounceMs = 1_000,
  onSaved,
  saveSnapshot,
}: AssessmentAutosaveOptions): AssessmentAutosaveController {
  const [status, setStatusState] =
    useState<AssessmentSaveStatus>("saved");
  const [error, setError] = useState<string | null>(null);
  const [savedRevision, setSavedRevision] = useState(0);
  const latestRef = useRef<LatestAssessmentState>({
    enabled,
    draftId,
    maturityModelId,
    referenceDate,
    profilingAnswers,
    revision,
    evidenceRevision,
    formData,
    evidenceFiles,
    respondentUpdatedResponseKeys,
    campaignId,
    buildResponses,
  });
  const setEvidenceFilesRef = useRef(setEvidenceFiles);
  const onSavedRef = useRef(onSaved);
  const saveSnapshotRef = useRef(saveSnapshot);
  saveSnapshotRef.current = saveSnapshot;
  onSavedRef.current = onSaved;
  const savedRevisionRef = useRef(0);
  const statusRef = useRef<AssessmentSaveStatus>("saved");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queueRef = useRef<SingleFlightAutosaveQueue | null>(null);
  const mountedRef = useRef(true);

  latestRef.current = {
    enabled,
    draftId,
    maturityModelId,
    referenceDate,
    profilingAnswers,
    revision,
    evidenceRevision,
    formData,
    evidenceFiles,
    respondentUpdatedResponseKeys,
    campaignId,
    buildResponses,
  };
  setEvidenceFilesRef.current = setEvidenceFiles;

  const setStatus = useCallback(
    (nextStatus: AssessmentSaveStatus, nextError: string | null = null) => {
      statusRef.current = nextStatus;
      if (!mountedRef.current) return;
      setStatusState(nextStatus);
      setError(nextError);
    },
    []
  );

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const saveLatestSnapshot = useCallback(async () => {
    const latest = latestRef.current;
    if (
      !latest.enabled ||
      !latest.draftId ||
      !latest.maturityModelId
    ) {
      throw new Error("This draft is not ready to save.");
    }

    const snapshot = {
      revision: latest.revision,
      evidenceRevision: latest.evidenceRevision,
      draftId: latest.draftId,
      maturityModelId: latest.maturityModelId,
      referenceDate: latest.referenceDate,
      profilingAnswers: latest.profilingAnswers ? { ...latest.profilingAnswers } : undefined,
      questionResponses: latest.buildResponses({ ...latest.formData }),
      evidenceFiles: cloneEvidenceSnapshot(latest.evidenceFiles),
      campaignId: latest.campaignId,
      respondentUpdatedResponseKeys:
        latest.respondentUpdatedResponseKeys,
    };
    const validationError = validateEvidenceForSave(
      snapshot.evidenceFiles
    );
    if (validationError) {
      throw new AutosaveValidationError(validationError);
    }

    const payload = new FormData();
    payload.append(
      "assessment",
      JSON.stringify({
        maturityModelId: snapshot.maturityModelId,
        referenceDate: snapshot.referenceDate,
        profilingAnswers: snapshot.profilingAnswers,
        questionResponses: snapshot.questionResponses,
        respondentUpdatedResponseKeys:
          snapshot.respondentUpdatedResponseKeys,
      })
    );
    const { metadata, uploads } = buildEvidencePayload(
      snapshot.evidenceFiles
    );
    payload.append("evidenceMetadata", JSON.stringify(metadata));
    uploads.forEach(({ itemKey, file }) => {
      payload.append("evidenceFile", file);
      payload.append("evidenceFileKey", itemKey);
    });

    const response = saveSnapshotRef.current ? { data: await saveSnapshotRef.current(snapshot) } : await apiClient.put<AssessmentResponse>(
      snapshot.campaignId
        ? `/api/v1/campaign-response/${snapshot.campaignId}`
        : `/api/v1/assessments/drafts/${snapshot.draftId}`,
      payload
    );

    const current = latestRef.current;
    const reconciledEvidence = reconcileSavedEvidence(
      snapshot.evidenceFiles,
      current.evidenceFiles,
      response.data.evidence
    );
    latestRef.current = {
      ...current,
      evidenceFiles: reconciledEvidence,
    };
    if (mountedRef.current) {
      setEvidenceFilesRef.current(reconciledEvidence);
      onSavedRef.current?.(response.data);
    }

    return snapshot.revision;
  }, []);

  if (!queueRef.current) {
    queueRef.current = new SingleFlightAutosaveQueue({
      getRevision: () => {
        const latest = latestRef.current;
        return latest.enabled &&
          latest.draftId &&
          latest.maturityModelId
          ? latest.revision
          : savedRevisionRef.current;
      },
      save: saveLatestSnapshot,
      onSaving: () => setStatus("saving"),
      onSaved: (committedRevision) => {
        savedRevisionRef.current = committedRevision;
        if (mountedRef.current) {
          setSavedRevision(committedRevision);
        }
        setStatus("saved");
      },
      onError: (saveError) => {
        if (!(saveError instanceof AutosaveValidationError)) {
          console.error("Error autosaving assessment:", saveError);
        }
        setStatus("error", getAutosaveErrorMessage(saveError));
      },
    });
  }

  const drain = useCallback((): Promise<boolean> => {
    clearTimer();
    const latest = latestRef.current;
    if (
      !latest.enabled ||
      !latest.draftId ||
      !latest.maturityModelId
    ) {
      return Promise.resolve(false);
    }
    return queueRef.current!.drain();
  }, [clearTimer]);

  const retry = useCallback(async () => {
    if (latestRef.current.revision <= savedRevisionRef.current) {
      setStatus("saved");
      return true;
    }
    setStatus("saving");
    return drain();
  }, [drain, setStatus]);

  const flush = useCallback(async () => {
    clearTimer();
    if (latestRef.current.revision <= savedRevisionRef.current) {
      setStatus("saved");
      return true;
    }
    setStatus("saving");
    return drain();
  }, [clearTimer, drain, setStatus]);

  const getEvidenceFiles = useCallback(
    () => latestRef.current.evidenceFiles,
    []
  );

  const acceptPersistedSnapshot = useCallback(() => {
    const persisted = latestRef.current.revision;
    savedRevisionRef.current = persisted;
    queueRef.current?.acceptPersistedRevision(persisted);
    setSavedRevision(persisted); setStatus("saved");
  }, [setStatus]);

  useEffect(() => {
    if (!enabled || revision <= savedRevisionRef.current) return;

    clearTimer();
    setStatus("saving");
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void drain();
    }, debounceMs);
    return clearTimer;
  }, [
    clearTimer,
    debounceMs,
    drain,
    enabled,
    evidenceRevision,
    revision,
    setStatus,
  ]);

  useEffect(() => {
    const handleOnline = () => {
      if (
        latestRef.current.revision <= savedRevisionRef.current
      ) return;

      void retry().then((saved) => {
        if (
          !saved &&
          navigator.onLine &&
          latestRef.current.revision > savedRevisionRef.current
        ) {
          void retry();
        }
      });
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [retry]);

  const isDirty = revision > savedRevision;
  const dirtyRef = useRef(isDirty);
  dirtyRef.current = isDirty;

  useEffect(() => {
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      if (
        !dirtyRef.current &&
        statusRef.current !== "saving" &&
        statusRef.current !== "error"
      ) {
        return;
      }
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () =>
      window.removeEventListener("beforeunload", warnBeforeUnload);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimer();
    };
  }, [clearTimer]);

  return {
    status,
    error,
    isDirty,
    acceptPersistedSnapshot,
    retry,
    flush,
    getEvidenceFiles,
  };
}

function getAutosaveErrorMessage(error: unknown) {
  if (error instanceof AutosaveValidationError) {
    return error.message;
  }

  if (
    typeof navigator !== "undefined" &&
    navigator.onLine === false
  ) {
    return "You are offline. Your changes have not been saved.";
  }

  const responseMessage = (
    error as {
      errorMessage?: unknown;
      response?: { data?: { message?: unknown } };
    }
  ).errorMessage;
  if (typeof responseMessage === "string" && responseMessage.trim()) {
    return responseMessage;
  }

  const bodyMessage = (
    error as { response?: { data?: { message?: unknown } } }
  ).response?.data?.message;
  return typeof bodyMessage === "string" && bodyMessage.trim()
    ? bodyMessage
    : "Could not save your changes. Please retry.";
}

class AutosaveValidationError extends Error {}
