"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { PLATFORM_TOUR_BEFORE_NAVIGATE_EVENT } from "./platformTour";

/** Forms can cancel a section tour that would navigate away from their work. */
export default function useTourNavigationGuard(dirty: boolean, pending = false) {
  const t = useTranslations("tours");

  useEffect(() => {
    if (!dirty && !pending) return;
    const guard = (event: Event) => {
      if (pending || (dirty && !window.confirm(t("leavePageConfirm")))) event.preventDefault();
    };
    window.addEventListener(PLATFORM_TOUR_BEFORE_NAVIGATE_EVENT, guard);
    return () => window.removeEventListener(PLATFORM_TOUR_BEFORE_NAVIGATE_EVENT, guard);
  }, [dirty, pending, t]);
}
