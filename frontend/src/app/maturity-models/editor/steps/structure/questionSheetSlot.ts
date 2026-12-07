import { createContext } from "react";

/**
 * Where the Structure step shows the question side sheet: a column beside the element editor,
 * still inside the editor's form, so saving or importing disables it like the rest.
 */
export const QuestionSheetSlot = createContext<HTMLElement | null>(null);
