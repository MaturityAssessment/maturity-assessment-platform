"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft, Plus } from "lucide-react";
import apiClient from "@/api/axios";
import type {
  CampaignDetail,
  CampaignInvitationResponse,
  CampaignResults,
  MaturityModel,
} from "@/api/types";
import { PageLoading, SideNavbar } from "@/components";
import { useAuth } from "@/context";
import { cn } from "@/lib/utils";
import { primaryButton } from "@/app/organization/components/OrganizationShell";
import { isCampaignExpired } from "../campaignForm";
import { attentionGroups, type CampaignStage } from "../campaignStages";
import CampaignInviteDialog from "./CampaignInviteDialog";
import CampaignOverviewTab from "./CampaignOverviewTab";
import CampaignParticipantsTab, { type ParticipantFilter } from "./CampaignParticipantsTab";
import CampaignResultsTab from "./CampaignResultsTab";
import CampaignSettingsTab from "./CampaignSettingsTab";
import CampaignPublicationPanel from "./CampaignPublicationPanel";
import { deadlinePhrase, formatDateTime } from "./campaignFormat";

export type CampaignTab = "overview" | "participants" | "results" | "settings";
const TABS: CampaignTab[] = ["overview", "participants", "results", "settings"];

export default function CampaignDetailPage() {
  const t = useTranslations("campaigns");
  // The clipboard fallback can finish after the language changes.
  const currentText = useRef(t);
  currentText.current = t;
  const common = useTranslations("common");
  const errorText = useTranslations("errors");
  const locale = useLocale();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { isAuthenticated, user, isSigningOut } = useAuth();
  const [campaign, setCampaign] = useState<CampaignDetail | null>(null);
  const [results, setResults] = useState<CampaignResults | null>(null);
  const [maturityModel, setMaturityModel] = useState<MaturityModel | null>(null);
  const [activeTab, setActiveTab] = useState<CampaignTab>("overview");
  const [participantFilter, setParticipantFilter] = useState<ParticipantFilter>("all");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const [actionError, setActionError] = useState<RequestErrorKey | null>(null);
  const [issuingParticipantId, setIssuingParticipantId] = useState<number | null>(null);
  const [copiedParticipantId, setCopiedParticipantId] = useState<number | null>(null);
  const [exportingAggregate, setExportingAggregate] = useState(false);
  const canManage = user?.role === "CURATOR" || user?.role === "ADMIN";

  const loadCampaign = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const campaignResponse = await apiClient.get<CampaignDetail>(`/api/v1/campaigns/${params.id}`);
      const campaignData = campaignResponse.data;
      const [resultsResponse, modelResponse] = await Promise.all([
        apiClient.get<CampaignResults>(`/api/v1/campaigns/${params.id}/results`),
        apiClient.get<MaturityModel>(`/api/v1/maturity-model/${campaignData.maturityModelId}`),
      ]);
      setCampaign(campaignData);
      setResults(resultsResponse.data);
      setMaturityModel(modelResponse.data);
      setError(null);
    } catch (loadError: any) {
      console.error("Failed to load campaign:", loadError);
      setError(requestErrorKey(loadError, "campaignLoadDetail"));
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    if (isAuthenticated === null || isSigningOut) return;
    if (!isAuthenticated || !canManage) {
      router.replace("/dashboard");
      return;
    }
    void loadCampaign();
  }, [canManage, isAuthenticated, isSigningOut, loadCampaign, router]);

  const scaleMax = useMemo(
    () => Math.max(1, maturityModel?.levels?.reduce((maximum, level) => Math.max(maximum, level.number), 0) || maturityModel?.levels?.length || 5),
    [maturityModel]
  );

  const copyInvitationLink = async (participantId: number) => {
    setIssuingParticipantId(participantId);
    setCopiedParticipantId(null);
    setActionError(null);
    try {
      const invitationUrl = new URL("/filipevm/dashboard", window.location.origin);
      invitationUrl.searchParams.set("campaignAssignmentId", String(participantId));
      try {
        await navigator.clipboard.writeText(invitationUrl.toString());
      } catch {
        window.prompt(currentText.current("copyPrompt"), invitationUrl.toString());
      }
      setCopiedParticipantId(participantId);
    } catch (invitationError: any) {
      console.error("Failed to issue campaign invitation:", invitationError);
      setActionError(requestErrorKey(invitationError, "campaignInvitation"));
    } finally {
      setIssuingParticipantId(null);
    }
  };

  const exportAggregateResults = async () => {
    if (!campaign || !results || results.evaluatedParticipantCount === 0) return;
    setExportingAggregate(true);
    setActionError(null);
    try {
      const { exportCampaignResults } = await import("./campaignResultsExportClient");
      exportCampaignResults(campaign, results, scaleMax, t);
    } catch (exportError) {
      console.error("Failed to export aggregate campaign results:", exportError);
      setActionError("campaignExport");
    } finally {
      setExportingAggregate(false);
    }
  };

  const showParticipants = (filter: ParticipantFilter) => {
    setParticipantFilter(filter);
    setActiveTab("participants");
  };

  if (loading || isAuthenticated === null) {
    return (
      <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row [&>aside]:sticky [&>aside]:top-0">
        <SideNavbar />
        <main className="min-w-0 flex-1"><PageLoading message={t("loadingDetail")} /></main>
      </div>
    );
  }

  if (error || !campaign || !results || !maturityModel) {
    return (
      <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row [&>aside]:sticky [&>aside]:top-0">
        <SideNavbar />
        <main className="min-w-0 flex-1">
          <div className="mx-auto max-w-3xl px-4 py-12 text-center sm:px-6">
            <p role="alert" className="rounded-xl border border-red-200 bg-white px-6 py-10 font-medium text-red-700 shadow-sm">
              {errorText(error ?? "campaignLoadDetail")}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <Link href="/curator/campaigns" className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">{t("allCampaigns")}</Link>
              <button type="button" onClick={() => void loadCampaign()} className="inline-flex min-h-10 items-center rounded-lg bg-portal-action px-4 text-sm font-semibold text-white hover:bg-portal-action-hover">{common("actions.retry")}</button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const ended = isCampaignExpired(campaign.endsAt);
  const attentionCount = campaign.kind === "LEGACY_ARCHIVE" || campaign.finalizedAt ? 0 : attentionGroups(campaign.participants, ended).reduce((sum, group) => sum + group.participants.length, 0);
  const shared = true;
  const readOnly = campaign.kind === "LEGACY_ARCHIVE" || Boolean(campaign.finalizedAt);
  const includedCampaign = { ...campaign, participants: campaign.participants.filter(p => p.included !== false) };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row [&>aside]:sticky [&>aside]:top-0">
      <SideNavbar />
      <main className="relative min-w-0 flex-1">
        <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
          <Link href="/curator/campaigns" className="inline-flex items-center gap-1.5 rounded text-sm font-semibold text-portal-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />{t("allCampaigns")}
          </Link>
          <header className="mt-3 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <p className="mb-2 text-sm font-semibold uppercase tracking-[0.16em] text-portal-action">{t(ended ? "endedCampaign" : "campaign")}</p>
              <h1 className="break-words text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">{campaign.name}</h1>
              <p className="mt-2 text-sm text-slate-600 sm:text-base">
                {campaign.maturityModelName} v{campaign.maturityModelVersion} · {t(campaign.kind === "LEGACY_ARCHIVE" ? "individualMode" : "teamMode")}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div className="sm:text-right">
                <p className="text-[15px] font-bold text-slate-900">{deadlinePhrase(campaign.endsAt, undefined, t, locale)}</p>
                <p className="text-sm text-slate-500">{formatDateTime(campaign.endsAt, locale)}</p>
              </div>
              {!readOnly && (
                <button type="button" className={primaryButton} onClick={() => setInviteOpen(true)}>
                  <Plus className="h-4 w-4" aria-hidden="true" />{t(shared ? "inviteOrganizations" : "invitePeople")}
                </button>
              )}
            </div>
          </header>

          {readOnly && <p role="status" className="mt-5 rounded-lg bg-portal-50 p-4 text-sm text-portal-900">{t(campaign.kind === "LEGACY_ARCHIVE" ? "archiveNotice" : "finalizedNotice")}</p>}
          {results.frozenMetrics && <p className="mt-2 text-sm text-slate-600">{t("frozenMetrics")}</p>}
          <nav aria-label={t("sections")} role="tablist" className="mt-7 flex gap-7 overflow-x-auto overflow-y-hidden border-b border-slate-200">
            {TABS.map(tab => {
              const active = tab === activeTab;
              const count = tab === "participants" ? attentionCount : tab === "results" ? results.evaluatedParticipantCount : 0;
              return (
                <button key={tab} type="button" role="tab" id={`campaign-tab-${tab}`} aria-controls={`campaign-panel-${tab}`} aria-selected={active}
                  onClick={() => { if (tab === "participants") setParticipantFilter("all"); setActiveTab(tab); }}
                  className={cn("inline-flex shrink-0 items-center gap-2 border-b-2 px-0.5 pb-3 text-[15px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300",
                    active ? "border-portal-600 text-portal-700" : "border-transparent text-slate-500 hover:text-slate-800")}>
                  {t(tab)}
                  {count > 0 && (
                    <span className={cn("inline-flex min-w-5 justify-center rounded-full px-1.5 py-px text-xs font-semibold", tab === "participants" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600")}
                      aria-label={t(tab === "participants" ? "attentionCount" : "completedCount", { count })}>
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="mt-6">
            {actionError && (
              <div role="alert" className="mb-6 flex items-start justify-between gap-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                <span>{errorText(actionError)}</span>
                <button type="button" onClick={() => setActionError(null)} className="shrink-0 font-semibold hover:text-red-900">{common("dismissNotice")}</button>
              </div>
            )}
            {activeTab === "overview" && readOnly ? (
              <CampaignResultsTab campaign={campaign} results={results} model={maturityModel} scaleMax={scaleMax} ended={true} exporting={exportingAggregate} onExport={() => void exportAggregateResults()} />
            ) : activeTab === "overview" ? (
              <CampaignOverviewTab campaign={includedCampaign} results={results} scaleMax={scaleMax} ended={ended}
                issuingParticipantId={issuingParticipantId} copiedParticipantId={copiedParticipantId}
                onCopyInvitation={participantId => void copyInvitationLink(participantId)}
                onShowParticipants={showParticipants}
                onShowStage={(stage: CampaignStage) => showParticipants(stage)}
                onOpenTab={setActiveTab} />
            ) : activeTab === "participants" ? (
              <CampaignParticipantsTab campaign={campaign} onChanged={() => loadCampaign(true)} ended={ended} filter={participantFilter} onFilter={setParticipantFilter}
                issuingParticipantId={issuingParticipantId} copiedParticipantId={copiedParticipantId}
                onCopyInvitation={participantId => void copyInvitationLink(participantId)}
                onShowResults={() => setActiveTab("results")} />
            ) : activeTab === "results" ? (
              <CampaignResultsTab campaign={campaign} results={results} model={maturityModel} scaleMax={scaleMax} ended={ended}
                exporting={exportingAggregate} onExport={() => void exportAggregateResults()} />
            ) : (
              <CampaignSettingsTab campaign={campaign} model={maturityModel} onChanged={() => loadCampaign(true)} />
            )}
          </div>
          {activeTab === "results" && <CampaignPublicationPanel campaign={campaign} />}
        </div>
      </main>
      <CampaignInviteDialog open={inviteOpen} campaign={campaign} onClose={() => setInviteOpen(false)} onSent={() => loadCampaign(true)} />
    </div>
  );
}
