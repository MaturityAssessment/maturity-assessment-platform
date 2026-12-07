import { useTranslations } from "next-intl";
import { gatingChildren } from "../../model/conditionalGating";
import PracticeEvidenceEditor from "./PracticeEvidenceEditor";
import { useMemo, useState } from "react";
import { PlusIcon } from "@heroicons/react/24/outline";
import type {
  ModelEditorDimension,
  ModelEditorModule,
  ModelEditorPractice,
  ModelEditorQuestion,
  MaturityModelEditorDocument,
} from "@/api/types";
import {
  CodeField,
  inputClass,
  labelClass,
} from "../../components/FormFields";
import { suggestCode } from "../../model/editorDocument";
import { codePrefix } from "../../model/editorCodes";
import type {
  Selection,
  StructureEditorCommands,
} from "../../model/editorTypes";
import { validateDocument } from "../../model/editorValidation";
import QuestionEditor from "./QuestionEditor";
import PracticePreview from "./PracticePreview";
import QuestionReorderList from "./QuestionReorderList";
import QuestionDependenciesPreview from "./QuestionDependenciesPreview";
import { editableBranching, parentCodes } from "../../model/questionBranchingEditor";
import ItemHeader from "./ItemHeader";
import { TEXT_LIMITS } from "@/config/textLimits";
import AggregationRuleField from "../../components/AggregationRuleField";
import GatingRuleField from "../../components/GatingRuleField";
import ScoreLimitFields from "../../components/ScoreLimitFields";
import ElementEditorTabs, { EditorSectionHeading } from "./ElementEditorTabs";
import type { IssueDestination } from "../../model/issueNavigation";

export default function PracticeEditor({
  document,
  dimension,
  module,
  practice,
  onSelect,
  commands,
  initialDestination,
}: {
  document: MaturityModelEditorDocument;
  dimension?: ModelEditorDimension;
  module: ModelEditorModule;
  practice: ModelEditorPractice;
  onSelect: (selection: Selection) => void;
  commands: StructureEditorCommands;
  initialDestination?: IssueDestination;
}) {
  const t = useTranslations("editor");
  const [selectedQuestionKey, setSelectedQuestionKey] = useState<string | null>(initialDestination?.questionKey ?? null);
  const [questionEditorSection, setQuestionEditorSection] = useState<"details" | "dependencies">(initialDestination?.questionSection ?? "details");
  const [questionFocusField, setQuestionFocusField] = useState(initialDestination?.questionKey ? initialDestination.field : undefined);
  const openQuestion = (key: string, section: "details" | "dependencies" = "details") => {
    setSelectedQuestionKey(key);
    setQuestionEditorSection(section);
    setQuestionFocusField(undefined);
  };
  const [questionCount, setQuestionCount] = useState(practice.questions.length);
  if (questionCount !== practice.questions.length) {
    setQuestionCount(practice.questions.length);
    if (selectedQuestionKey === "__new__") {
      setSelectedQuestionKey(practice.questions.at(-1)?.clientKey ?? null);
    }
  }
  const questionIssues = useMemo(() => validateDocument(document, t).filter(
    (issue) => issue.selection?.key === practice.clientKey && issue.questionKey
  ), [document, practice.clientKey, t]);
  const selectedQuestion = practice.questions.find((question) => question.clientKey === selectedQuestionKey);
  const selectedQuestionIndex = selectedQuestion ? practice.questions.indexOf(selectedQuestion) : -1;
  const practiceIndex = module.practices.findIndex(
    (candidate) => candidate.clientKey === practice.clientKey
  );
  const update = (next: ModelEditorPractice) =>
    commands.updatePractice(module.clientKey, practice.clientKey, next);

  const deleteQuestion = (question: ModelEditorQuestion) => {
    const dependents = practice.questions.filter(
      (candidate) =>
        parentCodes(editableBranching(candidate, practice.questions)).some(code => code.toLowerCase() === question.code.toLowerCase())
    );
    const evidenceLinks = practice.evidenceRequirements?.filter(requirement => requirement.questionCodes?.some(code => code.toLowerCase() === question.code.toLowerCase())).length ?? 0;
    if ((dependents.length || evidenceLinks) && !window.confirm(
      t("deleteLinkedQuestionConfirm", { dependencies: dependents.length, evidence: evidenceLinks })
    )) return;
    commands.deleteQuestion(practice.clientKey, question.clientKey);
    setSelectedQuestionKey(null);
  };

  return (
    <>
      <ItemHeader
        kind="practice"
        crumbs={[
          ...(dimension ? [{ label: dimension.name || t("dimensionUntitled"), onSelect: () => onSelect({ type: "dimension", key: dimension.clientKey }) }] : []),
          { label: module.name || t("moduleUntitled"), onSelect: () => onSelect({ type: "module", key: module.clientKey }) },
        ]}
        code={practice.code}
        name={practice.name}
        context={t("practiceContext", { count: practice.questions.length })}
        canMoveUp={practiceIndex > 0}
        canMoveDown={practiceIndex < module.practices.length - 1}
        canDelete={module.practices.length > 1}
        onMoveUp={() =>
          commands.movePractice(module.clientKey, practice.clientKey, -1)
        }
        onMoveDown={() =>
          commands.movePractice(module.clientKey, practice.clientKey, 1)
        }
        onDelete={() => {
          const message = t("practiceDeleteConfirm");
          if (!window.confirm(message))
            return;
          commands.deletePractice(module.clientKey, practice.clientKey);
        }}
      />
      <ElementEditorTabs
        kind="practice"
        initialTab={initialDestination?.tab}
        tabs={[
          {
            id: "details",
            label: t("detailsTab"),
            content: (
              <>
                <EditorSectionHeading
                  title={t("practiceDetails")}
                  description={t("practiceDetailsHelp")}
                />
                <div className="grid gap-6 rounded-xl border border-gray-200 bg-white p-4 @lg:p-5 @2xl:grid-cols-2">
                  <label className={labelClass}>
                    {t("name")} <span className="text-portal-600" aria-hidden="true">*</span>
                    <input
                      className={inputClass}
                      id={`practice-${practice.clientKey}-name`}
                      value={practice.name}
                      aria-required="true"
                      placeholder={t("practiceNamePlaceholder")}
                      maxLength={TEXT_LIMITS.name}
                      onChange={(event) =>
                        update({
                          ...practice,
                          name: event.target.value,
                          code:
                            practice.codeLocked || practice.name ||
                            practice.code !== suggestCode("P", practiceIndex + 1, "Practice")
                              ? practice.code
                              : suggestCode(
                                  "P",
                                  practiceIndex + 1,
                                  event.target.value
                                ),
                        })
                      }
                    />
                  </label>
                  <CodeField
                    id={`practice-${practice.clientKey}-code`}
                    value={practice.code}
                    prefix={codePrefix("P", practiceIndex + 1)}
                    locked={practice.codeLocked}
                    onChange={(code) => update({ ...practice, code })}
                  />
                  <label className={`${labelClass} @2xl:col-span-2`}>
                    <span className="flex items-center justify-between gap-3">
                      {t("description")} <span className="text-xs font-normal text-gray-400">{t("optional")}</span>
                    </span>
                    <textarea
                      rows={5}
                      className={`${inputClass} resize-y leading-6`}
                      id={`practice-${practice.clientKey}-description`}
                      value={practice.description}
                      maxLength={TEXT_LIMITS.description}
                      placeholder={t("practiceDescriptionPlaceholder")}
                      onChange={(event) =>
                        update({ ...practice, description: event.target.value })
                      }
                    />
                  </label>

                </div>
              </>
            ),
          },
          {
            id: "evidence",
            label: t("evidenceTab"),
            count: practice.evidenceRequirements?.length ?? 0,
            content: <PracticeEvidenceEditor requirements={practice.evidenceRequirements ?? []} questions={practice.questions}
              onChange={evidenceRequirements => update({ ...practice, evidenceRequirements, requiresEvidence: evidenceRequirements.some(item => item.required) })} />,
          },
          {
            id: "scoring",
            label: t("scoringTab"),
            content: (
              <>
                <EditorSectionHeading
                  title={t("scoreCalculation")}
                  description={t("questionScoringHelp")}
                />
                <AggregationRuleField
                  cards
                  id={`practice-${practice.clientKey}-aggregation-rule`}
                  label={t("questionAggregation")}
                  value={practice.aggregationRule}
                  onChange={(aggregationRule) =>
                    update({ ...practice, aggregationRule })
                  }
                />
                <ScoreLimitFields
                  owner={practice}
                  onChange={(scoreLimits) => update({ ...practice, scoreLimits })}
                />
              </>
            ),
          },
          {
            id: "gating",
            label: t("gatingTab"),
            count: (practice.conditionalGatingRules?.length ?? 0) + (practice.childStateGatingRules?.length ?? 0),
            content: (
              <GatingRuleField
                idPrefix={`practice-${practice.clientKey}`}
                aggregationRule={practice.aggregationRule}
                isPractice={true}
                childType="question"
                childStateGatingRules={practice.childStateGatingRules}
                conditionalGatingRules={practice.conditionalGatingRules}
                childOptions={gatingChildren(document, practice.clientKey)}
                minimumCoverage={practice.minimumCoverage}
                minimumIncludedCount={practice.minimumIncludedCount}
                onChange={(thresholds) => update({ ...practice, ...thresholds })}
              />
            ),
          },
          {
            id: "dependencies",
            label: t("dependenciesTab"),
            count: practice.questions.filter(question => editableBranching(question, practice.questions)).length,
            content: <QuestionDependenciesPreview practice={practice} onSelect={key => openQuestion(key, "dependencies")} />,
          },
          {
            id: "questions",
            label: t("questionsTab"),
            issueCount: questionIssues.length,
            count: practice.questions.length,
            content: (
              <>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <EditorSectionHeading title={t("questionsTab")} description={practice.aggregationRule === "WEIGHTED_AVERAGE"
                    ? t("questionsWeightedHelp")
                    : t("questionsHelp")} />
                  <button type="button" onClick={() => {
                    openQuestion("__new__");
                    commands.addQuestion(practice.clientKey);
                  }} className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-[13px] font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400">
                    <PlusIcon className="h-4 w-4" /> {t("addQuestion")}
                  </button>
                </div>
                <QuestionReorderList questions={practice.questions} issues={questionIssues} selectedKey={selectedQuestion?.clientKey}
                  onWeightChange={practice.aggregationRule === "WEIGHTED_AVERAGE" ? (questionKey, weight) => {
                    const question = practice.questions.find((item) => item.clientKey === questionKey);
                    if (question) commands.updateQuestion(practice.clientKey, questionKey, { ...question, weight });
                  } : undefined}
                  onSelect={key => openQuestion(key)}
                  onDelete={deleteQuestion}
                  onReorder={(activeKey, overKey) => commands.reorderQuestion(practice.clientKey, activeKey, overKey)} />
              </>
            ),
          },
          {
            id: "preview",
            label: t("previewTab"),
            content: <PracticePreview document={document} practice={practice} />,
          },
        ]}
      />
      {selectedQuestion && (
        <QuestionEditor key={selectedQuestion.clientKey} question={selectedQuestion} issues={questionIssues.filter((issue) => issue.questionKey === selectedQuestion.clientKey)}
          initialSection={questionEditorSection}
          focusField={questionFocusField}
          questionIndex={selectedQuestionIndex}
          onPrevious={selectedQuestionIndex > 0 ? () => openQuestion(practice.questions[selectedQuestionIndex - 1].clientKey, questionEditorSection) : undefined}
          onNext={selectedQuestionIndex < practice.questions.length - 1 ? () => openQuestion(practice.questions[selectedQuestionIndex + 1].clientKey, questionEditorSection) : undefined}
          practice={practice} maxLevel={document.levels.length}
          onClose={() => setSelectedQuestionKey(null)}
          onChange={(next) => commands.updateQuestion(practice.clientKey, selectedQuestion.clientKey, next)}
          onDelete={() => deleteQuestion(selectedQuestion)} />
      )}
    </>
  );
}
