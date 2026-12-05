import type { EditorRuleTranslator } from "./ruleMessages";
import { targetProfileIssues } from "../../../../lib/targetProfiles.ts";
import { branchingIssues } from "../../../../lib/questionBranching.ts";
import { branchingWouldCycle } from "./questionBranchingEditor.ts";
import { scoreLimitIssues } from "./scoreLimits.ts";
import { conditionalGatingIssues, gatingChildren } from "./conditionalGating.ts";
import { dependencyConditionError } from "../../../../lib/questionDependencies.ts";
import type {
  MaturityModelEditorDocument,
  ModelEditorPractice,
  QuestionChoice,
} from "@/api/types";
import { countItems } from "./editorDocument.ts";
import type { EditorIssue, Selection } from "./editorTypes";
import { TEXT_LIMITS } from "../../../../config/textLimits.ts";
import { moduleRelationshipIssues } from "./moduleRelationships.ts";
import { hasGatingThresholdIssues } from "./gatingRules.ts";
import { locateWorkbookIssues } from "./editorImport.ts";

export type BasicEditorTranslator = EditorRuleTranslator;

function validCode(code: string) {
  return /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(code.trim());
}

function choiceIssues(choices: QuestionChoice[] | undefined) {
  if (!choices?.length || choices.length > 100) return true;
  return choices.some(
    (choice) =>
      !choice.label.trim() ||
      !Number.isFinite(choice.score) ||
      choice.score < 0 ||
      choice.score > 1
  );
}

function rangeIssues(minimum: number, maximum: number) {
  return (
    !Number.isInteger(minimum) ||
    !Number.isInteger(maximum) ||
    minimum >= maximum
  );
}

export function dependencyWouldCycle(
  practice: ModelEditorPractice,
  questionCode: string,
  candidateParentCode: string
) {
  return branchingWouldCycle(practice.questions, questionCode, candidateParentCode);
}

export function validateDocument(
  document: MaturityModelEditorDocument,
  translate: BasicEditorTranslator
): EditorIssue[] {
  const issues: EditorIssue[] = [];
  const add = (issue: Omit<EditorIssue, "id">) =>
    issues.push({ ...issue, id: `${issue.step}-${issues.length}` });

  if (!document.name.trim()) {
    add({
      step: "overview",
      severity: "error",
      message: translate("modelNameRequired"),
      field: "model-name",
    });
  }
  if (document.name.length > TEXT_LIMITS.name) {
    add({ step: "overview", severity: "error", message: translate("modelNameTooLong", { limit: TEXT_LIMITS.name }), field: "model-name" });
  }
  if (document.description.length > TEXT_LIMITS.description) {
    add({ step: "overview", severity: "error", message: translate("modelDescriptionTooLong", { limit: TEXT_LIMITS.description }), field: "model-description" });
  }
  if (!document.description.trim()) {
    add({
      step: "overview",
      severity: "error",
      message: translate("modelDescriptionRequired"),
      field: "model-description",
    });
  }
  if (document.changelogMarkdown.length > TEXT_LIMITS.changelog) {
    add({
      step: "overview",
      severity: "error",
      message: translate("versionChangelogTooLong", { limit: TEXT_LIMITS.changelog }),
      field: "model-changelog",
    });
  }
  if (!document.domainId) {
    add({
      step: "overview",
      severity: "error",
      message: translate("domainRequired"),
      field: "model-domain",
    });
  }
  if (document.levels.length < 2 || document.levels.length > 12) {
    add({
      step: "scale",
      severity: "error",
      message: translate("levelCountInvalid"),
    });
  }
  document.levels.forEach((level, index) => {
    if (!level.name.trim()) {
      add({
        step: "scale",
        severity: "error",
        message: translate("levelNameRequired", { number: index + 1 }),
        field: `level-${index}-name`,
      });
    }
    if (level.name.length > TEXT_LIMITS.name) add({ step: "scale", severity: "error", message: translate("levelNameTooLong", { number: index + 1, limit: TEXT_LIMITS.name }), field: `level-${index}-name` });
    if ((level.description?.length ?? 0) > TEXT_LIMITS.description) add({ step: "scale", severity: "error", message: translate("levelDescriptionTooLong", { number: index + 1, limit: TEXT_LIMITS.description }), field: `level-${index}-description` });
  });

  if (!document.dimensions.length) {
    add({
      step: "structure",
      severity: "error",
      message: translate("dimensionRequired"),
    });
  }

  const dimensionCodes = new Map<string, string>();
  const checkCode = (
    usedCodes: Map<string, string>,
    code: string,
    label: string,
    scope: string,
    selection: Selection,
    field: string
  ) => {
    if (!validCode(code)) {
      add({
        step: "structure",
        severity: "error",
        message: translate("invalidPublicCode", { name: label }),
        selection,
        field,
      });
      return;
    }
    const normalized = code.toLowerCase();
    if (usedCodes.has(normalized)) {
      add({
        step: "structure",
        severity: "error",
        message: translate("duplicatePublicCode", { code, scope }),
        selection,
        field,
      });
    } else {
      usedCodes.set(normalized, label);
    }
  };

  document.dimensions.forEach((dimension, dimensionIndex) => {
    const dimensionSelection: Selection = {
      type: "dimension",
      key: dimension.clientKey,
    };
    checkCode(
      dimensionCodes,
      dimension.code,
      translate("dimensionNumberLabel", { number: dimensionIndex + 1 }),
      "model",
      dimensionSelection,
      `dimension-${dimension.clientKey}-code`
    );
    if (document.aggregationRule === "WEIGHTED_AVERAGE" && (!Number.isFinite(dimension.weight) || dimension.weight <= 0)) {
      add({ step: "scale", severity: "error", message: translate("dimensionWeightInvalid"), field: `dimension-${dimension.clientKey}-weight` });
    }
    if (!dimension.name.trim()) {
      add({
        step: "structure",
        severity: "error",
        message: translate("dimensionNameRequired", { number: dimensionIndex + 1 }),
        selection: dimensionSelection,
        field: `dimension-${dimension.clientKey}-name`,
      });
    }
    const mappingRules = dimension.mappingRules ?? [];
    const invalidMappingRules =
      mappingRules.length !== document.levels.length ||
      mappingRules.some((rule, index) =>
        rule.levelNumber !== index + 1 ||
        !Number.isFinite(rule.minimumScore) ||
        rule.minimumScore < 0 ||
        rule.minimumScore > 1 ||
        (index === 0 && rule.minimumScore !== 0) ||
        (index > 0 &&
          rule.minimumScore <= mappingRules[index - 1].minimumScore)
      );
    if (invalidMappingRules) {
      add({
        step: "structure",
        severity: "error",
        message: translate("mappingInvalid", { number: dimensionIndex + 1 }),
        selection: dimensionSelection,
        field: `dimension-${dimension.clientKey}-mapping-rules`,
      });
    }
    for (const message of [...conditionalGatingIssues(dimension.conditionalGatingRules, gatingChildren(document, dimension.clientKey), translate), ...scoreLimitIssues(dimension, translate)]) {
      add({ step: "structure", severity: "error", message, selection: dimensionSelection });
    }
    if (
      hasGatingThresholdIssues(dimension)
    ) {
      add({
        step: "structure",
        severity: "error",
        message: translate("dimensionGatingInvalid", { number: dimensionIndex + 1 }),
        selection: dimensionSelection,
      });
    }
    if (!dimension.modules.length) {
      add({
        step: "structure",
        severity: "error",
        message: translate("dimensionChildRequired", { name: dimension.name || translate("dimensionNumberLabel", { number: dimensionIndex + 1 }) }),
        selection: dimensionSelection,
      });
    }
    for (const issue of moduleRelationshipIssues(dimension.modules, { translate })) {
      const affectedModule = dimension.modules.find((candidate) => candidate.code.toLowerCase() === issue.code.toLowerCase());
      add({ step: "structure", severity: "error", message: issue.message,
        selection: affectedModule ? { type: "module", key: affectedModule.clientKey } : dimensionSelection });
    }
    const moduleCodes = new Map<string, string>();
    dimension.modules.forEach((module, moduleIndex) => {
      const moduleSelection: Selection = {
        type: "module",
        key: module.clientKey,
      };
      const prerequisites = module.prerequisiteModuleCodes ?? [];
      const prior = dimension.modules.slice(0, moduleIndex);
      if (new Set(prerequisites.map((code) => code.toLowerCase())).size !== prerequisites.length ||
          prerequisites.some((code) => !prior.some((candidate) => candidate.code.toLowerCase() === code.toLowerCase()))) {
        add({ step: "structure", severity: "error", message: translate("prerequisitesInvalid", { name: module.name || module.code }), selection: moduleSelection });
      }
      if (module.visible !== false && prerequisites.some((code) => prior.some((candidate) => candidate.code.toLowerCase() === code.toLowerCase() && candidate.visible === false))) {
        add({ step: "structure", severity: "error", message: translate("prerequisitesHidden", { name: module.name || module.code }), selection: moduleSelection });
      }
      checkCode(
        moduleCodes,
        module.code,
        translate("moduleNumberLabel", { number: moduleIndex + 1 }),
        "dimension",
        moduleSelection,
        `module-${module.clientKey}-code`
      );
      if (dimension.aggregationRule === "WEIGHTED_AVERAGE" && (!Number.isFinite(module.weight) || module.weight <= 0)) {
        add({ step: "structure", severity: "error", message: translate("moduleWeightInvalid"), selection: dimensionSelection, tab: "modules", field: `module-${module.clientKey}-weight` });
      }
      if (!module.name.trim()) {
        add({
          step: "structure",
          severity: "error",
          message: translate("moduleNameRequired", { number: moduleIndex + 1 }),
          selection: moduleSelection,
          field: `module-${module.clientKey}-name`,
        });
      }
      if (!module.practices.length) {
        add({
          step: "structure",
          severity: "error",
          message: translate("moduleChildRequired", { name: module.name || translate("moduleNumberLabel", { number: moduleIndex + 1 }) }),
          selection: moduleSelection,
        });
      }
      for (const message of [...conditionalGatingIssues(module.conditionalGatingRules, gatingChildren(document, module.clientKey), translate), ...scoreLimitIssues(module, translate)]) {
        add({ step: "structure", severity: "error", message, selection: moduleSelection });
      }
      if (
        hasGatingThresholdIssues(module)
      ) {
        add({
          step: "structure",
          severity: "error",
          message: translate("moduleGatingInvalid", { number: moduleIndex + 1 }),
          selection: moduleSelection,
        });
      }
      const practiceCodes = new Map<string, string>();
      module.practices.forEach((practice, practiceIndex) => {
        const practiceSelection: Selection = {
          type: "practice",
          key: practice.clientKey,
        };
        for (const message of [...conditionalGatingIssues(practice.conditionalGatingRules, gatingChildren(document, practice.clientKey), translate), ...scoreLimitIssues(practice, translate)]) {
          add({ step: "structure", severity: "error", message, selection: practiceSelection });
        }
        if (
          hasGatingThresholdIssues(practice)
        ) {
          add({
            step: "structure",
            severity: "error",
            message: translate("practiceGatingInvalid", { number: practiceIndex + 1 }),
            selection: practiceSelection,
          });
        }
        checkCode(
          practiceCodes,
          practice.code,
          translate("practiceNumberLabel", { number: practiceIndex + 1 }),
          "module",
          practiceSelection,
          `practice-${practice.clientKey}-code`
        );
        if (module.aggregationRule === "WEIGHTED_AVERAGE" && (!Number.isFinite(practice.weight) || practice.weight <= 0)) {
          add({ step: "structure", severity: "error", message: translate("practiceWeightInvalid"), selection: moduleSelection, tab: "practices", field: `practice-${practice.clientKey}-weight` });
        }
        if (!practice.name.trim()) {
          add({
            step: "structure",
            severity: "error",
            message: translate("practiceNameRequired", { number: practiceIndex + 1 }),
            selection: practiceSelection,
            field: `practice-${practice.clientKey}-name`,
          });
        }
        if (!practice.questions.length) {
          add({
            step: "structure",
            severity: "error",
            message: translate("practiceChildRequired", { name: practice.name || translate("practiceNumberLabel", { number: practiceIndex + 1 }) }),
            selection: practiceSelection,
          });
        }
        branchingIssues(practice.questions, practice.evidenceRequirements, translate, (message, question) => {
          add({ step: "structure", severity: "error", message, selection: practiceSelection,
            ...(question && { questionKey: question.clientKey, field: `question-${question.clientKey}-dependency` }) });
        });
        const requirements = practice.evidenceRequirements ?? [];
        if (requirements.length > 50 || requirements.some(item => !validCode(item.code) || !item.name.trim()
            || item.name.length > TEXT_LIMITS.name || item.instructions.length > TEXT_LIMITS.evidenceDescription
            || (item.frequency != null && !["adhoc", "monthly", "quarterly", "yearly"].includes(item.frequency))
            || (item.maxAgeDays != null && (!Number.isInteger(item.maxAgeDays) || item.maxAgeDays < 0 || item.maxAgeDays > 2147483647))
            || typeof item.required !== "boolean" || !["FILE", "URL", "FILE_OR_URL", "ANY"].includes(item.format))
            || new Set(requirements.map(item => item.code.toLowerCase())).size !== requirements.length) {
          add({ step: "structure", severity: "error", message: translate("evidenceInvalid"), selection: practiceSelection });
        }
        const localCodes = new Set(
          practice.questions.map((question) => question.code.toLowerCase())
        );
        const questionCodes = new Map<string, string>();
        practice.questions.forEach((question, questionIndex) => {
          const firstQuestionIssue = issues.length;
          if (practice.aggregationRule === "WEIGHTED_AVERAGE" && (!Number.isFinite(question.weight) || question.weight < 0 || (question.required && question.weight === 0))) {
            add({ step: "structure", severity: "error", message: question.required ? translate("requiredQuestionWeightInvalid") : translate("questionWeightInvalid"), selection: practiceSelection, tab: "questions", field: `question-${question.clientKey}-weight` });
          }
          checkCode(
            questionCodes,
            question.code,
            translate("questionNumberLabel", { number: questionIndex + 1 }),
            "practice",
            practiceSelection,
            `question-${question.clientKey}-code`
          );
          if (!question.text.trim()) {
            add({
              step: "structure",
              severity: "error",
              message: practice.name
                ? translate("questionTextRequired", { number: questionIndex + 1, practice: practice.name })
                : translate("questionTextRequiredUnnamed", { number: questionIndex + 1 }),
              selection: practiceSelection,
              field: `question-${question.clientKey}-text`,
            });
          }
          if (!["boolean", "likert", "multiple_choice", "multiple_selection", "open_answer", "numeric", "percentage"].includes(question.type)) {
            add({ step: "structure", severity: "error", message: translate("answerTypeRequired"), selection: practiceSelection, field: `question-${question.clientKey}-type` });
          }
          if (question.allowNotApplicable && (typeof question.notApplicableScore !== "number"
            || !Number.isFinite(question.notApplicableScore) || question.notApplicableScore < 0 || question.notApplicableScore > 1)) {
            add({ step: "structure", severity: "error", message: translate("naScoreInvalid"), selection: practiceSelection, field: `question-${question.clientKey}-not-applicable-score` });
          }
          if (question.type === "multiple_choice" && question.choices) {
            const ids = question.choices.map((choice) => choice.id).filter(Boolean);
            if (new Set(ids).size !== ids.length) add({ step: "structure", severity: "error", message: translate("choiceIdsUnique"), selection: practiceSelection });
          }
          if (
            (question.type === "multiple_choice" && choiceIssues(question.choices)) ||
            (question.type === "multiple_selection" && (
              !question.choices?.length || question.choices.length > 100 ||
              question.choices.some((choice) => !choice.label.trim() || !Number.isFinite(choice.rawValue) || (choice.rawValue ?? -1) < 0) ||
              !Number.isFinite(question.choices.reduce((sum, choice) => sum + (choice.rawValue ?? 0), 0)) ||
              question.choices.reduce((sum, choice) => sum + (choice.rawValue ?? 0), 0) <= 0
            ))
          ) {
            add({
              step: "structure",
              severity: "error",
              message: translate("answerOptionsInvalid", { name: question.code || translate("questionNumberLabel", { number: questionIndex + 1 }) }),
              selection: practiceSelection,
              field: `question-${question.clientKey}-choices`,
            });
          }
          if (
            question.type === "likert" &&
            (!Number.isInteger(question.scalePointCount) ||
              question.scalePointCount < 2 ||
              question.scalePointCount > 100)
          ) {
            add({
              step: "structure",
              severity: "error",
              message: translate("scalePointsInvalid", { code: question.code }),
              selection: practiceSelection,
              field: `question-${question.clientKey}-scale-point-count`,
            });
          }
          if (
            (question.type === "numeric" ||
              question.type === "percentage") &&
            rangeIssues(question.rangeMin, question.rangeMax)
          ) {
            add({
              step: "structure",
              severity: "error",
              message: translate("rangeInvalid", { code: question.code }),
              selection: practiceSelection,
              field: `question-${question.clientKey}-range-min`,
            });
          }
          if (!question.dependsOnQuestionCode && question.dependencyCondition) {
            add({ step: "structure", severity: "error", message: translate("dependencyParentRequired"), selection: practiceSelection, field: `question-${question.clientKey}-dependency` });
          }
          if (question.dependsOnQuestionCode) {
            const parent = practice.questions.find(
              (candidate) =>
                candidate.code.toLowerCase() ===
                question.dependsOnQuestionCode?.toLowerCase()
            );
            if (!localCodes.has(question.dependsOnQuestionCode.toLowerCase())) {
              add({
                step: "structure",
                severity: "error",
                message: translate("dependencyBroken", { code: question.code }),
                selection: practiceSelection,
                field: `question-${question.clientKey}-dependency`,
              });
            } else if (parent && dependencyConditionError(parent, question.dependencyCondition, translate)) {
              add({
                step: "structure",
                severity: "error",
                message: translate("questionDependencyIssue", { code: question.code, message: dependencyConditionError(parent, question.dependencyCondition, translate)! }),
                selection: practiceSelection,
                field: `question-${question.clientKey}-dependency`,
              });
            } else if (
              dependencyWouldCycle(
                practice,
                question.code,
                question.dependsOnQuestionCode
              )
            ) {
              add({
                step: "structure",
                severity: "error",
                message: translate("dependencyCycle", { code: question.code }),
                selection: practiceSelection,
                field: `question-${question.clientKey}-dependency`,
              });
            }
          }
          for (const issue of issues.slice(firstQuestionIssue)) {
            issue.questionKey = question.clientKey;
          }
        });
      });
    });
  });

  if (!document.dimensions.some((dimension) => dimension.modules.some((module) => module.visible !== false))) {
    add({ step: "structure", severity: "warning", message: translate("allModulesHidden") });
  }

  const hasOpenAnswers = document.dimensions.some((dimension) =>
    dimension.modules.some((module) =>
      module.visible !== false && module.practices.some((practice) =>
        practice.questions.some(
          (question) => question.type === "open_answer"
        )
      )
    )
  );
  if (hasOpenAnswers && document.autoEvaluated) {
    add({
      step: "overview",
      severity: "error",
      message:
        translate("autoEvaluationInvalid"),
      field: "model-auto-evaluated",
    });
  }

  if (countItems(document).questions > 250) {
    add({
      step: "review",
      severity: "warning",
      message:
        translate("largeModelWarning"),
    });
  }
  // Text fields normally enforce these limits while typing. Imported content and
  // restored drafts need the same checks without truncating the supplied text.
  const checkText = (value: string | undefined, maximum: number, label: string, field: string, selection: Selection, questionKey?: string) => {
    if ((value?.length ?? 0) > maximum) add({ step: "structure", severity: "error", message: translate("textTooLong", { field: label, limit: maximum }), field, selection, questionKey });
  };
  for (const dimension of document.dimensions) {
    const selection: Selection = { type: "dimension", key: dimension.clientKey };
    checkText(dimension.name, TEXT_LIMITS.name, translate("dimensionNameField"), `dimension-${dimension.clientKey}-name`, selection);
    checkText(dimension.description, TEXT_LIMITS.description, translate("dimensionDescriptionField"), `dimension-${dimension.clientKey}-description`, selection);
    for (const modelModule of dimension.modules) {
      const moduleSelection: Selection = { type: "module", key: modelModule.clientKey };
      checkText(modelModule.name, TEXT_LIMITS.name, translate("moduleNameField"), `module-${modelModule.clientKey}-name`, moduleSelection);
      checkText(modelModule.description, TEXT_LIMITS.description, translate("moduleDescriptionField"), `module-${modelModule.clientKey}-description`, moduleSelection);
      for (const practice of modelModule.practices) {
        const practiceSelection: Selection = { type: "practice", key: practice.clientKey };
        checkText(practice.name, TEXT_LIMITS.name, translate("practiceNameField"), `practice-${practice.clientKey}-name`, practiceSelection);
        checkText(practice.description, TEXT_LIMITS.description, translate("practiceDescriptionField"), `practice-${practice.clientKey}-description`, practiceSelection);
        for (const question of practice.questions) {
          checkText(question.text, TEXT_LIMITS.questionText, translate("questionTextField"), `question-${question.clientKey}-text`, practiceSelection, question.clientKey);
          checkText(question.help, TEXT_LIMITS.shortGuidance, translate("questionGuidanceField"), `question-${question.clientKey}-help`, practiceSelection, question.clientKey);
          if (question.type === "likert") for (const endpoint of ["scaleMinLabel", "scaleMaxLabel"] as const)
            checkText(question[endpoint], TEXT_LIMITS.scaleLabel, translate("scaleEndpointField"), `question-${question.clientKey}-${endpoint === "scaleMinLabel" ? "scale-min-label" : "scale-max-label"}`, practiceSelection, question.clientKey);
          if (["multiple_choice", "multiple_selection"].includes(question.type) && question.choices?.some(choice => choice.label.length > TEXT_LIMITS.name))
            add({ step: "structure", severity: "error", message: translate("optionLabelsTooLong", { limit: TEXT_LIMITS.name }), field: `question-${question.clientKey}-choices`, selection: practiceSelection, questionKey: question.clientKey });
        }
      }
    }
  }
  targetProfileIssues(document, translate).forEach(issue => add({ ...issue, step: "profiles" }));
  return locateWorkbookIssues(document, issues, translate);
}
