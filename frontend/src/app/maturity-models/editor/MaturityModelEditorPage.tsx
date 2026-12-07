"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { TopNavbar, PageLoading } from "@/components";
import EditorChrome, { MODELS_HREF } from "./components/EditorChrome";
import { useMaturityModelEditor } from "./hooks/useMaturityModelEditor";
import TargetProfilesStep from "./steps/TargetProfilesStep";
import OverviewStep from "./steps/OverviewStep";
import ReviewStep from "./steps/ReviewStep";
import ScaleStep from "./steps/ScaleStep";
import StructureStep from "./steps/structure/StructureStep";
import MaturityModelEditorEntryChoice from "./MaturityModelEditorEntryChoice";
import type { EditorIssue, EditorStep, Selection } from "./model/editorTypes";

type Props = {
  sourceModelId?: string;
  returnHref?: string;
};

export default function MaturityModelEditorPage({
  sourceModelId,
  returnHref,
}: Props) {
  const t = useTranslations("editor");
  const editor = useMaturityModelEditor(sourceModelId, returnHref);
  const [issueToFocus, setIssueToFocus] = useState<EditorIssue | null>(null);
  const {
    state,
    editing,
    domains,
    issues,
    issueCountByStep,
    structureCommands,
  } = editor;

  useEffect(() => {
    if (issueToFocus?.field && state.step === issueToFocus.step) {
      // The selected tab is already rendered. The question sheet also focuses after portalling.
      document.getElementById(issueToFocus.field)?.focus();
    }
  }, [issueToFocus, state.step]);

  const openStep = (step: EditorStep) => {
    setIssueToFocus(null);
    editor.setStep(step);
  };
  const selectElement = (selection: Selection) => {
    setIssueToFocus(null);
    editor.select(selection);
  };

  if (state.loading) {
    return <PageLoading message={t("loading")} />;
  }
  if (state.loadError) {
    return (
      <div className="min-h-screen bg-gray-50">
        <TopNavbar title={t("title")} />
        <div className="mx-auto max-w-3xl px-4 py-16 text-center">
          <h1 className="text-xl font-semibold text-gray-950">
            {t("openFailed")}
          </h1>
          <p className="mt-2 text-gray-600">{t("loadFailed")}</p>
          <button className="mt-6 text-portal-600" onClick={editor.cancel}>
            {t("returnModels")}
          </button>
        </div>
      </div>
    );
  }

  if (!editing && !state.entryChoice) {
    return (
      <MaturityModelEditorEntryChoice
        notice={state.notice}
        importing={state.importing}
        onSelectManual={editor.selectManual}
        onCancel={editor.cancel}
        onImportFile={editor.importWorkbook}
        onDismissNotice={editor.dismissNotice}
      />
    );
  }

  if (!state.document) {
    return <PageLoading message={t("preparing")} />;
  }

  const counts = editor.changes?.counts;
  return (
    <EditorChrome
      editing={editing}
      model={editing ? { name: state.document.name, href: returnHref ?? `${MODELS_HREF}/${sourceModelId}` } : undefined}
      step={state.step}
      dirty={state.dirty}
      saving={state.saving}
      importing={state.importing}
      notice={state.notice}
      issueCountByStep={issueCountByStep}
      issues={issues}
      fullBleed={state.step === "structure"}
      changeCount={editing && counts ? counts.added + counts.updated + counts.removed + counts.order + (editor.changes?.releaseNotes ? 1 : 0) : null}
      onStepChange={openStep}
      onDismissNotice={editor.dismissNotice}
      onSave={editor.save}
    >
      {editor.draftError && <p role="status" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{t(editor.draftError)}</p>}
      {state.step === "overview" && (
        <OverviewStep
          document={state.document}
          domains={domains}
          editing={editing}
          importing={state.importing}
          onChange={editor.replaceDocument}
          onImportWorkbook={(file) => editor.importWorkbook(file, { confirmed: true })}
        />
      )}
      {state.step === "scale" && (
        <ScaleStep
          document={state.document}
          onChange={editor.replaceDocument}
        />
      )}
      {state.step === "structure" && (
        <StructureStep
          document={state.document}
          selection={state.selection}
          issues={issues}
          initialIssue={issueToFocus}
          onSelect={selectElement}
          commands={structureCommands}
        />
      )}
      {state.step === "profiles" && <TargetProfilesStep document={state.document} onChange={editor.replaceDocument} />}
      {state.step === "review" && editor.changes && (
        <ReviewStep
          changes={editor.changes}
          onRevert={state.baseline && !state.saving && !state.importing ? editor.revertChange : undefined}
          onUndoRevert={editor.canUndoRevert ? editor.undoRevert : undefined}
          document={state.document}
          issues={issues}
          editing={editing}
          onIssueClick={(issue) => {
            setIssueToFocus(issue);
            editor.selectIssue(issue);
          }}
          onOpenStep={openStep}
          onOpenElement={(selection) => {
            selectElement(selection);
            openStep("structure");
          }}
        />
      )}
    </EditorChrome>
  );
}
