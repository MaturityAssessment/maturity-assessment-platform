"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAuth } from "@/context";
import { currentPortal, navigationPortals, type NavigationPortal, type PortalId } from "./sidebarNavigation";

const PortalContext = createContext<{
  portals: NavigationPortal[];
  portal: NavigationPortal;
} | null>(null);

/** Share the active menu with page accents, including dialogs portalled into the body. */
export function PortalProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const t = useTranslations("navigation");
  const previousPortal = useRef<PortalId | null>(null);
  const portals = navigationPortals(user, t);
  const portal = currentPortal(portals, pathname, previousPortal.current);

  useLayoutEffect(() => {
    document.documentElement.dataset.portal = portal.id;
    return () => { delete document.documentElement.dataset.portal; };
  }, [portal.id]);

  useEffect(() => { previousPortal.current = portal.id; }, [portal.id]);

  return <PortalContext.Provider value={{ portals, portal }}>{children}</PortalContext.Provider>;
}

export function useNavigationPortal() {
  const context = useContext(PortalContext);
  if (!context) throw new Error("useNavigationPortal must be used within a PortalProvider");
  return context;
}
