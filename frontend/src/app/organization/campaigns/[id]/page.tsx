"use client";
import { useEffect } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { PageLoading } from "@/components";
import { campaignHref } from "../campaignParticipation";

/** Former campaign page: campaigns now open in a side panel over the Campaigns list. */
export default function OrganizationCampaignRedirect() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const assignmentId = Number(params.get("assignmentId")) || null;
  useEffect(() => { router.replace(campaignHref(Number(id), assignmentId)); }, [assignmentId, id, router]);
  return <PageLoading />;
}
