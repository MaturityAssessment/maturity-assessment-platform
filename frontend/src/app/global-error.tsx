"use client";

import { useEffect, useState } from "react";
import pt from "../../messages/pt-PT.json";
import { DEFAULT_LOCALE, LOCALE_COOKIE, resolveLocale, type Locale } from "../i18n/config";
import { loadMessages } from "../i18n/messages";

// This replaces the root layout, so it must work without any application provider.
// Start in the default language; recover the browser cookie after hydration.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [content, setContent] = useState({ locale: DEFAULT_LOCALE as Locale, messages: pt.common });
  useEffect(() => {
    const cookie = document.cookie.split(";").map(value => value.trim())
      .find(value => value.startsWith(`${LOCALE_COOKIE.name}=`))?.slice(LOCALE_COOKIE.name.length + 1);
    const locale = resolveLocale(cookie);
    let active = true;
    void loadMessages(locale).then(messages => {
      if (active) setContent({ locale, messages: messages.common });
    }).catch(() => { /* Keep the Portuguese fallback if catalog loading also fails. */ });
    return () => { active = false; };
  }, []);

  return (
    <html lang={content.locale}>
      <body style={{ fontFamily: "sans-serif", padding: "4rem 1.5rem", textAlign: "center" }}>
        <main role="alert">
          <h1>{content.messages.errors.unexpectedTitle}</h1>
          <p>{content.messages.errors.unexpectedDescription}</p>
          <button type="button" onClick={reset}>{content.messages.actions.retry}</button>
        </main>
      </body>
    </html>
  );
}
