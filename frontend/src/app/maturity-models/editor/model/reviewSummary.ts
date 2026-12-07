import type { MaturityModelEditorDocument, ModelEditorDimension, ModelEditorModule } from "@/api/types";
import type { ChangeEntry } from "./editorChanges";
import type { EditorIssue } from "./editorTypes";

export type ReviewMarks = { errors: number; warnings: number; changes: number };
export type ReviewModuleRow = { module: ModelEditorModule; marks: ReviewMarks };
export type ReviewDimensionRow = { dimension: ModelEditorDimension; marks: ReviewMarks; modules: ReviewModuleRow[] };

const empty = (): ReviewMarks => ({ errors: 0, warnings: 0, changes: 0 });

/**
 * The Review step's structure overview: each dimension and module of the draft with the
 * issues and changes found inside it. Marks on a dimension count only what belongs to the
 * dimension itself; anything in a module, its practices or questions counts on the module.
 */
export function reviewStructure(
  document: MaturityModelEditorDocument,
  issues: readonly EditorIssue[],
  structureChanges: readonly ChangeEntry[]
): ReviewDimensionRow[] {
  const owner = new Map<string, { dimension: string; module?: string }>();
  for (const dimension of document.dimensions) {
    owner.set(dimension.clientKey, { dimension: dimension.clientKey });
    for (const modelModule of dimension.modules) {
      owner.set(modelModule.clientKey, { dimension: dimension.clientKey, module: modelModule.clientKey });
      for (const practice of modelModule.practices) {
        owner.set(practice.clientKey, { dimension: dimension.clientKey, module: modelModule.clientKey });
        for (const question of practice.questions) owner.set(question.clientKey, { dimension: dimension.clientKey, module: modelModule.clientKey });
      }
    }
  }
  const marks = new Map<string, ReviewMarks>();
  const mark = (key: string | undefined) => {
    const found = key ? owner.get(key) : undefined;
    if (!found) return null;
    const target = found.module ?? found.dimension;
    if (!marks.has(target)) marks.set(target, empty());
    return marks.get(target)!;
  };
  for (const issue of issues) {
    if (issue.step !== "structure") continue;
    const target = mark(issue.questionKey ?? issue.selection?.key);
    if (target) target[issue.severity === "error" ? "errors" : "warnings"]++;
  }
  for (const entry of structureChanges) {
    const keys = [entry.item?.key, ...(entry.location ?? []).map(item => item.key).reverse()];
    const target = keys.map(key => mark(key)).find(Boolean);
    if (target) target.changes++;
  }
  return document.dimensions.map(dimension => ({
    dimension,
    marks: marks.get(dimension.clientKey) ?? empty(),
    modules: dimension.modules.map(modelModule => ({ module: modelModule, marks: marks.get(modelModule.clientKey) ?? empty() })),
  }));
}

/** Where an issue points, as names from the dimension down, for the Review step's list. */
export function issuePath(document: MaturityModelEditorDocument, issue: EditorIssue, untitled: string): string[] {
  const key = issue.selection?.key;
  if (!key) return [];
  for (const dimension of document.dimensions) {
    const dimensionName = dimension.name || dimension.code || untitled;
    if (dimension.clientKey === key) return [dimensionName];
    for (const modelModule of dimension.modules) {
      const moduleName = modelModule.name || modelModule.code || untitled;
      if (modelModule.clientKey === key) return [dimensionName, moduleName];
      for (const practice of modelModule.practices) {
        if (practice.clientKey === key) return [dimensionName, moduleName, practice.name || practice.code || untitled];
      }
    }
  }
  return [];
}
