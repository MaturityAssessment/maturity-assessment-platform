"use client";

import type { RequestIssue } from "@/i18n/requestError";
import { useTranslations } from "next-intl";

import type { AssessmentEvidenceInputItem, EvidenceRequirement } from "@/api/types";
import { acceptsEvidenceType, createEvidenceClientId, hasValidEvidenceItems, MAX_EVIDENCE_ITEMS_PER_FIELD } from "@/app/assessment/assessmentEvidence";
import { Button } from "@/components/ui/button";
import { FilePlus2, Link2, Pencil, StickyNote, Trash2 } from "lucide-react";
import { useState } from "react";
import EvidenceDialog from "./EvidenceDialog";
import EvidenceItemDetails from "./EvidenceItemDetails";
import EvidenceItemEditor,{ mergeEvidenceEdit,type EvidenceEditorSave } from "./EvidenceItemEditor";
import type { EvidenceReferenceProps } from "./EvidenceQuestionReferences";

interface EvidenceUploadProps extends EvidenceReferenceProps {
  practiceId: number;
  items: AssessmentEvidenceInputItem[];
  onItemsChange: (items: AssessmentEvidenceInputItem[]) => void | boolean;
  required?: boolean;
  allowedType?: "file" | "link" | "both";
  readOnly?: boolean;
  requirement?: EvidenceRequirement;
  onDownload?: (evidenceId: number, fileName?: string | null) => void;
}

type EditorState = { item: AssessmentEvidenceInputItem; referencesOnly: boolean; isNew: boolean };

export default function EvidenceUpload({ practiceId, items, onItemsChange, required = false,
  allowedType = "both", readOnly = false, questions = [], inactiveQuestionIds, requirement, evidenceRequirements = [], onDownload, currentEvidenceFreshness, historicalEvidenceValidity }: EvidenceUploadProps) {
  const te = useTranslations("evidence");
  const errors = useTranslations("errors");
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [error, setError] = useState<RequestIssue | null>(null);
  const remainingSlots = MAX_EVIDENCE_ITEMS_PER_FIELD - items.length;
  const add = (type: AssessmentEvidenceInputItem["type"]) => {
    if (remainingSlots <= 0) return;
    setEditor({ isNew: true, referencesOnly: false, item: {
      id: createEvidenceClientId(), practiceId, type, description: "", file: null, url: "", referencedQuestionIds: [], requirementCode: requirement?.code,
    } });
  };
  const save: EvidenceEditorSave = (draft, original) => {
    if (!editor || readOnly) return;
    if (editor.isNew) {
      if (items.length >= MAX_EVIDENCE_ITEMS_PER_FIELD) { setError({ key: "evidenceGroupLimit" }); return; }
      if (onItemsChange([...items, draft]) === false) return;
    } else {
      if (onItemsChange(items.map(item => item.id !== draft.id ? item : editor.referencesOnly
        ? { ...item, referencedQuestionIds: [...(draft.referencedQuestionIds || [])] }
        : mergeEvidenceEdit(item, draft, original))) === false) return;
    }
    setError(null);
    setEditor(null);
  };

  return <div className="space-y-3">
    {!items.length && <div className="rounded-xl border border-dashed border-slate-300 bg-white/80 px-5 py-6 text-center text-sm text-slate-500">
      {readOnly ? te("noEvidence") : requirement?.format === "FILE" ? te("uploadDocument")
        : requirement?.format === "URL" ? te("addHttps")
        : requirement?.format === "FILE_OR_URL" ? te("uploadOrLink")
        : te("uploadAny")}
    </div>}
    {items.map(item => <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
      <EvidenceItemDetails currentEvidenceFreshness={currentEvidenceFreshness} historicalEvidenceValidity={historicalEvidenceValidity} item={item} questions={questions} inactiveQuestionIds={inactiveQuestionIds} evidenceRequirements={evidenceRequirements}
        onDownload={onDownload && item.evidenceId ? () => onDownload(item.evidenceId!, item.fileName) : undefined} />
      {!readOnly && <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <Button type="button" variant="outline" size="sm" onClick={() => setEditor({ item, referencesOnly: true, isNew: false })}>{te("referenceQuestions")}</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setEditor({ item, referencesOnly: false, isNew: false })}>
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> {te("edit")} </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => onItemsChange(items.filter(candidate => candidate.id !== item.id))}
          aria-label={te("remove")}><Trash2 className="h-4 w-4 text-red-600" aria-hidden="true" /></Button>
      </div>}
    </div>)}
    {!readOnly && <>
      <div className="flex flex-wrap items-center gap-2">
        {allowedType !== "link" && (!requirement || acceptsEvidenceType(requirement, "file")) && <Button type="button" variant="outline" size="sm" onClick={() => add("file")} disabled={remainingSlots <= 0}>
          <FilePlus2 className="h-4 w-4" aria-hidden="true" /> {te("addFile")} </Button>}
        {allowedType !== "file" && (!requirement || acceptsEvidenceType(requirement, "link")) && <Button type="button" variant="outline" size="sm" onClick={() => add("link")} disabled={remainingSlots <= 0}>
          <Link2 className="h-4 w-4" aria-hidden="true" /> {te("addLink")} </Button>}
        {allowedType === "both" && (!requirement || acceptsEvidenceType(requirement, "text")) && <Button type="button" variant="outline" size="sm" onClick={() => add("text")} disabled={remainingSlots <= 0}>
          <StickyNote className="h-4 w-4" aria-hidden="true" /> {te("addNote")} </Button>}
        <span className="text-xs text-slate-500">{te("itemCount", { count: items.length, total: MAX_EVIDENCE_ITEMS_PER_FIELD })}</span>
      </div>
      {required && !hasValidEvidenceItems(items) && <p className="text-sm font-medium text-amber-700">{te("minimumHelp")}</p>}
      <p className="text-xs text-slate-500">{te("limitsHelp")}{(!requirement || requirement.format === "ANY") && te("noteLimitHelp")}</p>
    </>}
    {error && <p role="alert" className="text-sm text-red-700">{errors(error.key, error.values)}</p>}
    {editor && !readOnly && <EvidenceDialog title={editor.referencesOnly ? te("referenceQuestions") : editor.isNew ? requirement ? te("addRequirement", { name: requirement.name }) : te("addSupporting") : te("edit")}
      onClose={() => { setEditor(null); setError(null); }}>
      <EvidenceItemEditor key={editor.item.id} initialItem={editor.item} referencesOnly={editor.referencesOnly} isNew={editor.isNew}
        questions={questions} inactiveQuestionIds={inactiveQuestionIds} allowedType={allowedType} evidenceRequirements={evidenceRequirements}
        onSave={save} onCancel={() => setEditor(null)} />
    </EvidenceDialog>}
  </div>;
}
