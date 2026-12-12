/** Workspace tours stay on the current menu page; detail views open their section's tour. */
export const PLATFORM_TOUR_EVENT = "platform-tour:start";
export const PLATFORM_TOUR_BEFORE_NAVIGATE_EVENT = "platform-tour:before-navigate";
export const PLATFORM_TOUR_PATH = "/dashboard";
export const PAGE_TOUR_PATHS = [
  PLATFORM_TOUR_PATH,
  "/assessments",
  "/organization/people",
  "/organization/history",
  "/organization/details",
  "/organization",
  "/curator/campaigns",
  "/maturity-models",
  "/domains",
] as const;
const PARAM = "tour";
const VALUE = "start";

export function platformTourPath(pathname: string = PLATFORM_TOUR_PATH) {
  return PAGE_TOUR_PATHS.find(path => pathname === path || pathname.startsWith(`${path}/`))
    ?? PLATFORM_TOUR_PATH;
}

export function platformTourHref(pathname?: string) {
  return `${platformTourPath(pathname)}?${PARAM}=${VALUE}`;
}

export function isPlatformTourRequest(search: string) {
  return new URLSearchParams(search).get(PARAM) === VALUE;
}

/** The same URL without the start parameter, so a reload does not start the tour again. */
export function withoutPlatformTourRequest(url: URL) {
  const next = new URL(url);
  if (next.searchParams.get(PARAM) === VALUE) next.searchParams.delete(PARAM);
  return next;
}
