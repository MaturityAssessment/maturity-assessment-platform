import type { LucideIcon } from "lucide-react";
import {
  Building2,
  ClipboardCheck,
  Home,
  Layers,
  LayoutGrid,
  Send,
  Users,
} from "lucide-react";
import type { UserDTO } from "@/api/types";

import type { useTranslations } from "next-intl";

type NavigationTranslator = ReturnType<typeof useTranslations<"navigation">>;
type RolesTranslator = ReturnType<typeof useTranslations<"common.roles">>;

type Role = UserDTO["role"];
type NavigationUser = Pick<
  UserDTO,
  "role" | "organizationName" | "organizationAdministrator"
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

export interface NavigationGroup {
  id: "workspace" | "reviewing" | "platform-admin";
  label: string;
  items: NavigationItem[];
}

const roleLevel: Record<Role, number> = { USER: 1, CURATOR: 2, ADMIN: 3 };

const hasRole = (user: NavigationUser, minimumRole: Role) =>
  roleLevel[user?.role ?? "USER"] >= roleLevel[minimumRole];

/** Sidebar groups for the signed-in user; groups the role cannot use are left out. */
export function navigationGroups(user: NavigationUser, t: NavigationTranslator): NavigationGroup[] {
  const groups: NavigationGroup[] = [
    {
      id: "workspace",
      label: user?.organizationName?.trim() || t("workspace"),
      items: [
        { href: "/dashboard", label: t("home"), icon: Home },
        { href: "/organization", label: t("organization"), icon: Building2 },
        { href: "/campaigns", label: t("campaigns"), icon: Send },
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
    groups.push({
      id: "reviewing",
      label: t("reviewing"),
      items: [
        {
          href: "/evaluate",
          label: t("evaluations"),
          icon: ClipboardCheck,
          countKey: "pendingEvaluations",
        },
      ],
    });
  }

  if (hasRole(user, "ADMIN")) {
    groups.push({
      id: "platform-admin",
      label: t("platformAdmin"),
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

  return groups;
}

const matchesPath = (pathname: string, path: string) =>
  pathname === path || pathname.startsWith(`${path}/`);

export function isNavigationItemActive(item: NavigationItem, pathname: string) {
  return (item.activePaths ?? [item.href]).some((path) => matchesPath(pathname, path));
}

export function activeNavigationItem(groups: NavigationGroup[], pathname: string) {
  for (const group of groups) {
    const item = group.items.find((candidate) => isNavigationItemActive(candidate, pathname));
    if (item) return item;
  }
  return undefined;
}

/** Short role shown under the name in the account button. */
export function accountRoleLabel(user: NavigationUser, t: RolesTranslator) {
  if (user?.role === "ADMIN") return t("admin");
  if (user?.role === "CURATOR") return t("curator");
  return t(user?.organizationAdministrator ? "organizationAdmin" : "member");
}

/** Full role description shown inside the account menu. */
export function accountRoleDetails(user: NavigationUser, t: RolesTranslator) {
  const organization = user?.organizationName?.trim();
  const membership = t(user?.organizationAdministrator ? "organizationAdmin" : "member");
  const details = [organization ? t("membership", { role: membership, organization }) : membership];
  if (user?.role === "ADMIN") details.push(t("platformAdmin"));
  if (user?.role === "CURATOR") details.push(t("curator"));
  return details;
}
