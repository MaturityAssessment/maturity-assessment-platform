"use client";

import type { RequestIssue } from "@/i18n/requestError";
import { useTranslations } from "next-intl";

import type { AssessmentEvidenceInputItem } from "@/api/types";
import { createEvidenceClientId, MAX_EVIDENCE_ITEMS_PER_FIELD } from "@/app/assessment/assessmentEvidence";
import { evidenceItemLabel, setEvidenceQuestionReference } from "@/app/assessment/evidenceReferences";
import { Button } from "@/components/ui/button";
import { Paperclip } from "lucide-react";
import { useState } from "react";
import EvidenceDialog from "./EvidenceDialog";
import EvidenceItemDetails from "./EvidenceItemDetails";
import EvidenceItemEditor from "./EvidenceItemEditor";
import type { EvidenceReferenceProps } from "./EvidenceQuestionReferences";

/**
 * Evidence linked to one question. `part` splits it for the question card: the links sit under
 * the answer and the add action joins the card's row of quiet actions.
 */
export default function QuestionEvidence({ questionId, practiceId, items, onItemsChange, part,
  readOnly = false, inactive = false, questions, inactiveQuestionIds, onDownload, evidenceRequirements = [] }: EvidenceReferenceProps & {
  questionId: number; practiceId: number; items: AssessmentEvidenceInputItem[];
  onItemsChange?: (items: AssessmentEvidenceInputItem[]) => void; readOnly?: boolean; inactive?: boolean;
  onDownload?: (evidenceId: number, fileName?: string | null) => void;
  part?: "links" | "add";
}) {
  const te = useTranslations("evidence");
  const errors = useTranslations("errors");
  const [dialog, setDialog] = useState<"add" | string | null>(null);
  const [mode, setMode] = useState<"new" | "existing">("new");
  const [newItem, setNewItem] = useState<AssessmentEvidenceInputItem | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<RequestIssue | null>(null);
  const linked = items.filter(item => item.referencedQuestionIds?.includes(questionId));
  const canEdit = !readOnly && Boolean(onItemsChange);
  const canAdd = items.filter(item => !item.requirementCode).length < MAX_EVIDENCE_ITEMS_PER_FIELD
    || evidenceRequirements.some(requirement => items.filter(item => item.requirementCode === requirement.code).length < MAX_EVIDENCE_ITEMS_PER_FIELD);
  const viewedItem = items.find(item => item.id === dialog);
  const close = () => { setDialog(null); setError(null); };

  const showLinks = part !== "add";
  const showAdd = part !== "links" && canEdit && !inactive;
  if ((!showLinks || linked.length === 0) && !showAdd && !viewedItem && dialog !== "add") return null;

  const content = <>
    {showLinks && linked.length > 0 && <ul aria-label={te("linkedToQuestion")} className="flex flex-wrap gap-1.5">
      {linked.map(item => <li key={item.id} className="min-w-0 max-w-full">
        <button type="button" title={evidenceItemLabel(te, item)} onClick={() => setDialog(item.id)}
          className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-full bg-slate-100 px-2.5 text-[13px] font-medium text-slate-700 hover:bg-slate-200 focus-visible:outline-portal-600">
          <Paperclip className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{evidenceItemLabel(te, item)}</span>{inactive && <span>{te("inactiveBullet")}</span>}
        </button>
      </li>)}
    </ul>}
    {showAdd && <button type="button" className={part === "add"
      ? "inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-[13px] font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400"
      : "inline-flex items-center gap-1.5 rounded-md py-1 text-xs font-medium text-indigo-700 hover:underline focus-visible:outline-indigo-600"}
      onClick={() => {
        setMode(canAdd ? "new" : "existing");
        setSelected(new Set(linked.map(item => item.id)));
        const defaultRequirement = items.filter(item => !item.requirementCode).length >= MAX_EVIDENCE_ITEMS_PER_FIELD
          ? evidenceRequirements.find(requirement => items.filter(item => item.requirementCode === requirement.code).length < MAX_EVIDENCE_ITEMS_PER_FIELD) : undefined;
        setNewItem({ id: createEvidenceClientId(), practiceId, type: defaultRequirement?.format === "URL" ? "link" : "file", description: "", file: null, url: "", referencedQuestionIds: [questionId],
          requirementCode: defaultRequirement?.code });
        setDialog("add");
      }}><Paperclip className={part === "add" ? "size-[15px]" : "h-3.5 w-3.5"} aria-hidden="true" /> {te("add")}</button>}
    {showAdd && dialog === "add" && <EvidenceDialog title={te("forQuestion")} onClose={close}>
      <div className="mb-5 flex gap-2" role="group" aria-label={te("source")}>
        <Button type="button" variant={mode === "new" ? "default" : "outline"} aria-pressed={mode === "new"} disabled={!canAdd} onClick={() => setMode("new")}>{te("addNew")}</Button>
        <Button type="button" variant={mode === "existing" ? "default" : "outline"} aria-pressed={mode === "existing"} onClick={() => setMode("existing")}>{te("useExisting")}</Button>
      </div>
      {!canAdd && <p className="mb-4 text-sm text-slate-600">{te("practiceLimitHelp")}</p>}
      {mode === "new" && newItem ? <EvidenceItemEditor isNew initialItem={newItem} evidenceRequirements={evidenceRequirements} questions={questions} inactiveQuestionIds={inactiveQuestionIds}
        onCancel={close} onSave={draft => {
          if (items.filter(item => (item.requirementCode || null) === (draft.requirementCode || null)).length >= MAX_EVIDENCE_ITEMS_PER_FIELD) {
            setError({ key: "evidenceGroupLimit" }); return;
          }
          onItemsChange?.([...items, draft]);
          close();
        }} /> : <form onSubmit={event => {
          event.preventDefault();
          const next = items.reduce((current, item) => setEvidenceQuestionReference(current, item.id, questionId, selected.has(item.id)), items);
          onItemsChange?.(next);
          close();
        }}>
          <fieldset className="max-h-72 space-y-2 overflow-y-auto">
            <legend className="mb-3 text-sm text-slate-600">{te("selectExisting")}</legend>
            {items.map(item => <label key={item.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 text-sm">
              <input type="checkbox" className="mt-1 accent-indigo-600" checked={selected.has(item.id)} onChange={event => {
                const checked = event.target.checked;
                setSelected(current => { const next = new Set(current); if (checked) next.add(item.id); else next.delete(item.id); return next; });
              }} />
              <span className="min-w-0 break-words"><span className="font-medium text-slate-900">{evidenceItemLabel(te, item)}</span>
                {item.description && <span className="mt-1 line-clamp-2 text-xs text-slate-500">{item.description}</span>}
              </span>
            </label>)}
            {!items.length && <p className="py-4 text-sm text-slate-500">{te("noExisting")}</p>}
          </fieldset>
          <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button type="button" variant="outline" onClick={close}>{te("cancel")}</Button><Button type="submit" disabled={!items.length}>{te("saveReferences")}</Button>
          </div>
        </form>}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{errors(error.key, error.values)}</p>}
    </EvidenceDialog>}
    {showLinks && viewedItem && <EvidenceDialog title={te("linkedPractice")} onClose={close}>
      <EvidenceItemDetails item={viewedItem} questions={questions} inactiveQuestionIds={inactiveQuestionIds}
        evidenceRequirements={evidenceRequirements}
        onDownload={onDownload && viewedItem.evidenceId ? () => onDownload(viewedItem.evidenceId!, viewedItem.fileName) : undefined} />
      {canEdit && <Button type="button" variant="outline" size="sm" className="mt-5" onClick={() => {
        onItemsChange?.(setEvidenceQuestionReference(items, viewedItem.id, questionId, false)); close();
      }}>{te("removeReference")}</Button>}
    </EvidenceDialog>}
  </>;
  return part === "add" ? content : <div className="mt-3 space-y-2">{content}</div>;
}
