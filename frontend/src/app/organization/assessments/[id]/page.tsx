"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SideNavbar } from "@/components";
import { useAuth } from "@/context/AuthContext";
import apiClient from "@/api/axios";
import { organizationError } from "@/api/organizations";
import type { AssessmentResponse, MaturityModel } from "@/api/types";
import AssessmentResultsTab from "@/app/assessment/AssessmentResultsTab";
import AssessmentLogsTab from "@/app/assessment/AssessmentLogsTab";
import { buildPracticeSteps } from "@/app/assessment/assessmentRoutes";

export default function OrganizationAssessmentPage({ params }: { params: { id: string } }) {
  const { isAuthenticated } = useAuth();
  const router = useRouter();
  const [assessment, setAssessment] = useState<AssessmentResponse | null>(null);
  const [model, setModel] = useState<MaturityModel | null>(null);
  const [tab, setTab] = useState<"answers" | "results" | "logs">("answers");
  const [error, setError] = useState("");
  useEffect(() => {
    if (isAuthenticated === false) { router.replace(`/login?returnTo=${encodeURIComponent(`/organization/assessments/${params.id}`)}`); return; }
    if (!isAuthenticated) return;
    let active = true;
    (async () => {
      try {
        const work = await apiClient.get<AssessmentResponse>(`/api/v1/assessments/${encodeURIComponent(params.id)}`);
        const definition = await apiClient.get<MaturityModel>(`/api/v1/maturity-model/${work.data.maturityModelId}`);
        if (active) { setAssessment(work.data); setModel(definition.data); }
      } catch (error) { if (active) setError(organizationError(error)); }
    })();
    return () => { active = false; };
  }, [isAuthenticated, params.id, router]);
  const steps = buildPracticeSteps(model);
  return <div className="flex min-h-screen bg-slate-50 [&>aside]:sticky [&>aside]:top-0"><SideNavbar /><div className="min-w-0 flex-1">
    <header className="space-y-3 border-b bg-white p-6"><Link href="/organization" className="text-sm text-indigo-700 underline">Back to organization</Link><h1 className="text-2xl font-bold">Assessment #{params.id}</h1><p className="text-sm text-slate-600">Read-only · {model?.name} · {assessment?.status}</p>
      <nav aria-label="Assessment views" className="flex gap-4">{(["answers", "results", "logs"] as const).map(value => <button key={value} className={`rounded px-3 py-2 text-sm ${tab === value ? "bg-indigo-100 text-indigo-800" : "text-slate-600"}`} aria-pressed={tab === value} onClick={() => setTab(value)}>{value === "logs" ? "Activity" : value === "results" ? "Results and evidence" : "Answers"}</button>)}</nav>
    </header>
    {error ? <p role="alert" className="p-6 text-red-700">{error}</p> : !assessment || !model ? <p role="status" className="p-6">Loading assessment…</p> : tab === "results" ? <AssessmentResultsTab assessment={assessment} model={model} practiceSteps={steps} /> : tab === "logs" ? <AssessmentLogsTab assessmentId={assessment.id} model={model} /> : <main className="space-y-5 p-6">
      {steps.map(step => <section className="rounded-xl border bg-white p-5" key={step.key}><h2 className="font-semibold">{step.dimension.name} / {step.module.name} / {step.practice.name}</h2><dl className="mt-4 space-y-4">{step.practice.questions.map(question => {
        const answer = Object.values(assessment.questionEvaluations || {}).find(value => value.questionId === question.id);
        return <div key={question.id}><dt className="text-sm font-medium">{question.text}</dt><dd className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{answer?.response == null ? "No answer saved" : typeof answer.response === "object" ? JSON.stringify(answer.response, null, 2) : String(answer.response)}</dd>{answer?.respondentJustification && <dd className="mt-1 text-sm">Justification: {answer.respondentJustification}</dd>}{answer?.reviewerNote && <dd className="mt-1 text-sm">Reviewer: {answer.reviewerNote}</dd>}</div>;
      })}</dl></section>)}
    </main>}
  </div></div>;
}
