import type { DndContextProps, UniqueIdentifier } from "@dnd-kit/core";

type SortTranslator = (
  key: "sortInstructions" | "sortStart" | "sortOver" | "sortEnd" | "sortCancel" | "sortOutside",
  values?: Record<string, string>
) => string;

// Both sortable lists announce authored labels instead of internal client keys.
export function editorSortAccessibility(
  t: SortTranslator,
  nameFor: (id: UniqueIdentifier) => string
): NonNullable<DndContextProps["accessibility"]> {
  return {
    screenReaderInstructions: { draggable: t("sortInstructions") },
    announcements: {
      onDragStart: ({ active }) => t("sortStart", { name: nameFor(active.id) }),
      onDragOver: ({ active, over }) => over
        ? t("sortOver", { name: nameFor(active.id), target: nameFor(over.id) })
        : t("sortOutside", { name: nameFor(active.id) }),
      onDragEnd: ({ active, over }) => t(over ? "sortEnd" : "sortCancel", { name: nameFor(active.id) }),
      onDragCancel: ({ active }) => t("sortCancel", { name: nameFor(active.id) }),
    },
  };
}
