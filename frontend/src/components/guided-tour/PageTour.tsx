"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAuth } from "@/context";
import GuidedTour, { type GuidedTourExitReason, type GuidedTourStep } from "./GuidedTour";
import TourInvitation from "./TourInvitation";
import { getTourTarget } from "./guidedTourTargets";
import { isPlatformTourRequest, PLATFORM_TOUR_EVENT, withoutPlatformTourRequest } from "./platformTour";
import { shouldOfferPageTour } from "./pageTourState";

interface PageTourProps {
  tourKey: string;
  version?: number;
  steps: readonly GuidedTourStep[];
  ready: boolean;
  blocked?: boolean;
  title: string;
  description: string;
  acceptLabel?: string;
  note?: string;
  offerAutomatically?: boolean;
  allowDisableRecommendations?: boolean;
  /** Shared introductory material covered by this variant, remembered with the same outcome. */
  relatedTourKeys?: readonly string[];
}

/** Opt-in, independently remembered page guidance. Manual replay ignores invitation preferences. */
export default function PageTour({
  tourKey, version = 1, steps, ready, blocked = false,
  title, description, acceptLabel, note, offerAutomatically = true, allowDisableRecommendations = false, relatedTourKeys = [],
}: PageTourProps) {
  const { user, completeHelpTour, dismissHelpTourPrompt, setTourRecommendationsEnabled } = useAuth();
  const t = useTranslations("tours");
  const pathname = usePathname();
  const router = useRouter();
  const identity = `${tourKey}:${version}`;
  const offered = useRef(new Set<string>());
  const [invitation, setInvitation] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);
  // Freeze both steps and progress identity: background updates must not change an open tour.
  const [active, setActive] = useState<{
    tourKey: string; version: number; steps: readonly GuidedTourStep[]; relatedTourKeys: readonly string[];
  } | null>(null);

  useEffect(() => {
    const request = () => setRequested(true);
    window.addEventListener(PLATFORM_TOUR_EVENT, request);
    return () => window.removeEventListener(PLATFORM_TOUR_EVENT, request);
  }, []);

  useEffect(() => {
    // A refresh or a newly opened dialog can remove the content being explained.
    if (!user || !ready || blocked) setActive(null);
  }, [blocked, ready, user]);

  const start = useCallback(() => {
    if (!user || !ready || blocked) return;
    const visibleSteps = steps.filter(step => getTourTarget(step.target));
    if (!visibleSteps.length) return;
    offered.current.add(identity);
    setInvitation(null);
    setActive({ tourKey, version, steps: visibleSteps, relatedTourKeys });
  }, [blocked, identity, ready, relatedTourKeys, steps, tourKey, user, version]);

  useEffect(() => {
    if (!user || !ready || blocked || active) return;
    const fromUrl = isPlatformTourRequest(window.location.search);
    if (!requested && !fromUrl) return;
    if (fromUrl) {
      const url = withoutPlatformTourRequest(new URL(window.location.href));
      // pathname comes from Next and excludes the configured base path.
      router.replace(`${pathname}${url.search}${url.hash}`, { scroll: false });
    }
    setRequested(false);
    start();
  }, [active, blocked, pathname, ready, requested, router, start, user]);

  useEffect(() => {
    if (user?.helpBalloonsEnabled === false) setInvitation(null);
    if (!user || active || requested || isPlatformTourRequest(window.location.search)) return;
    if (shouldOfferPageTour({
      enabled: offerAutomatically && user.helpBalloonsEnabled !== false,
      completed: (user.completedHelpTours?.[tourKey] ?? 0) >= version,
      dismissed: (user.dismissedHelpTourPrompts?.[tourKey] ?? 0) >= version,
      ready,
      blocked,
      alreadyOffered: offered.current.has(identity),
    })) {
      offered.current.add(identity);
      setInvitation(identity);
    }
  }, [active, blocked, identity, offerAutomatically, ready, requested, tourKey, user, version]);

  const dismiss = () => {
    setInvitation(null);
    void (async () => {
      for (const key of [tourKey, ...relatedTourKeys]) await dismissHelpTourPrompt(key, version);
    })().catch(error => {
      console.error("Failed to save page tour invitation preference:", error);
    });
  };

  const exit = (reason: GuidedTourExitReason) => {
    if (!active) return;
    setActive(null);
    const save = reason === "completed" ? completeHelpTour : dismissHelpTourPrompt;
    void (async () => {
      for (const key of [active.tourKey, ...active.relatedTourKeys]) await save(key, active.version);
    })().catch(error => {
      console.error("Failed to save page tour progress:", error);
    });
  };

  return (
    <>
      {invitation === identity && user?.helpBalloonsEnabled !== false && ready && !blocked && !active && (
        <TourInvitation
          title={title}
          description={description}
          acceptLabel={acceptLabel}
          note={note ?? t("pageNote")}
          onAccept={start}
          onDismiss={dismiss}
          onDisableRecommendations={allowDisableRecommendations ? () => setTourRecommendationsEnabled(false) : undefined}
        />
      )}
      <GuidedTour open={active !== null} steps={active?.steps ?? []} onExit={exit} />
    </>
  );
}
