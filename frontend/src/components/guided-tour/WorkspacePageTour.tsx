"use client";

import { useTranslations } from "next-intl";
import { useAuth } from "@/context";
import PageTour from "./PageTour";
import { WORKSPACE_TOURS, workspaceTourSteps, type WorkspaceTourContext, type WorkspaceTourPage } from "./workspaceTours";

export default function WorkspacePageTour({ page, ready, blocked, ...context }: WorkspaceTourContext & {
  page: WorkspaceTourPage;
  ready: boolean;
  blocked?: boolean;
}) {
  const t = useTranslations();
  const { user } = useAuth();
  return (
    <PageTour
      tourKey={WORKSPACE_TOURS[page].key}
      steps={workspaceTourSteps(t, page, context)}
      ready={ready}
      blocked={blocked}
      offerAutomatically={user?.role === "USER"}
      title={t(`tours.pages.${page}.invitationTitle`)}
      description={t(`tours.pages.${page}.invitationDescription`)}
    />
  );
}
