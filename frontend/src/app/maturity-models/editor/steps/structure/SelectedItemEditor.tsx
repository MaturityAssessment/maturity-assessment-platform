import { useTranslations } from "next-intl";
import type { MaturityModelEditorDocument } from "@/api/types";
import { findSelectedItem } from "../../model/editorMutations";
import type {
  EditorIssue,
  Selection,
  StructureEditorCommands,
} from "../../model/editorTypes";
import DimensionEditor from "./DimensionEditor";
import ModuleEditor from "./ModuleEditor";
import PracticeEditor from "./PracticeEditor";
import { issueDestination } from "../../model/issueNavigation";

export default function SelectedItemEditor({
  document,
  selection,
  initialIssue,
  onSelect,
  commands,
}: {
  document: MaturityModelEditorDocument;
  selection: Selection;
  initialIssue?: EditorIssue | null;
  onSelect: (selection: Selection) => void;
  commands: StructureEditorCommands;
}) {
  const t = useTranslations("editor");
  const selected = findSelectedItem(document, selection);
  const destination = initialIssue?.selection?.key === selection.key ? issueDestination(initialIssue) : undefined;

  if (selected?.type === "dimension") {
    return (
      <DimensionEditor
        key={selected.dimension.clientKey}
        initialTab={destination?.tab}
        document={document}
        dimension={selected.dimension}
        onSelect={onSelect}
        commands={commands}
      />
    );
  }
  if (selected?.type === "module") {
    return (
      <ModuleEditor
        key={selected.module.clientKey}
        initialTab={destination?.tab}
        dimension={selected.dimension}
        module={selected.module}
        onSelect={onSelect}
        commands={commands}
      />
    );
  }
  if (selected?.type === "practice") {
    return (
      <PracticeEditor
        key={selected.practice.clientKey}
        initialDestination={destination}
        onSelect={onSelect}
        document={document}
        dimension={selected.dimension}
        module={selected.module}
        practice={selected.practice}
        commands={commands}
      />
    );
  }
  return <p className="text-gray-500">{t("selectItem")}</p>;
}
