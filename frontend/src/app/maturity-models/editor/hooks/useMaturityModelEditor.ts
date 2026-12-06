"use client";

import { useFormatter, useTranslations } from "next-intl";

import { ModuleRelationshipError } from "../model/moduleRelationships";
import type { EditorNotice } from "../model/editorTypes";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import apiClient from "@/api/axios";
import type {
  Domain,
  MaturityModel,
  MaturityModelEditorDocument,
  MaturityModelEditorImportResponse,
  ModelEditorDimension,
  ModelEditorModule,
  ModelEditorPractice,
  ModelEditorQuestion,
} from "@/api/types";
import { useAuth } from "@/context";
import {
  createEmptyDocument,
  hydrateDocument,
  serializeDocument,
} from "../model/editorDocument";
import {
  addDimension,
  addModule,
  addPractice,
  addQuestion,
  deleteDimension,
  deleteModule,
  deletePractice,
  deleteQuestion,
  findDimension,
  findModule,
  moveDimension,
  moveModule,
  movePractice,
  moveQuestion,
  reorderModule,
  reorderDimension,
  reorderPractice,
  reorderQuestion,
  updateDimension,
  updateModule,
  updatePractice,
  updateQuestion,
} from "../model/editorMutations";
import {
  EDITOR_STEPS,
  type EditorIssue,
  type EditorStep,
  type Selection,
  type StructureEditorCommands,
} from "../model/editorTypes";
import { validateDocument } from "../model/editorValidation";
import { prepareWorkbookImport, workbookImportNotice } from "../model/editorImport";
import {
  createInitialEditorState,
  editorReducer,
} from "../state/editorReducer";
import { compareDocuments, reconcileDocument, type ComparisonProvenance } from "../model/editorChanges";
import { EditorRevertError, revertEditorChange } from "../model/editorRevert";
import { useEditorDraft } from "./useEditorDraft";
import {
  confirmLeaveEditor,
  useUnsavedNavigationGuard,
} from "./useUnsavedNavigationGuard";

function editorSaveErrorKey(error: unknown, editing: boolean): NonNullable<EditorNotice["messageKey"]> {
  const code = (error as { response?: { data?: { errorCode?: string } } })?.response?.data?.errorCode;
  const keys = {
    "DOMAIN_NOT_FOUND": "saveDomainRequired",
    "DOMAIN_REQUIRED": "saveDomainRequired",
    "INVALID_TARGET_PROFILES": "saveProfilesInvalid",
    "FORBIDDEN": "saveForbidden",
    "ACCESS_DENIED": "saveForbidden",
    "MODEL_NAME_REQUIRED": "modelNameRequired",
    "MODEL_DESCRIPTION_REQUIRED": "modelDescriptionRequired",
    "STRUCTURE_REQUIRED": "dimensionRequired",
    "LEVELS_REQUIRED": "saveLevelsInvalid",
    "INVALID_LEVELS": "saveLevelsInvalid",
    "INVALID_PUBLIC_CODE": "saveCodesInvalid",
    "INVALID_PERSISTED_PUBLIC_CODE": "saveCodesInvalid",
    "DUPLICATE_PUBLIC_CODE": "saveCodesInvalid",
    "TEXT_TOO_LONG": "saveTextTooLong",
    "INVALID_QUESTION_TYPE": "answerTypeRequired",
    "INVALID_QUESTION_RANGE": "saveQuestionRange",
    "INVALID_LIKERT_SCALE": "saveLikertScale",
    "INVALID_MULTIPLE_CHOICE": "saveQuestionOptions",
    "INVALID_MULTIPLE_SELECTION": "saveQuestionOptions",
    "INVALID_QUESTION_WEIGHT": "saveQuestionWeights",
    "INVALID_NOT_APPLICABLE_SCORE": "naScoreInvalid",
    "INVALID_MAPPING_RULES": "saveMappingInvalid",
    "INVALID_GATING_RULES": "saveGatingInvalid",
    "INVALID_SCORE_LIMITS": "saveLimitsInvalid",
    "INVALID_QUESTION_BRANCHING": "saveBranchingInvalid",
    "INVALID_QUESTION_DEPENDENCY": "saveBranchingInvalid",
    "CYCLIC_QUESTION_DEPENDENCY": "saveBranchingInvalid",
    "INVALID_EVIDENCE_REQUIREMENT": "evidenceInvalid",
    "INVALID_MODULE_PREREQUISITES": "savePrerequisitesInvalid",
    "HIDDEN_MODULE_PREREQUISITE": "savePrerequisitesInvalid",
    "INVALID_MODULE_RELATIONSHIPS": "saveRelationshipsInvalid",
    "CONFLICTING_MODULE_RELATIONSHIPS": "saveRelationshipsInvalid",
    "INCONSISTENT_MODULE_VISIBILITY": "saveRelationshipsInvalid"
  } as const;
  return code && Object.hasOwn(keys, code) ? keys[code as keyof typeof keys] : editing ? "saveVersionFailed" : "saveModelFailed";
}

export function useMaturityModelEditor(
  sourceModelId?: string,
  returnHref?: string
) {
  const t = useTranslations("editor");
  const format = useFormatter();
  // Initialization prompts use the latest locale without reloading the document.
  const prompt = useRef(t);
  useEffect(() => { prompt.current = t; }, [t]);
  const router = useRouter();
  const { user } = useAuth();
  const editing = Boolean(sourceModelId);
  const [state, dispatch] = useReducer(
    editorReducer,
    editing,
    createInitialEditorState
  );
  const [domains, setDomains] = useState<Domain[]>([]);
  const importPending = useRef(false);
  const [lastRevert, setLastRevert] = useState<{ before: MaturityModelEditorDocument; after: MaturityModelEditorDocument } | null>(null);

  const draftKey = useMemo(
    () =>
      `maturity-model-editor:v1:${user?.id ?? user?.email ?? "anonymous"}:${
        sourceModelId ? `edit:${sourceModelId}` : "new"
      }`,
    [sourceModelId, user?.email, user?.id]
  );
  const { clearDraft, readDraft, draftError } = useEditorDraft({
    draftKey,
    sourceModelId,
    baseline: state.baseline,
    provenance: state.provenance,
    document: state.document,
    initialized: state.initialized,
    dirty: state.dirty,
  });
  useUnsavedNavigationGuard(state.dirty, t("leaveConfirm"));

  const initialize = useCallback(
    (
      document: MaturityModelEditorDocument,
      lockCodes: boolean,
      dirty = false,
      baseline: MaturityModelEditorDocument | null = null,
      provenance: ComparisonProvenance = "source"
    ) => {
      dispatch({
        type: "initialize",
        document: hydrateDocument(document, lockCodes),
        dirty,
        baseline,
        provenance,
      });
    },
    []
  );

  useEffect(() => {
    apiClient
      .get<Domain[]>("/api/v1/domain")
      .then((response) => setDomains(response.data))
      .catch(() =>
        dispatch({
          type: "notice",
          notice: { type: "error", message: "Could not load domains.", messageKey: "domainsFailed" },
        })
      );
  }, []);

  useEffect(() => {
    if (!editing || !sourceModelId) return;
    dispatch({ type: "loading", loading: true });
    apiClient
      .get<MaturityModelEditorDocument>(
        `/api/v1/maturity-model/${sourceModelId}/editor`
      )
      .then((response) => {
        const baseline = hydrateDocument(response.data, true);
        const saved = readDraft();
        if (saved) {
          const resume = window.confirm(
            prompt.current("resumeVersionDraft")
          );
          if (resume) {
            const restoredBaseline = saved.version === 2 ? saved.baseline : baseline;
            const restored = saved.version === 2 ? saved.document : reconcileDocument(saved.document, null, baseline);
            for (const document of [restored, restoredBaseline]) {
              if (!document) continue;
              document.name = baseline.name;
              document.description = baseline.description;
              document.domainId = baseline.domainId;
            }
            initialize(restored, true, true, restoredBaseline, saved.version === 2 ? saved.provenance : "legacy");
            dispatch({
              type: "notice",
              notice: { type: "success", message: "Browser draft restored.", messageKey: "draftRestored" },
            });
            return;
          }
          clearDraft();
        }
        initialize(structuredClone(baseline), true, false, baseline);
      })
      .catch(() =>
        dispatch({
          type: "loadError",
          message: "loadFailed",
        })
      )
      .finally(() => dispatch({ type: "loading", loading: false }));
  }, [
    clearDraft,
    editing,
    initialize,
    readDraft,
    sourceModelId,
  ]);

  useEffect(() => {
    if (editing || state.initialized || !state.entryChoice) return;
    if (state.entryChoice === "manual") {
      const saved = readDraft();
      if (saved) {
        const resume = window.confirm(
          prompt.current("resumeDraft")
        );
        if (resume) {
          initialize(saved.document, false, true, null, saved.version === 2 ? saved.provenance : "source");
          dispatch({
            type: "notice",
            notice: { type: "success", message: "Browser draft restored.", messageKey: "draftRestored" },
          });
          return;
        }
        clearDraft();
      }
      initialize(createEmptyDocument(), false);
    }
  }, [
    clearDraft,
    editing,
    initialize,
    readDraft,
    state.entryChoice,
    state.initialized,
  ]);

  const issues = useMemo(
    () => (state.document ? validateDocument(state.document, t) : []),
    [state.document, t]
  );
  const errors = useMemo(
    () => issues.filter((issue) => issue.severity === "error"),
    [issues]
  );
  const issueCountByStep = useMemo(
    () =>
      EDITOR_STEPS.reduce<Record<EditorStep, number>>(
        (counts, step) => {
          counts[step.id] = issues.filter(
            (issue) =>
              (step.id === "review" || issue.step === step.id)
          ).length;
          return counts;
        },
        { overview: 0, scale: 0, structure: 0, profiles: 0, review: 0 }
      ),
    [issues]
  );

  const replaceDocument = useCallback(
    (
      document: MaturityModelEditorDocument,
      selection?: Selection | null
    ) => {
      dispatch({ type: "replaceDocument", document, selection });
    },
    []
  );

  const commitStructureChange = useCallback((next: MaturityModelEditorDocument, selection?: Selection | null, previewSingle = false) => {
    if (!state.document) return;
    const changes = next.dimensions.flatMap((dimension) => dimension.modules.flatMap((module) => {
      const previous = findModule(state.document!, module.clientKey)?.module;
      return previous && (previous.visible !== false) !== (module.visible !== false)
        ? [{ dimension, module, visible: module.visible !== false }] : [];
    }));
    if ((changes.length > 1 || (previewSingle && changes.length > 0)) && !window.confirm([
      t("visibilityConfirm"),
      ...changes.map(({ module, visible }) => t(visible ? "showModulePreview" : "hideModulePreview", { name: module.name || module.code, code: module.code })),
    ].join("\n\n"))) return;
    replaceDocument(next, selection);
    dispatch({ type: "notice", notice: null });
  }, [replaceDocument, state.document, t]);

  const withDocument = useCallback(
    (
      mutation: (
        document: MaturityModelEditorDocument
      ) => MaturityModelEditorDocument,
      selection?: Selection | null,
      blockedMessage?: EditorNotice["messageKey"]
    ) => {
      if (!state.document) return;
      try {
        const next = mutation(state.document);
        if (next === state.document && blockedMessage) {
          dispatch({ type: "notice", notice: { type: "error", message: "", messageKey: blockedMessage } });
          return;
        }
        commitStructureChange(next, selection, true);
      } catch (error) {
        dispatch({ type: "notice", notice: { type: "error", message: "", messageKey: error instanceof ModuleRelationshipError ? error.issue.messageKey : "relationshipsFailed", messageValues: error instanceof ModuleRelationshipError ? error.issue.values : undefined } });
      }
    },
    [commitStructureChange, state.document]
  );

  const structureCommands = useMemo<StructureEditorCommands>(
    () => ({
      addDimension: () => {
        if (!state.document) return;
        const result = addDimension(state.document);
        replaceDocument(result.document, {
          type: "dimension",
          key: result.dimension.clientKey,
        });
      },
      updateDimension: (
        dimensionKey: string,
        dimension: ModelEditorDimension
      ) =>
        withDocument((document) =>
          updateDimension(document, dimensionKey, dimension)
        ),
      moveDimension: (dimensionKey: string, direction: -1 | 1) =>
        withDocument((document) =>
          moveDimension(document, dimensionKey, direction)
        ),
      reorderDimension: (activeKey: string, overKey: string) =>
        withDocument((document) =>
          reorderDimension(document, activeKey, overKey)
        ),
      deleteDimension: (dimensionKey: string) => {
        if (!state.document) return;
        const next = deleteDimension(state.document, dimensionKey);
        const first = next.dimensions[0];
        replaceDocument(
          next,
          first ? { type: "dimension", key: first.clientKey } : undefined
        );
      },
      addModule: (dimensionKey: string) => {
        if (!state.document) return;
        const next = addModule(state.document, dimensionKey);
        const modules = findDimension(next, dimensionKey)?.modules;
        const added = modules?.[modules.length - 1];
        replaceDocument(next, added ? { type: "module", key: added.clientKey } : undefined);
      },
      toggleModuleVisibility: (dimensionKey: string, moduleKey: string) => {
        if (!state.document) return;
        const dimension = findDimension(state.document, dimensionKey);
        const targetModule = dimension?.modules.find((item) => item.clientKey === moduleKey);
        if (!dimension || !targetModule) return;
        try {
          commitStructureChange(updateModule(state.document, dimensionKey, moduleKey, { ...targetModule, visible: targetModule.visible === false }));
        } catch (error) {
          dispatch({ type: "notice", notice: { type: "error", message: "", messageKey: error instanceof ModuleRelationshipError ? error.issue.messageKey : "visibilityFailed", messageValues: error instanceof ModuleRelationshipError ? error.issue.values : undefined } });
        }
      },
      updateModule: (
        dimensionKey: string,
        moduleKey: string,
        module: ModelEditorModule
      ) =>
        withDocument((document) =>
          updateModule(document, dimensionKey, moduleKey, module)
        ),
      moveModule: (
        dimensionKey: string,
        moduleKey: string,
        direction: -1 | 1
      ) =>
        withDocument((document) =>
          moveModule(document, dimensionKey, moduleKey, direction),
          undefined, "moduleOrderBlocked"
        ),
      reorderModule: (
        dimensionKey: string,
        activeKey: string,
        overKey: string
      ) =>
        withDocument((document) =>
          reorderModule(document, dimensionKey, activeKey, overKey),
          undefined, "moduleOrderBlocked"
        ),
      deleteModule: (dimensionKey: string, moduleKey: string) => {
        if (!state.document) return;
        const dimension = findDimension(state.document, dimensionKey);
        const next = deleteModule(state.document, dimensionKey, moduleKey);
        if (next === state.document) {
          dispatch({ type: "notice", notice: { type: "error", message: "", messageKey: "moduleDeleteBlocked" } });
          return;
        }
        replaceDocument(
          next,
          dimension
            ? { type: "dimension", key: dimension.clientKey }
            : undefined
        );
      },
      addPractice: (moduleKey: string) => {
        if (!state.document) return;
        const next = addPractice(state.document, moduleKey);
        const practices = findModule(next, moduleKey)?.module.practices;
        const added = practices?.[practices.length - 1];
        replaceDocument(next, added ? { type: "practice", key: added.clientKey } : undefined);
      },
      updatePractice: (
        moduleKey: string,
        practiceKey: string,
        practice: ModelEditorPractice
      ) =>
        withDocument((document) =>
          updatePractice(document, moduleKey, practiceKey, practice)
        ),
      movePractice: (
        moduleKey: string,
        practiceKey: string,
        direction: -1 | 1
      ) =>
        withDocument((document) =>
          movePractice(document, moduleKey, practiceKey, direction)
        ),
      reorderPractice: (
        moduleKey: string,
        activeKey: string,
        overKey: string
      ) =>
        withDocument((document) =>
          reorderPractice(document, moduleKey, activeKey, overKey)
        ),
      deletePractice: (moduleKey: string, practiceKey: string) => {
        if (!state.document) return;
        const result = findModule(state.document, moduleKey);
        const next = deletePractice(state.document, moduleKey, practiceKey);
        replaceDocument(
          next,
          result ? { type: "module", key: result.module.clientKey } : undefined
        );
      },
      addQuestion: (practiceKey: string) =>
        withDocument((document) => addQuestion(document, practiceKey)),
      updateQuestion: (
        practiceKey: string,
        questionKey: string,
        question: ModelEditorQuestion
      ) =>
        withDocument((document) =>
          updateQuestion(document, practiceKey, questionKey, question)
        ),
      moveQuestion: (
        practiceKey: string,
        questionKey: string,
        direction: -1 | 1
      ) =>
        withDocument((document) =>
          moveQuestion(document, practiceKey, questionKey, direction)
        ),
      reorderQuestion: (
        practiceKey: string,
        activeKey: string,
        overKey: string
      ) =>
        withDocument((document) =>
          reorderQuestion(document, practiceKey, activeKey, overKey)
        ),
      deleteQuestion: (practiceKey: string, questionKey: string) =>
        withDocument((document) =>
          deleteQuestion(document, practiceKey, questionKey)
        ),
    }),
    [commitStructureChange, replaceDocument, state.document, withDocument]
  );

  const importWorkbook = useCallback(
    async (file: File) => {
      if (importPending.current || state.saving) return false;
      if (!file.name.toLowerCase().endsWith(".xlsx")) {
        dispatch({
          type: "notice",
          notice: { type: "error", message: "", messageKey: "workbookExtension" },
        });
        return false;
      }
      if (
        (editing || state.dirty) &&
        !window.confirm(
          editing ? t("importVersionConfirm", { warning: t("versionImportWarning") })
            : t("importDraftConfirm")
        )
      ) {
        return false;
      }
      importPending.current = true;
      dispatch({ type: "importing", importing: true });
      dispatch({ type: "notice", notice: null });
      try {
        const body = new FormData();
        body.append("file", file);
        if (sourceModelId) body.append("sourceModelId", sourceModelId);
        if (state.document?.domainId) {
          body.append("domainId", String(state.document.domainId));
        }
        const response =
          await apiClient.post<MaturityModelEditorImportResponse>(
            "/api/v1/maturity-model/editor/parse-upload",
            body
          );
        if (!response.data.success || !response.data.document) throw { response };
        const reconciled = prepareWorkbookImport(response.data, editing, state.document, state.baseline);
        dispatch({ type: "initialize", document: reconciled, dirty: true, provenance: editing ? "import" : "source" });
        dispatch({ type: "entryChoice", entryChoice: "manual" });
        dispatch({
          type: "notice",
          notice: {
            type: response.data.warnings?.length || editing ? "warning" : "success",
            message: "",
            messageKey: "workbookLoaded",
            warningDetails: response.data.warningDetails,
            versionImport: editing,
          },
        });
        return true;
      } catch (error: any) {
        dispatch({
          type: "notice",
          notice: workbookImportNotice(error),
        });
        return false;
      } finally {
        importPending.current = false;
        dispatch({ type: "importing", importing: false });
      }
    },
    [editing, state.dirty, state.document, state.baseline, state.saving, sourceModelId, t]
  );

  const selectIssue = useCallback((issue: EditorIssue) => {
    dispatch({ type: "step", step: issue.step });
    if (issue.selection) {
      dispatch({ type: "select", selection: issue.selection });
    }
    if (issue.field) {
      window.setTimeout(() => {
        if (issue.tab) {
          document.querySelector<HTMLButtonElement>(`[data-editor-tab="${issue.tab}"]`)?.click();
        }
        window.setTimeout(() => document.getElementById(issue.field!)?.focus(), 0);
      }, 50);
    }
  }, []);

  const save = useCallback(async () => {
    if (!state.document || state.saving || importPending.current) return;
    if (errors.length) {
      dispatch({
        type: "notice",
        notice: {
          type: "error",
          message: "",
          messageKey: "resolveBlockingIssues",
          messageValues: { count: errors.length },
        },
      });
      dispatch({ type: "step", step: "review" });
      return;
    }
    dispatch({ type: "saving", saving: true });
    dispatch({ type: "notice", notice: null });
    try {
      const payload = serializeDocument(state.document);
      const response = editing
        ? await apiClient.post<MaturityModel>(
            `/api/v1/maturity-model/${sourceModelId}/versions/editor`,
            payload
          )
        : await apiClient.post<MaturityModel>(
            "/api/v1/maturity-model/editor",
            payload
          );
      clearDraft();
      dispatch({ type: "clean" });
      const modelRootId = response.data.baseModelId ?? response.data.id;
      router.push(
        `/curator/maturity-models/${modelRootId}/versions/${response.data.id}`
      );
    } catch (error) {
      dispatch({
        type: "notice",
        notice: {
          type: "error",
          message: "",
          messageKey: editorSaveErrorKey(error, editing),
        },
      });
    } finally {
      dispatch({ type: "saving", saving: false });
    }
  }, [
    clearDraft,
    editing,
    errors.length,
    router,
    sourceModelId,
    state.document,
    state.saving,
  ]);

  const cancel = useCallback(() => {
    if (state.dirty && !confirmLeaveEditor(t("leaveConfirm"))) return;
    router.push(
      editing && returnHref
        ? returnHref
        : editing && sourceModelId
        ? `/curator/maturity-models/${sourceModelId}`
        : "/curator/maturity-models"
    );
  }, [editing, returnHref, router, sourceModelId, state.dirty, t]);

  const setStep = useCallback((step: EditorStep) => {
    dispatch({ type: "step", step });
  }, []);
  const select = useCallback((selection: Selection) => {
    dispatch({ type: "select", selection });
  }, []);
  const selectManual = useCallback(() => {
    dispatch({ type: "entryChoice", entryChoice: "manual" });
  }, []);
  const dismissNotice = useCallback(() => {
    dispatch({ type: "notice", notice: null });
  }, []);

  const changes = useMemo(() => state.document ? compareDocuments(state.baseline, state.document, t, state.provenance, domains, value => format.number(value, { maximumSignificantDigits: 21 })) : null, [state.baseline, state.document, state.provenance, domains, t, format]);

  const revertChange = useCallback((entryId: string) => {
    if (!state.document || !state.baseline || state.saving || state.importing) return;
    try {
      const next = revertEditorChange(state.document, state.baseline, entryId, t);
      if (next === state.document) return;
      setLastRevert({ before: state.document, after: next });
      replaceDocument(next, null);
    } catch (error) {
      dispatch({ type: "notice", notice: { type: "error", message: "", messageKey: error instanceof EditorRevertError ? error.messageKey : error instanceof ModuleRelationshipError ? error.issue.messageKey : "revertFailed", messageValues: error instanceof ModuleRelationshipError ? error.issue.values : undefined } });
    }
  }, [state.document, state.baseline, state.saving, state.importing, replaceDocument, t]);
  const canUndoRevert = Boolean(lastRevert && state.document === lastRevert.after && !state.saving && !state.importing);
  const undoRevert = useCallback(() => {
    if (!lastRevert || !canUndoRevert) return;
    replaceDocument(lastRevert.before, null);
    setLastRevert(null);
  }, [lastRevert, canUndoRevert, replaceDocument]);

  return {
    state,
    changes,
    revertChange,
    canUndoRevert,
    undoRevert,
    draftError,
    editing,
    domains,
    issues,
    errors,
    issueCountByStep,
    structureCommands,
    replaceDocument,
    setStep,
    select,
    selectManual,
    dismissNotice,
    importWorkbook,
    selectIssue,
    save,
    cancel,
  };
}
