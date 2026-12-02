import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { NextIntlClientProvider, useLocale } from "next-intl";
import en from "../../../messages/en.json";
import pt from "../../../messages/pt-PT.json";
import type { Locale } from "@/i18n/config";
import LanguageSettings from "./LanguageSettings";

function Preview({ fail = false, reject = false }: { fail?: boolean; reject?: boolean }) {
  const initialLocale = useLocale();
  const [locale, setLocale] = useState(initialLocale);
  const save = async (value: Locale) => {
    await new Promise((resolve) => setTimeout(resolve, 750));
    if (reject) throw new Error("Preview network failure");
    if (fail) return { success: false as const, error: "localeSaveFailed" as const };
    setLocale(value);
    return { success: true as const, locale: value };
  };
  return (
    <NextIntlClientProvider locale={locale} messages={locale === "pt-PT" ? pt : en}>
      <div className="w-80 max-w-full p-4"><LanguageSettings saveAction={save} /></div>
    </NextIntlClientProvider>
  );
}

const meta = {
  title: "Settings/Language",
  component: LanguageSettings,
  tags: ["autodocs"],
  render: () => <Preview />,
} satisfies Meta<typeof LanguageSettings>;
export default meta;
type Story = StoryObj<typeof meta>;

export const English: Story = { globals: { locale: "en" } };
export const Portuguese: Story = { globals: { locale: "pt-PT" } };
export const SaveFailure: Story = { render: () => <Preview fail /> };
export const NetworkFailure: Story = { render: () => <Preview reject /> };
