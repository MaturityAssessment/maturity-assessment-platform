import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { validateCatalogs } from "../../../scripts/lib/catalogValidation.mjs";

test("shipped catalogs meet release requirements", async () => {
  const read = async (name: string) => JSON.parse(await readFile(new URL(`../../../messages/${name}.json`, import.meta.url), "utf8"));
  assert.deepEqual(validateCatalogs(await read("en"), await read("pt-PT")), []);
});

test("release validation rejects missing/extra/empty messages and malformed catalog nodes", () => {
  assert.match(validateCatalogs({}, {}).join(), /empty message object/);
  assert.match(validateCatalogs({ save: "Save" }, {}).join(), /missing message/);
  assert.match(validateCatalogs({}, { extra: "Extra" }).join(), /unexpected message/);
  assert.match(validateCatalogs({ save: "Save" }, { save: " " }).join(), /empty message/);
  assert.match(validateCatalogs({ nested: { save: "Save" } }, { nested: [] }).join(), /expected a message object/);
  assert.match(validateCatalogs({ "bad.key": "Save" }, { "bad.key": "Guardar" }).join(), /invalid message key/);
});

test("ICU parsing checks nested arguments and tags, without comparing translated wording", () => {
  const en = { msg: "{count, plural, one {<link>One {item}</link>} other {# {item}}}" };
  const pt = { msg: "{count, plural, one {<link>Um {item}</link>} other {# {item}}}" };
  assert.deepEqual(validateCatalogs(en, pt), []);
  assert.match(validateCatalogs(en, { msg: "{count, plural, one {Um} other {#}}" }).join(), /arguments\/types do not match/);
  assert.match(validateCatalogs({ msg: "{count, number}" }, { msg: "{count, date}" }).join(), /arguments\/types do not match/);
  assert.match(validateCatalogs({ msg: "Hello {name}" }, { msg: "Olá {nome}" }).join(), /arguments\/types do not match/);
  assert.match(validateCatalogs({ msg: "Hello" }, { msg: "{broken" }).join(), /invalid ICU message/);
  assert.match(validateCatalogs({ msg: "Hello" }, { msg: "{count, plural, one {Um}}" }).join(), /invalid ICU message/);
});
