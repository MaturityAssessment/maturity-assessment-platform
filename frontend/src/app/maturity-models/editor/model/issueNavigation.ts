import type { EditorIssue } from "./editorTypes";

export type IssueDestination = {
  tab?: string;
  field?: string;
  questionKey?: string;
  questionSection?: "details" | "dependencies";
};

/** Choose the view before rendering it; a weight belongs to the parent's list, not the sheet. */
export function issueDestination(issue: EditorIssue): IssueDestination {
  const destination: IssueDestination = { tab: issue.tab, field: issue.field };
  if (issue.step !== "structure") return destination;
  if (issue.questionKey && !issue.field?.endsWith("-weight")) {
    return {
      ...destination,
      tab: issue.tab ?? "questions",
      questionKey: issue.questionKey,
      questionSection: issue.field?.endsWith("-dependency") ? "dependencies" : "details",
    };
  }
  if (!destination.tab && issue.field) {
    destination.tab = issue.field.endsWith("-mapping-rules") ? "scoring" : "details";
  }
  return destination;
}
