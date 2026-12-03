import type messages from "../../../../../messages/en.json";

export type RuleChildType = "question" | "practice" | "module";
export type EditorRuleTranslator = (key: keyof typeof messages.editor, values?: Record<string, string | number>) => string;
