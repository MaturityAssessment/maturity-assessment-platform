import { useTranslations } from "next-intl";
import { gatingChildren } from "../../model/conditionalGating";
import PracticeEvidenceEditor from "./PracticeEvidenceEditor";
import { useMemo, useState } from "react";
import { ArrowLeftIcon, PlusIcon } from "@heroicons/react/24/outline";
import type {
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
import QuestionReorderList from "./QuestionReorderList";
import QuestionDependenciesPreview from "./QuestionDependenciesPreview";
import { editableBranching, parentCodes } from "../../model/questionBranchingEditor";
import ItemHeader from "./ItemHeader";
import { TEXT_LIMITS } from "@/config/textLimits";
import AggregationRuleField from "../../components/AggregationRuleField";
import GatingRuleField from "../../components/GatingRuleField";
import ScoreLimitFields from "../../components/ScoreLimitFields";
import ElementEditorTabs, { EditorSectionHeading } from "./ElementEditorTabs";

export default function PracticeEditor({
  document,
  module,
  practice,
  onSelect,
  commands,
}: {
  document: MaturityModelEditorDocument;
  module: ModelEditorModule;
  practice: ModelEditorPractice;
  onSelect: (selection: Selection) => void;
  commands: StructureEditorCommands;
}) {
  const t = useTranslations("editor");
  const [selectedQuestionKey, setSelectedQuestionKey] = useState<string | null>(null);
  const [questionEditorSection, setQuestionEditorSection] = useState<"details" | "dependencies">("details");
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
      `This question is used by ${dependents.length} question dependency rule(s) and ${evidenceLinks} evidence group(s). Legacy links will be removed; branching rules and evidence groups will need updating before saving. Delete this question?`
    )) return;
    commands.deleteQuestion(practice.clientKey, question.clientKey);
    setSelectedQuestionKey(null);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => onSelect({ type: "module", key: module.clientKey })}
        className="mb-5 inline-flex max-w-full items-center gap-2 rounded text-sm font-medium text-gray-500 outline-none hover:text-blue-700 focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <ArrowLeftIcon className="h-4 w-4 shrink-0" />
        <span className="truncate">{t("backTo", { name: module.name || t("moduleUntitled") })}</span>
      </button>
      <ItemHeader
        kind="practice"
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
                    {t("name")} <span className="text-blue-600" aria-hidden="true">*</span>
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
                  title="Score calculation"
                  description="Choose how question scores combine into the practice score."
                />
                <AggregationRuleField
                  cards
                  id={`practice-${practice.clientKey}-aggregation-rule`}
                  label="Question aggregation rule"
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
            content: <QuestionDependenciesPreview practice={practice} onSelect={key => { setQuestionEditorSection("dependencies"); setSelectedQuestionKey(key); }} />,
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
                    setQuestionEditorSection("details");
                    setSelectedQuestionKey("__new__");
                    commands.addQuestion(practice.clientKey);
                  }} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:ring-2 focus-visible:ring-blue-500">
                    <PlusIcon className="h-4 w-4" /> {t("addQuestion")}
                  </button>
                </div>
                <QuestionReorderList questions={practice.questions} issues={questionIssues}
                  onWeightChange={practice.aggregationRule === "WEIGHTED_AVERAGE" ? (questionKey, weight) => {
                    const question = practice.questions.find((item) => item.clientKey === questionKey);
                    if (question) commands.updateQuestion(practice.clientKey, questionKey, { ...question, weight });
                  } : undefined}
                  onSelect={key => { setQuestionEditorSection("details"); setSelectedQuestionKey(key); }}
                  onDelete={deleteQuestion}
                  onReorder={(activeKey, overKey) => commands.reorderQuestion(practice.clientKey, activeKey, overKey)} />
              </>
            ),
          },
        ]}
      />
      {selectedQuestion && (
        <QuestionEditor question={selectedQuestion} issues={questionIssues.filter((issue) => issue.questionKey === selectedQuestion.clientKey)}
          initialSection={questionEditorSection}
          questionIndex={practice.questions.findIndex((question) => question.clientKey === selectedQuestion.clientKey)}
          practice={practice} maxLevel={document.levels.length}
          onClose={() => setSelectedQuestionKey(null)}
          onChange={(next) => commands.updateQuestion(practice.clientKey, selectedQuestion.clientKey, next)}
          onDelete={() => deleteQuestion(selectedQuestion)} />
      )}
    </>
  );
}
