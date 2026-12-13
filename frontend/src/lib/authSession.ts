import { ACCESS_TOKEN_STORAGE_KEY, REFRESH_TOKEN_STORAGE_KEY } from "../config/authStorage.ts";

let generation = 0;

/** Refreshing tokens continues a session; signing in or out starts a new boundary. */
export function authSessionGeneration(): number { return generation; }
export function isCurrentAuthSession(expected: number): boolean { return expected === generation; }

export function startAuthSession(tokens: { accessToken: string; refreshToken: string }): number {
  generation++;
  localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, tokens.accessToken);
  localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, tokens.refreshToken);
  return generation;
}

export function endAuthSession(): void {
  generation++;
  localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
  localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
}
