"use client";
import { useCallback, useEffect, useState, useRef } from "react";
import apiClient from "@/api/axios";
import { useAuth } from "@/context";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import type { OrganizationCampaign } from "./campaignParticipation";

/** Loads the organization's campaign participations, or one of them when `id` is given; `skip` loads nothing. */
export default function useOrganizationCampaigns(id?: string, assignmentId?: string | null, skip = false) {
  const { user } = useAuth();
  const userId = user?.id;
  const sequence = useRef(0);
  const [campaigns, setCampaigns] = useState<OrganizationCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const load = useCallback(async (signal?: AbortSignal) => {
    const request = ++sequence.current;
    setLoading(true); setError(null);
    try {
      const { data } = await apiClient.get<OrganizationCampaign | OrganizationCampaign[]>(`/api/v1/organizations/me/campaigns${id ? `/${id}` : ""}`, { signal, params: assignmentId ? { assignmentId } : undefined });
      if (!signal?.aborted && request === sequence.current) setCampaigns(Array.isArray(data) ? data : [data]);
    } catch (failure) { if (!signal?.aborted && request === sequence.current) setError(requestErrorKey(failure, id ? "campaignLoadDetail" : "campaignLoadList")); }
    finally { if (!signal?.aborted && request === sequence.current) setLoading(false); }
  }, [id, assignmentId]);
  useEffect(() => {
    const request = new AbortController();
    if (userId && !skip) void load(request.signal);
    return () => request.abort();
  }, [load, userId, skip]);
  return { campaigns, loading, error, reload: load };
}
