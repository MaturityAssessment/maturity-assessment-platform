"use client";
import { useRouter } from "next/navigation";
import type { AssessmentResponse } from "@/api/types";
import { assessmentHref } from "@/app/assessment/sharedAssessments";

/** Existing list actions always open the selected ID. Creation has its own form. */
export default function useDashboardDraftActions() {
  const router = useRouter();
  return { openAssessment: (assessment: AssessmentResponse) => router.push(assessmentHref(assessment)) };
}
