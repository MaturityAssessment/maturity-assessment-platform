import type { PortalId } from "./sidebarNavigation";

/** URLs, rather than navigation history, determine the current area. */
export function portalForPath(pathname: string): PortalId {
  if (pathname === "/curator" || pathname.startsWith("/curator/")) return "studio";
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return "admin";
  return "workspace";
}

export function modelLibraryPaths(portal: PortalId) {
  const prefix = portal === "studio" ? "/curator" : "";
  return { models: `${prefix}/maturity-models`, domains: `${prefix}/domains` };
}

export function canManageLibrary(role: string | undefined, portal: PortalId) {
  return portal === "studio" && (role === "CURATOR" || role === "ADMIN");
}
