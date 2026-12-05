import { readFileSync } from "node:fs";
import { createTranslator } from "next-intl";

export const editorTranslator = createTranslator({
  locale: "en",
  namespace: "editor",
  messages: JSON.parse(readFileSync(new URL("../../messages/en.json", import.meta.url), "utf8")),
});
