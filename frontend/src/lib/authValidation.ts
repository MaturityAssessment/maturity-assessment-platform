import type { RequestErrorKey } from "../i18n/requestError.ts";

/** Match the server policy; UTF-8 bytes and Java/JS string length are distinct. */
export function passwordIssue(password: string): RequestErrorKey | null {
  return !password.trim() || password.length < 12 || new TextEncoder().encode(password).length > 72
    ? "invalidNewPassword" : null;
}

export function emailIssue(email: string): RequestErrorKey | null {
  if (!email.trim()) return "emailRequired";
  return email.trim().length > 255 || !/^[^\s@]+@[^\s@]+$/.test(email.trim())
    ? "emailInvalid" : null;
}

export function nameIssue(name: string): RequestErrorKey | null {
  return !name.trim() || name.trim().length > 255 ? "nameRequired" : null;
}
