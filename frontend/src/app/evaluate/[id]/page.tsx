import { redirect } from "next/navigation";

export default function EvaluateAssessmentPage({ params }: { params: { id: string } }) {
  redirect(`/curator/assessment?draftId=${encodeURIComponent(params.id)}&mode=evaluation&tab=evaluation`);
}
