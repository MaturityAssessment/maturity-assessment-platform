import type { useTranslations } from "next-intl";
import type { Locale } from "../../src/i18n/config";

// These compile-time assertions fail if next-intl's message/locale augmentation is lost.
export function checkMessageKeys(t: ReturnType<typeof useTranslations<"common">>) {
  t("metadata.title");
  // @ts-expect-error Unknown keys must be rejected.
  t("metadata.nonexistent");
  // @ts-expect-error Keys outside the selected namespace must be rejected.
  t("errors.invalidLocale");
}

export const supported: Locale = "pt-PT";
// @ts-expect-error Unsupported locales must be rejected.
export const unsupported: Locale = "pt-BR";
