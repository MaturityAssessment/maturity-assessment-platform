import { notFound, redirect } from "next/navigation";

/** Retain exact identity; the standard flow authenticates and authorizes the read. */
export default function OrganizationAssessmentPage({ params }: { params: { id: string } }) {
  const id = Number(params.id);
  if (!/^[1-9][0-9]*$/.test(params.id) || !Number.isSafeInteger(id)) notFound();
  redirect(`/assessment?draftId=${id}`);
}
