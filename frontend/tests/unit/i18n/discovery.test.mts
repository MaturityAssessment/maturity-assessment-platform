import assert from "node:assert/strict";
import { test } from "node:test";
import { createTranslator, type Messages } from "next-intl";
import { readFileSync } from "node:fs";
import { filterAndSortGroups, getVersionSummary, groupMaturityModels } from "../../../src/app/maturity-models/catalog.ts";
import { requestErrorKey } from "../../../src/i18n/requestError.ts";
import type { MaturityModelSummary } from "../../../src/api/types.ts";

const catalogs = Object.fromEntries(["en", "pt-PT"].map(locale => [locale, JSON.parse(readFileSync(new URL(`../../../messages/${locale}.json`, import.meta.url), "utf8"))]));
const model: MaturityModelSummary = { id: 1, name: "Authored model", description: "Authored description", version: 1, isActive: true, domainId: 7, domainName: "Authored domain", levelCount: 2, dimensionCount: 1, moduleCount: 1, totalQuestions: 2, createdAt: "2026-07-14T00:30:00" };

test("version summaries translate while grouping, active identity and authored content remain stable", () => {
  const versions = [model, { ...model, id: 2, baseModelId: 1, version: 2, isActive: false }];
  const before = structuredClone(versions);
  const [group] = groupMaturityModels(versions);
  const results = (["en", "pt-PT"] as const).map(locale => {
    const t = createTranslator<Messages>({ locale, messages: catalogs[locale] });
    const visible = filterAndSortGroups([group], "Authored", 7, "active", "name-asc", locale);
    assert.deepEqual(visible.map(item => item.baseModelId), [1]);
    assert.equal(visible[0].representative, model);
    assert.equal(t("models.versionCount", { count: 1 }), locale === "en" ? "1 version" : "1 versão");
    assert.equal(t("models.versionCount", { count: 2 }), locale === "en" ? "2 versions" : "2 versões");
    return getVersionSummary(group, t);
  });
  assert.deepEqual(results, ["Active v1 · Latest v2", "Ativa v1 · Mais recente v2"]);
  assert.deepEqual(versions, before);
});

test("domain and model errors preserve corrective actions without rendering diagnostics", () => {
  const remedies = {
    DOMAIN_NAME_EXISTS: "domainNameExists", DOMAIN_HAS_ASSOCIATED_MODELS: "domainHasModels",
    INVALID_ICON_KEY: "invalidDomainIcon", INVALID_COLOR_KEY: "invalidDomainColor", DOMAIN_NOT_FOUND: "domainNotFound",
    DOMAIN_REQUIRED: "domainRequired", MATURITY_MODEL_IN_USE: "modelInUse", MODEL_NAME_REQUIRED: "modelNameRequired",
    MODEL_DESCRIPTION_REQUIRED: "modelDescriptionRequired", TEXT_TOO_LONG: "textTooLong",
    CAMPAIGN_ENDED: "campaignEnded", CAMPAIGN_REQUEST_CLOSED: "campaignRequestClosed",
  } as const;
  for (const [code, key] of Object.entries(remedies)) {
    const issue = requestErrorKey({ response: { status: 400, data: { errorCode: code, message: "Private diagnostic" } } }, "modelSettingsFailed");
    assert.equal(issue, key);
    const text = (["en", "pt-PT"] as const).map(locale => createTranslator<Messages>({ locale, messages: catalogs[locale] })(`errors.${issue}`));
    assert.notEqual(text[0], text[1]);
    assert.ok(text.every(value => !value.includes("Private diagnostic")));
  }
  assert.equal(requestErrorKey({ errorCode: "REQUEST_REJECTED" }, "draftResetFailed"), "draftResetFailed");
  assert.equal(requestErrorKey({ response: { status: 502, data: "Bad gateway" } }, "modelsLoadFailed"), "modelsLoadFailed");
});
