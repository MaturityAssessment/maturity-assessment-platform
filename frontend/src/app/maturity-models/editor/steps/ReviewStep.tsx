import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { AlertCircle, AlertTriangle, ArrowRight, CheckCircle2 } from "lucide-react";
import type { MaturityModelEditorDocument } from "@/api/types";
import { cn } from "@/lib/utils";
import ChangesPreview from "../components/ChangesPreview";
import type { ChangesPreview as Preview } from "../model/editorChanges";
import { countItems } from "../model/editorDocument";
import { issuePath, reviewStructure, type ReviewMarks } from "../model/reviewSummary";
import type { EditorIssue, EditorStep, Selection } from "../model/editorTypes";

/**
 * Review: what is wrong first, then what changed and the whole model at a glance. Every
 * part links back to where it is edited.
 */
export default function ReviewStep({
  document,
  issues,
  editing,
  onIssueClick,
  onOpenStep,
  onOpenElement,
  changes,
  onRevert,
  onUndoRevert,
}: {
  document: MaturityModelEditorDocument;
  issues: EditorIssue[];
  editing: boolean;
  changes: Preview;
  onRevert?: (entryId: string) => void;
  onUndoRevert?: () => void;
  onIssueClick: (issue: EditorIssue) => void;
  onOpenStep: (step: EditorStep) => void;
  onOpenElement: (selection: Selection) => void;
}) {
  const t = useTranslations("editor");
  const counts = countItems(document);
  const errors = issues.filter((issue) => issue.severity === "error");
  const warnings = issues.filter((issue) => issue.severity === "warning");
  const structure = reviewStructure(document, issues, changes.structure);
  const profiles = document.targetProfiles;
  const notesLines = document.changelogMarkdown.trim() ? document.changelogMarkdown.trim().split("\n").length : 0;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22.5rem]">
      <h1 className="sr-only">{t("reviewStep")}</h1>
      <div className="flex min-w-0 flex-col gap-5 lg:order-none">
        <section aria-label={t("reviewModel")} className="grid grid-cols-3 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm sm:grid-cols-6">
          <Count value={document.levels.length} label={t("countLevels", { count: document.levels.length })} />
          {Object.entries(counts).map(([kind, count]) => (
            <Count key={kind} value={count} label={t("itemKind", { kind })} />
          ))}
          <Count value={profiles?.profiles.length ?? 0} label={t("countProfiles", { count: profiles?.profiles.length ?? 0 })} />
        </section>

        <ChangesPreview changes={changes} document={document} onRevert={onRevert} onUndoRevert={onUndoRevert} />

        <section aria-labelledby="review-structure" className="flex flex-col gap-3">
          <div>
            <h2 id="review-structure" className="text-[17px] font-semibold text-slate-900">{t("structureStep")}</h2>
            <p className="mt-1 text-[13px] text-slate-600">{t("reviewStructureHelp")}</p>
          </div>
          {structure.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-600">{t("reviewNoDimensions")}</p>}
          {structure.map(({ dimension, marks, modules }) => {
            const practices = dimension.modules.reduce((sum, module) => sum + module.practices.length, 0);
            const questions = dimension.modules.reduce((sum, module) => sum + module.practices.reduce((total, practice) => total + practice.questions.length, 0), 0);
            return (
              <section key={dimension.clientKey} aria-label={dimension.name || dimension.code} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-start gap-x-4 gap-y-1 border-b border-slate-100 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="text-[15px] font-bold text-slate-900">{dimension.name || t("dimensionUntitled")}</span>
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">{dimension.code}</code>
                      <Marks marks={marks} />
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {[t("itemCount", { kind: "modules", count: dimension.modules.length }), t("itemCount", { kind: "practices", count: practices }), t("itemCount", { kind: "questions", count: questions })].join(" · ")}
                    </p>
                  </div>
                  <OpenButton label={t("openInStructure")} name={dimension.name || dimension.code} onClick={() => onOpenElement({ type: "dimension", key: dimension.clientKey })} />
                </div>
                {modules.length > 0 && (
                  <ul className="divide-y divide-slate-100">
                    {modules.map(({ module, marks: moduleMarks }) => (
                      <li key={module.clientKey} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5">
                        <code className="w-16 shrink-0 truncate text-xs text-slate-500" title={module.code}>{module.code}</code>
                        <span className="min-w-0 flex-1 basis-40 text-sm text-slate-800">
                          {module.name || t("moduleUntitled")}
                          {module.visible === false && <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">{t("hiddenBadge")}</span>}
                        </span>
                        <span className="text-xs text-slate-500">{t("itemCount", { kind: "practices", count: module.practices.length })}</span>
                        <Marks marks={moduleMarks} />
                        <OpenButton label={t("open")} name={module.name || module.code} onClick={() => onOpenElement({ type: "module", key: module.clientKey })} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </section>
      </div>

      <div className="order-first flex min-w-0 flex-col gap-4 lg:order-none">
        <section aria-labelledby="review-issues" className={cn("rounded-xl border p-4", errors.length ? "border-red-200 bg-red-50" : warnings.length ? "border-amber-200 bg-amber-50" : "border-emerald-200 bg-emerald-50")}>
          <h2 id="review-issues" className="flex items-center gap-2 text-[15px] font-semibold text-slate-900">
            {errors.length
              ? <AlertCircle className="size-[18px] text-red-600" aria-hidden="true" />
              : <CheckCircle2 className="size-[18px] text-emerald-700" aria-hidden="true" />}
            {errors.length ? t("blockingIssues", { count: errors.length }) : t("readyToSave")}
          </h2>
          <p className="mt-1 text-[13px] text-slate-700">{errors.length ? t("reviewFixHelp") : issues.length ? t("reviewWarningsOnly") : t("checksPass")}</p>
          {issues.length > 0 && (
            <ul className="mt-3 max-h-[28rem] space-y-2 overflow-y-auto">
              {[...errors, ...warnings].map((issue) => {
                const path = [t(`${issue.step}Step`), ...issuePath(document, issue, t("untitled"))];
                const blocking = issue.severity === "error";
                return (
                  <li key={issue.id}>
                    <button
                      type="button"
                      onClick={() => onIssueClick(issue)}
                      className={cn("flex w-full items-start gap-2.5 rounded-lg border bg-white px-3 py-2.5 text-left transition hover:shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400",
                        blocking ? "border-red-200" : "border-amber-200")}
                    >
                      {blocking
                        ? <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" aria-label={t("issueBlocks")} />
                        : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" aria-label={t("issueSuggestion")} />}
                      <span className="min-w-0 flex-1 text-sm leading-5 text-slate-900">
                        {issue.message}
                        <span className="mt-0.5 block text-xs text-slate-500">{path.join(" › ")}</span>
                        {issue.source && <span className="mt-0.5 block text-xs text-slate-500">{t("excelSource", { source: issue.source })}</span>}
                      </span>
                      <span className="shrink-0 text-[13px] font-semibold text-portal-700">{blocking ? t("fix") : t("open")}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <SideCard title={t("savingTitle")}>
          <dl className="text-[13px]">
            <Row term={t("name")}>{document.name || t("notProvided")}</Row>
            <Row term={t("reviewEvaluation")} action={<LinkButton onClick={() => onOpenStep("overview")}>{t("change")}</LinkButton>}>
              {document.autoEvaluated ? t("reviewAutomatic") : t("reviewManual")}
            </Row>
            <Row term={t("saveBehavior")}>{editing ? t("createsVersion") : t("createsModel")}</Row>
          </dl>
          <p className="mt-3 text-[13px] leading-5 text-slate-600">{t("activationSeparate")}</p>
        </SideCard>

        <SideCard title={t("scaleStep")} action={<LinkButton onClick={() => onOpenStep("scale")}>{t("edit")}</LinkButton>}>
          <p className="text-xs text-slate-500">{t("maturityLevels")} · {t("reviewLevelCount", { count: document.levels.length })}</p>
          <ol className="mt-1.5 space-y-1">
            {document.levels.map((level, index) => (
              <li key={index} className="flex items-center gap-2.5 text-sm text-slate-800">
                <span className="grid size-[22px] shrink-0 place-items-center rounded-md bg-portal-50 text-xs font-bold text-portal-800">{index + 1}</span>
                <span className="min-w-0 break-words">{level.name || t("unnamedLevel")}</span>
              </li>
            ))}
          </ol>
          <p className="mt-2.5 text-[13px] text-slate-600">{t("overallAggregation")}: {t(`aggregation_${document.aggregationRule}`)}</p>
        </SideCard>

        <SideCard title={t("profilesStep")} action={<LinkButton onClick={() => onOpenStep("profiles")}>{t("edit")}</LinkButton>}>
          {profiles ? (
            <>
              <ul className="list-disc space-y-0.5 pl-5 text-sm text-slate-800">
                {profiles.profiles.map((profile) => (
                  <li key={profile.id}>
                    {profile.name || t("unnamedProfile")}
                    {profile.expectedLevel != null && profile.expectedLevel > 0 && <span className="text-slate-500"> · {t("reviewProfileLevel", { number: profile.expectedLevel })}</span>}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[13px] text-slate-600">{t("reviewProfilingQuestions", { count: profiles.questions.length })}</p>
            </>
          ) : <p className="text-[13px] text-slate-600">{t("noTargetProfiles")}</p>}
        </SideCard>

        <SideCard title={t("releaseNotes")} action={<LinkButton onClick={() => onOpenStep("overview")}>{t("edit")}</LinkButton>}>
          <p className="text-[13px] text-slate-600">{notesLines ? t("reviewNotesWritten", { count: notesLines }) : t("noReleaseNotes")}</p>
        </SideCard>
      </div>
    </div>
  );
}

function Count({ value, label }: { value: number; label: string }) {
  return (
    <div className="border-b border-r border-slate-100 px-4 py-3 sm:border-b-0">
      <p className="text-[22px] font-bold tabular-nums text-slate-900">{value}</p>
      <p className="text-xs text-slate-600">{label}</p>
    </div>
  );
}

function Marks({ marks }: { marks: ReviewMarks }) {
  const t = useTranslations("editor");
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      {marks.errors > 0 && <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">{t("issueCount", { count: marks.errors })}</span>}
      {marks.warnings > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">{t("warningTotal", { count: marks.warnings })}</span>}
      {marks.changes > 0 && <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-900">{t("changeTotal", { count: marks.changes })}</span>}
    </span>
  );
}

function OpenButton({ label, name, onClick }: { label: string; name: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={`${label}: ${name}`}
      className="inline-flex shrink-0 items-center gap-1 rounded text-[13px] font-semibold text-portal-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400">
      {label}<ArrowRight className="size-3.5" aria-hidden="true" />
    </button>
  );
}

function LinkButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="rounded text-[13px] font-semibold text-portal-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400">
      {children}
    </button>
  );
}

function SideCard({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center gap-3">
        <h2 className="min-w-0 flex-1 text-[15px] font-semibold text-slate-900">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Row({ term, action, children }: { term: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex gap-3 border-b border-slate-100 py-2 last:border-0">
      <dt className="w-24 shrink-0 text-slate-500">{term}</dt>
      <dd className="min-w-0 flex-1 break-words text-slate-800">{children}</dd>
      {action}
    </div>
  );
}
