import type { LucideIcon } from "lucide-react";
import {
  Briefcase,
  Building2,
  ClipboardCheck,
  ClipboardList,
  Home,
  Layers,
  LayoutGrid,
  PenLine,
  Send,
  Shield,
  Users,
} from "lucide-react";
import type { UserDTO } from "@/api/types";
import { portalForPath } from "./portalRoutes.ts";

import type { useTranslations } from "next-intl";

type NavigationTranslator = ReturnType<typeof useTranslations<"navigation">>;
type RolesTranslator = ReturnType<typeof useTranslations<"common.roles">>;

type Role = UserDTO["role"];
type NavigationUser = Pick<
  UserDTO,
  "role" | "organizationName" | "organizationAdministrator" | "organizationAccess"
> | null | undefined;

export type NavigationCountKey = "pendingEvaluations" | "pendingUsers";
export type NavigationCounts = Partial<Record<NavigationCountKey, number>>;

export interface NavigationItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Path prefixes that mark this item as current. Defaults to `href`. */
  activePaths?: string[];
  countKey?: NavigationCountKey;
}

export type PortalId = "workspace" | "studio" | "admin";

/** A role's area of the platform: its own menu, colour and landing page. */
export interface NavigationPortal {
  id: PortalId;
  name: string;
  /** Label under the icon in the portal rail. */
  shortName: string;
  /** Second line under the portal name; the organization for the workspace. */
  description?: string;
  /** Where switching to this portal lands. */
  href: string;
  icon: LucideIcon;
  /** Path prefixes that belong to the portal without a menu item of their own. */
  paths: string[];
  items: NavigationItem[];
}

const roleLevel: Record<Role, number> = { USER: 1, CURATOR: 2, ADMIN: 3 };

const hasRole = (user: NavigationUser, minimumRole: Role) =>
  roleLevel[user?.role ?? "USER"] >= roleLevel[minimumRole];

/** Only people with a second portal see the portal rail; members keep a single sidebar. */
export const hasPortalRail = (user: NavigationUser) => hasRole(user, "CURATOR");

/** Portals for the signed-in user; portals the role cannot use are left out. */
export function navigationPortals(user: NavigationUser, t: NavigationTranslator): NavigationPortal[] {
  const portals: NavigationPortal[] = [
    {
      id: "workspace",
      name: t("workspace"),
      shortName: t("workspaceShort"),
      description: user?.organizationName?.trim() || undefined,
      href: "/dashboard",
      icon: Briefcase,
      paths: [],
      items: [
        { href: "/dashboard", label: t("home"), icon: Home },
        { href: "/assessments", label: t("myAssessments"), icon: ClipboardList },
        { href: "/organization", label: t("organization"), icon: Building2 },
        {
          href: "/maturity-models",
          label: t("modelLibrary"),
          icon: Layers,
          activePaths: ["/maturity-models", "/domains"],
        },
      ],
    },
  ];

  if (hasRole(user, "CURATOR")) {
    portals.push({
      id: "studio",
      name: t("studio"),
      shortName: t("studioShort"),
      description: t("studioDescription"),
      href: "/curator/evaluate",
      icon: PenLine,
      paths: ["/curator"],
      items: [
        {
          href: "/curator/evaluate",
          activePaths: ["/curator/evaluate", "/curator/assessment"],
          label: t("evaluations"),
          icon: ClipboardCheck,
          countKey: "pendingEvaluations",
        },
        { href: "/curator/campaigns", label: t("campaigns"), icon: Send },
        {
          href: "/curator/maturity-models",
          label: t("modelLibrary"),
          icon: Layers,
          activePaths: ["/curator/maturity-models", "/curator/domains"],
        },
      ],
    });
  }

  if (hasRole(user, "ADMIN")) {
    portals.push({
      id: "admin",
      name: t("adminConsole"),
      shortName: t("adminShort"),
      description: t("adminDescription"),
      href: "/admin/users",
      icon: Shield,
      paths: ["/admin"],
      items: [
        {
          href: "/admin/users",
          label: t("usersApprovals"),
          icon: Users,
          countKey: "pendingUsers",
        },
        { href: "/admin/assessments", label: t("allAssessments"), icon: LayoutGrid },
      ],
    });
  }

  if (user?.organizationAccess && user.organizationAccess !== "ACTIVE") {
    return [{ ...portals[0], href: "/maturity-models", items: portals[0].items.filter(item => item.href === "/maturity-models") }];
  }
  return portals;
}

const matchesPath = (pathname: string, path: string) =>
  pathname === path || pathname.startsWith(`${path}/`);

export function isNavigationItemActive(item: NavigationItem, pathname: string) {
  return (item.activePaths ?? [item.href]).some((path) => matchesPath(pathname, path));
}

export function activeNavigationItem(portal: NavigationPortal, pathname: string) {
  return portal.items.find((item) => isNavigationItemActive(item, pathname));
}

/** Resolve the area from the URL; inaccessible areas fall back to Workspace. */
export function currentPortal(
  portals: NavigationPortal[],
  pathname: string,
): NavigationPortal {
  return portals.find((portal) => portal.id === portalForPath(pathname))
    ?? portals[0];
}

/** Work waiting in a portal, shown on its rail button. */
export function portalCount(portal: NavigationPortal, counts: NavigationCounts) {
  return portal.items.reduce((total, item) => total + (item.countKey ? counts[item.countKey] ?? 0 : 0), 0);
}

/** Short role shown under the name in the account button. */
export function accountRoleLabel(user: NavigationUser, t: RolesTranslator) {
  if (user?.role === "ADMIN") return t("admin");
  if (user?.role === "CURATOR") return t("curator");
  return t(user?.organizationAdministrator ? "organizationAdmin" : user?.role === "USER" ? "user" : "member");
}

/** Full role description shown inside the account menu. */
export function accountRoleDetails(user: NavigationUser, t: RolesTranslator) {
  const organization = user?.organizationName?.trim();
  const membership = t(user?.organizationAdministrator ? "organizationAdmin" : "member");
  const details = [organization ? t("membership", { role: membership, organization }) : membership];
  if (user?.role === "ADMIN") details.push(t("platformAdmin"));
  if (user?.role === "CURATOR") details.push(t("curator"));
  if (user?.role === "USER") details.push(t("user"));
  return details;
}
