import { readFile } from "node:fs/promises";
import { validateCatalogs } from "./lib/catalogValidation.mjs";

const read = async (locale) => JSON.parse(await readFile(new URL(`../messages/${locale}.json`, import.meta.url), "utf8"));
const [en, pt] = await Promise.all([read("en"), read("pt-PT")]);
const issues = validateCatalogs(en, pt);
if (issues.length) {
  console.error(issues.join("\n"));
  process.exitCode = 1;
} else {
  console.log("English and Portuguese catalogs have matching keys, valid ICU messages and matching arguments.");
}
