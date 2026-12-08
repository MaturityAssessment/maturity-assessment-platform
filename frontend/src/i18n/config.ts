import { APP_BASE_PATH } from "../config/app.mjs";

export const SUPPORTED_LOCALES = ["en", "pt-PT"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "pt-PT";

export const LANGUAGE_NAMES: Record<Locale, string> = {
  en: "English",
  "pt-PT": "Português (Portugal)",
};

export const LOCALE_COOKIE = {
  name: "maturity_locale",
  path: APP_BASE_PATH,
  maxAge: 60 * 60 * 24 * 365,
  sameSite: "lax",
} as const;

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "pt-PT";
}

export function resolveLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

export function localeCookieOptions(secure: boolean) {
  return {
    path: LOCALE_COOKIE.path,
    maxAge: LOCALE_COOKIE.maxAge,
    sameSite: LOCALE_COOKIE.sameSite,
    secure,
  };
}
