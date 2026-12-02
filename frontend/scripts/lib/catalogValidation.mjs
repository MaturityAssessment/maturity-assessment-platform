import { parse, TYPE } from "@formatjs/icu-messageformat-parser";

/**
 * @param {unknown} catalog
 * @param {string} locale
 * @param {string[]} issues
 * @param {string} [prefix]
 * @returns {Map<string, string>}
 */
function flatten(catalog, locale, issues, prefix = "") {
  const messages = new Map();
  if (!catalog || typeof catalog !== "object" || Array.isArray(catalog)) {
    issues.push(`${locale}:${prefix || "<root>"}: expected a message object`);
    return messages;
  }
  if (!Object.keys(catalog).length) issues.push(`${locale}:${prefix || "<root>"}: empty message object`);
  for (const [key, value] of Object.entries(catalog)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (!key || key.includes(".")) issues.push(`${locale}:${path}: invalid message key`);
    if (typeof value === "string") {
      if (!value.trim()) issues.push(`${locale}:${path}: empty message`);
      messages.set(path, value);
    } else {
      const children = flatten(value, locale, issues, path);
      if (!children.size) issues.push(`${locale}:${path}: empty namespace`);
      children.forEach((message, child) => messages.set(child, message));
    }
  }
  return messages;
}

/**
 * @param {import('@formatjs/icu-messageformat-parser').MessageFormatElement[]} elements
 * @param {Set<string>} [args]
 * @returns {string[]}
 */
function argumentsFor(elements, args = new Set()) {
  for (const element of elements) {
    switch (element.type) {
      case TYPE.literal:
      case TYPE.pound:
        break;
      case TYPE.tag:
        args.add(`${element.value}:tag`);
        argumentsFor(element.children, args);
        break;
      case TYPE.select:
      case TYPE.plural:
        args.add(`${element.value}:${element.type === TYPE.select ? "select" : element.pluralType}`);
        Object.values(element.options).forEach(option => argumentsFor(option.value, args));
        break;
      default:
        args.add(`${element.value}:${element.type}`);
    }
  }
  return [...args].sort();
}

/**
 * Release validation is strict even though runtime rendering overlays English.
 * @param {unknown} english
 * @param {unknown} portuguese
 * @returns {string[]}
 */
export function validateCatalogs(english, portuguese) {
  const issues = [];
  const en = flatten(english, "en", issues);
  const pt = flatten(portuguese, "pt-PT", issues);
  const signatures = new Map();
  for (const [locale, messages] of [["en", en], ["pt-PT", pt]]) {
    for (const [key, message] of messages) {
      try {
        signatures.set(`${locale}:${key}`, JSON.stringify(argumentsFor(parse(message))));
      } catch (error) {
        issues.push(`${locale}:${key}: invalid ICU message (${error instanceof Error ? error.message : "parse error"})`);
      }
    }
  }
  for (const key of en.keys()) {
    if (!pt.has(key)) issues.push(`pt-PT:${key}: missing message`);
    else if (signatures.get(`en:${key}`) !== signatures.get(`pt-PT:${key}`)) {
      issues.push(`pt-PT:${key}: arguments/types do not match English`);
    }
  }
  for (const key of pt.keys()) {
    if (!en.has(key)) issues.push(`pt-PT:${key}: unexpected message`);
  }
  return issues;
}
