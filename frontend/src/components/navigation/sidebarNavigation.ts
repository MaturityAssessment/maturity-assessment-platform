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
export function navigationGroups(user: NavigationUser): NavigationGroup[] {
  const groups: NavigationGroup[] = [
    {
      id: "workspace",
      label: user?.organizationName?.trim() || "Workspace",
      items: [
        { href: "/dashboard", label: "Home", icon: Home },
        { href: "/organization", label: "Organization", icon: Building2 },
        { href: "/campaigns", label: "Campaigns", icon: Send },
        {
          href: "/maturity-models",
          label: "Model library",
          icon: Layers,
          activePaths: ["/maturity-models", "/domains"],
        },
      ],
    },
  ];

  if (hasRole(user, "CURATOR")) {
    groups.push({
      id: "reviewing",
      label: "Reviewing",
      items: [
        {
          href: "/evaluate",
          label: "Evaluations",
          icon: ClipboardCheck,
          countKey: "pendingEvaluations",
        },
      ],
    });
  }

  if (hasRole(user, "ADMIN")) {
    groups.push({
      id: "platform-admin",
      label: "Platform admin",
      items: [
        {
          href: "/admin/users",
          label: "Users & approvals",
          icon: Users,
          countKey: "pendingUsers",
        },
        { href: "/admin/assessments", label: "All assessments", icon: LayoutGrid },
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
export function accountRoleLabel(user: NavigationUser) {
  if (user?.role === "ADMIN") return "Admin";
  if (user?.role === "CURATOR") return "Curator";
  return user?.organizationAdministrator ? "Organization admin" : "Member";
}

/** Full role description shown inside the account menu. */
export function accountRoleDetails(user: NavigationUser) {
  const organization = user?.organizationName?.trim();
  const membership = user?.organizationAdministrator ? "Organization admin" : "Member";
  const details = [organization ? `${membership} · ${organization}` : membership];
  if (user?.role === "ADMIN") details.push("Platform admin");
  if (user?.role === "CURATOR") details.push("Curator");
  return details;
}
