"use server";

import { cookies, headers } from "next/headers";
import { isLocale, localeCookieOptions, LOCALE_COOKIE, type Locale } from "./config";

export type SaveLocaleResult =
  | { success: true; locale: Locale }
  | { success: false; error: "invalidLocale" | "localeSaveFailed" };

export async function saveLocale(value: unknown): Promise<SaveLocaleResult> {
  if (!isLocale(value)) return { success: false, error: "invalidLocale" };

  try {
    const requestHeaders = headers();
    const protocol = requestHeaders.get("x-forwarded-proto")?.split(",")[0].trim();
    const secure = protocol ? protocol === "https" : requestHeaders.get("origin")?.startsWith("https://") === true;
    cookies().set(LOCALE_COOKIE.name, value, localeCookieOptions(secure));
    // Next.js rerenders the current tree when a Server Action writes a cookie.
    // No navigation, full reload, revalidation or additional refresh is needed.
    return { success: true, locale: value };
  } catch {
    return { success: false, error: "localeSaveFailed" };
  }
}
