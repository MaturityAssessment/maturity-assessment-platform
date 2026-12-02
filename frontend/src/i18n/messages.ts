import englishMessages from "../../messages/en.json" with { type: "json" };
import type { Locale } from "./config.ts";

export type MessageTree = { [key: string]: string | MessageTree };

// English defines the structure. A missing/empty translated leaf retains its
// English text, including when a whole namespace is missing at runtime.
export function mergeMessages<T extends MessageTree>(fallback: T, translated: MessageTree): T {
  return Object.fromEntries(Object.entries(fallback).map(([key, value]) => {
    const selected = translated[key];
    return [key, typeof value === "string"
      ? typeof selected === "string" && selected.trim() ? selected : value
      : mergeMessages(value, typeof selected === "object" && selected !== null ? selected : {})];
  })) as T;
}

export async function loadMessages(locale: Locale): Promise<typeof englishMessages> {
  // Literal imports allowlist the files and keep arbitrary cookie values out of paths.
  if (locale === "pt-PT") {
    const translated = (await import("../../messages/pt-PT.json", { with: { type: "json" } })).default;
    return mergeMessages(englishMessages, translated);
  }
  return englishMessages;
}
