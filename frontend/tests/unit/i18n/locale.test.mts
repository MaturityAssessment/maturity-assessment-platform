import assert from "node:assert/strict";
import { test } from "node:test";
import nextConfig from "../../../next.config.mjs";
import { DEFAULT_LOCALE, isLocale, LANGUAGE_NAMES, localeCookieOptions, LOCALE_COOKIE, resolveLocale } from "../../../src/i18n/config.ts";

test("only supported saved preferences are accepted; browser language is not consulted", () => {
  assert.equal(DEFAULT_LOCALE, "pt-PT");
  for (const locale of ["en", "pt-PT"]) {
    assert.ok(isLocale(locale));
    assert.equal(resolveLocale(locale), locale);
  }
  for (const value of [undefined, null, "", "pt", "pt-BR", "PT-pt", "fr", "../../secrets", {}, ["pt-PT"], 1]) {
    assert.equal(isLocale(value), false);
    assert.equal(resolveLocale(value), DEFAULT_LOCALE);
  }
  assert.equal(LANGUAGE_NAMES["pt-PT"], "Português (Portugal)");
});

test("locale preference lasts a year and is scoped to the deployed app", () => {
  assert.equal(LOCALE_COOKIE.name, "maturity_locale");
  assert.equal(LOCALE_COOKIE.path, nextConfig.basePath);
  assert.equal(LOCALE_COOKIE.maxAge, 365 * 24 * 60 * 60);
  assert.deepEqual(localeCookieOptions(true), {
    path: "/filipevm", maxAge: 31_536_000, sameSite: "lax", secure: true,
  });
  assert.equal(localeCookieOptions(false).secure, false);
  assert.equal("domain" in localeCookieOptions(true), false);
});
