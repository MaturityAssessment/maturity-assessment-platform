"use client";
import type { AssessmentResponse, UserDTO } from "@/api/types";
import type { AssessmentPracticeStep } from "./AssessmentStep";
import type useSharedAssessment from "./useSharedAssessment";
import { isSharedWorkEditable } from "./assessmentTeam";

/** Editing notices for the open practice of a shared assessment. Team management lives in the Team tab. */
export default function SharedAssessmentPanel({ assessment, user, activePractice, shared }: {
  assessment: AssessmentResponse; user: UserDTO | null;
  activePractice: AssessmentPracticeStep | null; shared: ReturnType<typeof useSharedAssessment>;
}) {
  if (!assessment.shared) return null;
  const editable = isSharedWorkEditable(assessment);
  const occupied = shared.state?.practices.find(p => p.practiceId === activePractice?.practice.id);
  const assigned = activePractice && assessment.permissions?.assignedModuleIds.includes(activePractice.module.id!);
  const error = shared.error || shared.refreshError;
  const notices = [
    activePractice && editable && !assigned && <p key="read">Reading this practice. An organization administrator must give you its module on the Team tab before you can edit.</p>,
    activePractice && occupied && (!user || occupied.editorId !== user.id) && !shared.canEditPractice && <p key="occupied" role="status" className="text-amber-900"><strong>{occupied.editorName} is editing this practice.</strong>{editable && assigned ? " You can read it now. It opens for you when they move on." : ""}</p>,
    activePractice && editable && assigned && !occupied && !shared.lease && shared.busy && <p key="opening" role="status">Opening this practice for editing...</p>,
    shared.suspended && <p key="suspended" role="status" className="text-amber-900"><strong>You stopped editing this practice here.</strong> It was opened in another tab or window, or your editing session ended.{shared.hasRecovery && " Your unsaved changes are kept in this tab."} <button className="font-medium text-indigo-800 underline" onClick={shared.editHere}>Edit here</button></p>,
    shared.idleNotice === "away" && <p key="away" role="status" className="text-amber-900"><strong>Paused while you were away.</strong> Your answers are saved and others can edit this practice. It reopens for you when you return.</p>,
    shared.idleNotice === "back" && shared.canEditPractice && <p key="back" role="status">Welcome back. Your answers were saved while you were away, and this practice is open for you again.</p>,
    shared.lease && shared.lease.practiceId !== activePractice?.practice.id && <p key="releasing" role="status">Your previous practice is being saved and released. Resolve any save error before editing another.</p>,
    error && !shared.suspended && <p key="error" role="alert" className="text-red-800">{error}{editable && assigned && shared.canRetryAcquire && <> <button className="font-medium text-indigo-800 underline" onClick={shared.editHere}>Try again</button></>}</p>,
    shared.hasRecovery && <p key="recovery"><button className="text-red-700 underline" onClick={() => void shared.discardRecovery()}>Discard retained unsaved work</button></p>,
  ].filter(Boolean);
  if (notices.length === 0) return null;
  return <section aria-label="Shared editing" className="shrink-0 space-y-1 border-b border-slate-200 bg-slate-50 px-5 py-2.5 text-sm text-slate-700">{notices}</section>;
}
