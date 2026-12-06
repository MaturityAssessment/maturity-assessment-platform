import type { PortalId } from "./sidebarNavigation";

/** Account button colours, so the user menu sits on light and dark sidebars alike. */
export interface UserMenuAppearance {
  trigger: string;
  triggerOpen: string;
  name: string;
  role: string;
  icon: string;
  avatar: string;
  focus: string;
}

/**
 * Colour of each portal's navigation. The rail uses the 950 shade and the sidebar the 900
 * shade of the portal colour. Existing brand accents in page content use the
 * matching portal palette defined in globals.css.
 */
export interface PortalTheme {
  /** Rail background. */
  rail: string;
  /** This portal's button in the rail while it is the current one. */
  railCurrent: string;
  /** Waiting count on this portal's rail button. */
  railBadge: string;
  /** Sidebar background and edge. */
  panel: string;
  heading: string;
  muted: string;
  /** Organization name under the logo when there is no rail. */
  orgName: string;
  divider: string;
  item: string;
  itemActive: string;
  badge: string;
  focus: string;
  /** Icon-only buttons on the sidebar, such as closing the phone menu. */
  iconButton: string;
  /** Phone top bar. */
  bar: string;
  barButton: string;
  barChip: string;
  user: UserMenuAppearance;
}

const darkUser = (avatar: string): UserMenuAppearance => ({
  trigger: "hover:bg-white/10",
  triggerOpen: "bg-white/15",
  name: "text-white",
  role: "text-white/70",
  icon: "text-white/70",
  avatar,
  focus: "focus-visible:ring-white/70",
});

const darkPanel = {
  heading: "text-white",
  muted: "text-white/70",
  orgName: "text-white/85",
  divider: "border-white/20",
  item: "text-white/85 hover:bg-white/10 hover:text-white",
  itemActive: "bg-white/15 font-semibold text-white",
  focus: "focus-visible:ring-white/70",
  iconButton: "text-white/70 hover:bg-white/10 hover:text-white",
  barButton: "text-white hover:bg-white/10",
  barChip: "bg-white/20 text-white",
};

export const portalThemes: Record<PortalId, PortalTheme> = {
  workspace: {
    ...darkPanel,
    rail: "bg-indigo-950",
    railCurrent: "bg-indigo-600 text-white",
    railBadge: "bg-indigo-300 text-indigo-950",
    panel: "border-indigo-900 bg-indigo-900",
    badge: "bg-indigo-300 text-indigo-950",
    bar: "border-indigo-900 bg-indigo-900 text-white",
    user: darkUser("bg-indigo-300 text-indigo-950"),
  },
  studio: {
    ...darkPanel,
    rail: "bg-teal-950",
    railCurrent: "bg-teal-700 text-white",
    railBadge: "bg-teal-300 text-teal-950",
    panel: "border-teal-900 bg-teal-900",
    badge: "bg-teal-300 text-teal-950",
    bar: "border-teal-900 bg-teal-900 text-white",
    user: darkUser("bg-teal-300 text-teal-950"),
  },
  admin: {
    ...darkPanel,
    rail: "bg-orange-950",
    railCurrent: "bg-orange-700 text-white",
    railBadge: "bg-orange-300 text-orange-950",
    panel: "border-orange-900 bg-orange-900",
    badge: "bg-orange-300 text-orange-950",
    bar: "border-orange-900 bg-orange-900 text-white",
    user: darkUser("bg-orange-300 text-orange-950"),
  },
};

/** Colour of the dot beside each role in the account menu: membership, then curator or platform admin. */
export const roleDotClasses = {
  membership: "bg-indigo-600",
  curator: "bg-teal-700",
  platformAdmin: "bg-orange-700",
} as const;
