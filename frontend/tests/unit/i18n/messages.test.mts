import assert from "node:assert/strict";
import { test } from "node:test";
import { createTranslator, createFormatter } from "next-intl";
import { loadMessages, mergeMessages } from "../../../src/i18n/messages.ts";

test("nested and namespace fallback retain English without mutating either catalog", () => {
  const en = { common: { save: "Save", cancel: "Cancel" }, errors: { save: "Try again" } };
  const pt = { common: { save: "Guardar", cancel: "  " }, unused: "Ignored" };
  assert.deepEqual(mergeMessages(en, pt), {
    common: { save: "Guardar", cancel: "Cancel" }, errors: { save: "Try again" },
  });
  assert.equal(en.common.save, "Save");
  assert.equal(pt.common.cancel, "  ");
  assert.deepEqual(mergeMessages(en, { common: "wrong shape" }), en);
});

test("the actual allowlisted catalogs render localized metadata and safe errors", async () => {
  const en = createTranslator({ locale: "en", messages: await loadMessages("en") });
  const pt = createTranslator({ locale: "pt-PT", messages: await loadMessages("pt-PT") });
  assert.equal(en("common.metadata.title"), "Maturity Assessment");
  assert.equal(pt("common.metadata.title"), "Avaliação de maturidade");
  assert.equal(pt("common.errors.notFoundTitle"), "Página não encontrada");
});

test("English fallback and ICU arguments/plurals work for both renderers", () => {
  const fixture = {
    savedAt: "Saved at {time}",
    questions: "{count, plural, =0 {No questions} one {# question} other {# questions}}",
  };
  const translated = { questions: "{count, plural, =0 {Sem perguntas} one {# pergunta} other {# perguntas}}" };
  const en = createTranslator({ locale: "en", messages: fixture });
  const pt = createTranslator({ locale: "pt-PT", messages: mergeMessages(fixture, translated) });
  assert.equal(pt("savedAt", { time: "14:30" }), "Saved at 14:30");
  assert.equal(en("questions", { count: 0 }), "No questions");
  assert.equal(pt("questions", { count: 0 }), "Sem perguntas");
  assert.equal(en("questions", { count: 1 }), "1 question");
  assert.equal(pt("questions", { count: 1 }), "1 pergunta");
  assert.equal(en("questions", { count: 3 }), "3 questions");
  assert.equal(pt("questions", { count: 3 }), "3 perguntas");
  const format = createFormatter({ locale: "pt-PT" });
  assert.equal(format.number(3.5, { minimumFractionDigits: 1 }), "3,5");
  assert.match(format.number(0.125, { style: "percent", maximumFractionDigits: 1 }), /^12,5\s?%$/u);
});
