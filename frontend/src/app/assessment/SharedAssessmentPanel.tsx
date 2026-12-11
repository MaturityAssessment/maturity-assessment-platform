"use client";
import { canEditModule } from "./sharedAssessments";
import { useTranslations } from "next-intl";

import type { AssessmentResponse, UserDTO } from "@/api/types";
import type { AssessmentPracticeStep } from "./AssessmentStep";
import { isSharedWorkEditable } from "./assessmentTeam";
import type useSharedAssessment from "./useSharedAssessment";

/** Editing notices for the open practice of a shared assessment. Team management lives in the Team tab. */
export default function SharedAssessmentPanel({ assessment, user, activePractice, shared }: {
  assessment: AssessmentResponse; user: UserDTO | null;
  activePractice: AssessmentPracticeStep | null; shared: ReturnType<typeof useSharedAssessment>;
}) {
  const ta = useTranslations("assessment");
  const editable = isSharedWorkEditable(assessment);
  const occupied = shared.state?.practices.find(p => p.practiceId === activePractice?.practice.id);
  const assigned = activePractice && canEditModule(assessment,activePractice.module.id);
  const error = shared.error || shared.refreshError;
  const notices = [
    activePractice && editable && !assigned && <p key="read">{ta(assessment.moduleAssignmentsEnabled ? "readingPractice" : "readingPracticeAccess")}</p>,
    activePractice && occupied && (!user || occupied.editorId !== user.id) && !shared.canEditPractice && <p key="occupied" role="status" className="text-amber-900"><strong>{ta("occupiedPractice", { name: occupied.editorName })}</strong>{editable && assigned ? ta("occupiedHelp") : ""}</p>,
    activePractice && editable && assigned && !occupied && !shared.lease && shared.busy && <p key="opening" role="status">{ta("openingPractice")}</p>,
    shared.suspended && <p key="suspended" role="status" className="text-amber-900"><strong>{ta("editingStopped")}</strong> {ta("editingStoppedHelp")}{shared.hasRecovery && ta("unsavedKept")} <button className="font-medium text-indigo-800 underline" onClick={shared.editHere}>{ta("editHere")}</button></p>,
    shared.idleNotice === "away" && <p key="away" role="status" className="text-amber-900"><strong>{ta("pausedAway")}</strong> {ta("pausedAwayHelp")}</p>,
    shared.idleNotice === "back" && shared.canEditPractice && <p key="back" role="status">{ta("welcomeBack")}</p>,
    shared.lease && shared.lease.practiceId !== activePractice?.practice.id && <p key="releasing" role="status">{ta("previousReleasing")}</p>,
    error && !shared.suspended && <p key="error" role="alert" className="text-red-800">{error}{editable && assigned && shared.canRetryAcquire && <> <button className="font-medium text-indigo-800 underline" onClick={shared.editHere}>{ta("tryAgain")}</button></>}</p>,
    shared.hasRecovery && <p key="recovery"><button className="text-red-700 underline" onClick={() => void shared.discardRecovery()}>{ta("discardRetained")}</button></p>,
  ].filter(Boolean);
  if (notices.length === 0) return null;
  return <section aria-label={ta("sharedEditing")} className="shrink-0 space-y-1 border-b border-slate-200 bg-slate-50 px-5 py-2.5 text-sm text-slate-700">{notices}</section>;
}
