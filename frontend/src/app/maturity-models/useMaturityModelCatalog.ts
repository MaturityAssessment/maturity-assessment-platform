"use client";

import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import apiClient from "@/api/axios";
import { Domain, MaturityModelSummary } from "@/api/types";
import { useAuth } from "@/context";
import { groupMaturityModels } from "./catalog";

export default function useMaturityModelCatalog() {
  const t = useTranslations();
  const { user } = useAuth();
  const [maturityModels, setMaturityModels] = useState<MaturityModelSummary[]>(
    []
  );
  const [domains, setDomains] = useState<Domain[]>([]);
  const [loading, setLoading] = useState(true);
  const [listLoadFailed, setListLoadFailed] = useState(false);
  const [domainsLoadFailed, setDomainsLoadFailed] = useState(false);
  const [notification, setNotification] =
    useState<{ scope: "models" | "domains"; issue: RequestErrorKey } | null>(null);

  const dismissNotification = useCallback(() => setNotification(null), []);

  const fetchCatalog = useCallback(async () => {
    setLoading(true);

    const [modelsResult, domainsResult] = await Promise.allSettled([
      apiClient.get<MaturityModelSummary[]>("/api/v1/maturity-model"),
      apiClient.get<Domain[]>("/api/v1/domain"),
    ]);

    if (modelsResult.status === "fulfilled") {
      setMaturityModels(modelsResult.value.data);
      setListLoadFailed(false);
    } else {
      console.error("Error fetching maturity models:", modelsResult.reason);
      setMaturityModels([]);
      setListLoadFailed(true);
      setNotification({ scope: "models", issue: requestErrorKey(modelsResult.reason, "modelsLoadFailed") });
    }

    if (domainsResult.status === "fulfilled") {
      setDomains(domainsResult.value.data);
      setDomainsLoadFailed(false);
    } else {
      console.error("Error fetching domains:", domainsResult.reason);
      setDomains([]);
      setDomainsLoadFailed(true);
      setNotification((current) => current ?? { scope: "domains", issue: requestErrorKey(domainsResult.reason, "domainsLoadFailed") });
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  const canManage = user?.role === "CURATOR" || user?.role === "ADMIN";
  const modelGroups = useMemo(() => {
    const groups = groupMaturityModels(maturityModels);
    return canManage
      ? groups
      : groups.filter((group) => Boolean(group.activeVersion));
  }, [canManage, maturityModels]);

  const canCreate = canManage && !domainsLoadFailed && domains.length > 0;

  const notificationPayload = useMemo(() => notification ? {
      variant: "error" as const,
      title: t(notification.scope === "models" ? "models.loadFailedTitle" : "models.domainsFailedTitle"),
      message: notification.scope === "domains" && notification.issue === "domainsLoadFailed"
        ? t("models.domainsFailedDescription")
        : t(`errors.${notification.issue}`),
    } : null, [notification, t]);

  return {
    domains,
    loading,
    listLoadFailed,
    domainsLoadFailed,
    notification: notificationPayload,
    dismissNotification,
    fetchCatalog,
    modelGroups,
    canManage,
    canCreate,
  };
}
