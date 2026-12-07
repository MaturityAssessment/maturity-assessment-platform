import { editorSortAccessibility } from "../../components/editorSortAccessibility";
import { useTranslations, useFormatter } from "next-intl";
import ElementListFrame from "./ElementListFrame";
import { branchingSummary, editableBranching } from "../../model/questionBranchingEditor";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronUpIcon, ChevronDownIcon, ChevronRightIcon, LinkIcon, TrashIcon } from "@heroicons/react/24/outline";
import type { EditorIssue } from "../../model/editorTypes";
import type { ModelEditorQuestion } from "@/api/types";
import ChildWeightField from "../../components/ChildWeightField";

export default function QuestionReorderList({
  questions,
  issues = [],
  selectedKey,
  onReorder,
  onSelect,
  onDelete,
  onWeightChange,
}: {
  questions: ModelEditorQuestion[];
  issues?: EditorIssue[];
  /** The question open in the side sheet. */
  selectedKey?: string;
  onSelect: (questionKey: string) => void;
  onReorder: (activeKey: string, overKey: string) => void;
  onDelete: (question: ModelEditorQuestion) => void;
  onWeightChange?: (questionKey: string, weight: number) => void;
}) {
  const t = useTranslations("editor");
  const format = useFormatter();
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  return (
    <DndContext
      accessibility={editorSortAccessibility(t, (id) => {
          const item = questions.find((candidate) => candidate.clientKey === id);
          return item ? item.text || item.code : t("element");
        })}
        sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (!over || active.id === over.id) return;
        onReorder(String(active.id), String(over.id));
      }}
    >
      <SortableContext
        items={questions.map((question) => question.clientKey)}
        strategy={verticalListSortingStrategy}
      >
        <ElementListFrame questionLayout label={t("questionKind")} weighted={!!onWeightChange}>
          {questions.map((question, questionIndex) => (
            <SortableQuestionOrderItem
              key={question.clientKey}
              question={question}
              selected={question.clientKey === selectedKey}
              dependencyText={branchingSummary(editableBranching(question, questions), questions, t, value => format.number(value, { maximumFractionDigits: 8 }))}
              issues={issues.filter((issue) => issue.questionKey === question.clientKey)}
              questionIndex={questionIndex}
              questionCount={questions.length}
              onMove={(direction) => {
                const target = questions[questionIndex + direction];
                if (target) onReorder(question.clientKey, target.clientKey);
              }}
              onSelect={() => onSelect(question.clientKey)}
              onDelete={() => onDelete(question)}
              onWeightChange={onWeightChange ? (weight) => onWeightChange(question.clientKey, weight) : undefined}
            />
          ))}
        </ElementListFrame>
      </SortableContext>
    </DndContext>
  );
}

function SortableQuestionOrderItem({
  question,
  selected,
  dependencyText,
  issues,
  questionIndex,
  questionCount,
  onMove,
  onSelect,
  onDelete,
  onWeightChange,
}: {
  question: ModelEditorQuestion;
  selected: boolean;
  dependencyText: string;
  issues: EditorIssue[];
  questionIndex: number;
  questionCount: number;
  onMove: (direction: -1 | 1) => void;
  onSelect: () => void;
  onDelete: () => void;
  onWeightChange?: (weight: number) => void;
}) {
  const t = useTranslations("editor");
  const {
    attributes,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: question.clientKey });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 20 : undefined,
      }}
      className={`group relative grid grid-cols-[2rem_minmax(0,1fr)] items-center gap-x-3 gap-y-3 px-4 py-4 transition motion-reduce:transition-none first:rounded-t-xl last:rounded-b-xl ${onWeightChange ? "@lg:grid-cols-[2rem_minmax(0,1fr)_5rem_2rem]" : "@lg:grid-cols-[2rem_minmax(0,1fr)_2rem]"} ${isDragging ? "z-20 bg-portal-50 shadow-lg" : selected ? "bg-portal-50 shadow-[inset_3px_0_0_rgb(var(--portal-600))]" : "bg-white hover:bg-slate-50"}`}
    >
      <div className="col-start-1 row-start-1 flex flex-col items-center">
        <button type="button" disabled={questionIndex === 0} onClick={() => onMove(-1)}
          aria-label={t("moveQuestionUp", { number: questionIndex + 1 })} title={t("moveUp")}
          className="flex h-6 w-8 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-portal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-portal-400 disabled:cursor-not-allowed disabled:opacity-20">
          <ChevronUpIcon aria-hidden="true" className="h-3.5 w-3.5" />
        </button>
        <button
          ref={setActivatorNodeRef}
          type="button"
          aria-label={t("dragQuestion", { number: questionIndex + 1 })}
          title={t("dragNumber")}
          className="flex h-6 w-8 cursor-grab touch-none items-center justify-center rounded text-sm font-medium tabular-nums text-gray-500 outline-none hover:bg-portal-50 hover:text-portal-700 focus-visible:ring-2 focus-visible:ring-portal-400 active:cursor-grabbing"
          {...attributes}
          {...listeners}
        aria-roledescription={t("draggableElement")}
        >
          {questionIndex + 1}
        </button>
        <button type="button" disabled={questionIndex === questionCount - 1} onClick={() => onMove(1)}
          aria-label={t("moveQuestionDown", { number: questionIndex + 1 })} title={t("moveDown")}
          className="flex h-6 w-8 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-portal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-portal-400 disabled:cursor-not-allowed disabled:opacity-20">
          <ChevronDownIcon aria-hidden="true" className="h-3.5 w-3.5" />
        </button>
      </div>
      <button
        type="button"
        onClick={onSelect}
        aria-haspopup="dialog"
        aria-expanded={selected}
        data-question-key={question.clientKey}
        aria-label={t("editQuestionNamed", { number: questionIndex + 1, name: question.text || t("questionUntitled") })}
        className="group/question col-start-2 row-start-1 flex min-w-0 items-center gap-3 rounded-lg px-1 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-portal-400"
      >
        <span className="min-w-0 flex-1">
          <span title={question.text || t("questionUntitled")} className="block truncate text-sm font-medium leading-6 text-gray-900 group-hover/question:text-portal-800">
            {question.text || t("questionUntitled")}
          </span>
          <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs leading-5 text-gray-500">
            <span className="rounded-md bg-gray-100 px-2 py-0.5 font-medium text-gray-600">
              {question.type ? t(`answerType_${question.type}`) : t("selectAnswerType")}
            </span>
            <span className="font-mono text-[11px] [overflow-wrap:anywhere]">{question.code}</span>
            <span>{question.required ? t("required") : t("optional")}</span>
            {(question.dependsOnQuestionCode || question.branchingRule) && (
              <span className="inline-flex min-w-0 items-center gap-1.5 text-gray-600">
                <LinkIcon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                <span className="[overflow-wrap:anywhere]">{dependencyText}</span>
              </span>
            )}
          </span>
          {issues.length > 0 && (
            <span className="mt-2 block text-xs text-amber-800">
              <span className="font-semibold">⚠ {t("issueCount", { count: issues.length })}: </span>
              {issues.map((issue) => issue.message).join(" ")}
            </span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-gray-400 group-hover/question:text-portal-700">
          <ChevronRightIcon aria-hidden="true" className="h-4 w-4" />
        </span>
      </button>
      {onWeightChange && (
        <ChildWeightField
          compact
          id={`question-${question.clientKey}-weight`}
          name={question.text || question.code}
          value={question.weight}
          allowZero={!question.required}
          onChange={onWeightChange}
        />
      )}
      <button type="button" disabled={questionCount <= 1} onClick={onDelete}
        aria-label={t("deleteQuestionNumber", { number: questionIndex + 1 })} title={t("deleteQuestion")}
        className={`col-start-2 row-start-2 justify-self-end rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-portal-400 disabled:cursor-not-allowed disabled:opacity-25 ${onWeightChange ? "@lg:col-start-4" : "@lg:col-start-3"} @lg:row-start-1`}>
        <TrashIcon aria-hidden="true" className="h-4 w-4" />
      </button>
    </div>
  );
}
