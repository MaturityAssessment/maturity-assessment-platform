import type { Preview } from "@storybook/react";
import { createElement } from "react";
import { NextIntlClientProvider } from "next-intl";
import en from "../messages/en.json";
import pt from "../messages/pt-PT.json";
import { LANGUAGE_NAMES, resolveLocale, SUPPORTED_LOCALES } from "../src/i18n/config";
import { mergeMessages } from "../src/i18n/messages";
import "../src/app/globals.css";

const preview: Preview = {
  initialGlobals: { locale: "en" },
  globalTypes: {
    locale: {
      description: "Interface language",
      toolbar: {
        icon: "globe",
        items: SUPPORTED_LOCALES.map(value => ({ value, title: LANGUAGE_NAMES[value] })),
        dynamicTitle: true,
      },
    },
  },
  decorators: [(Story, context) => {
    const locale = resolveLocale(context.globals.locale);
    return createElement(NextIntlClientProvider, {
      locale,
      messages: locale === "pt-PT" ? mergeMessages(en, pt) : en,
    }, createElement(Story));
  }],
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    layout: "centered",
  },
};

export default preview;
