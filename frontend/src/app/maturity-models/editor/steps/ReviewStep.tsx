import { useTranslations } from "next-intl";
import { ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import type { MaturityModelEditorDocument } from "@/api/types";
import ChangesPreview from "../components/ChangesPreview";
import type { ChangesPreview as Preview } from "../model/editorChanges";
import { Panel } from "../components/FormFields";
import { countItems } from "../model/editorDocument";
import type { EditorIssue } from "../model/editorTypes";

export default function ReviewStep({
  document,
  issues,
  editing,
  onIssueClick,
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
}) {
  const t = useTranslations("editor");
  const counts = countItems(document);
  const errors = issues.filter((issue) => issue.severity === "error");
  const warnings = issues.filter((issue) => issue.severity === "warning");

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="min-w-0 space-y-5">
      <ChangesPreview changes={changes} document={document} onRevert={onRevert} onUndoRevert={onUndoRevert} />
      <Panel
        title={t("reviewModel")}
        description={t("reviewModelHelp")}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(counts).map(([label, count]) => (
            <div
              key={label}
              className="rounded-lg border border-gray-200 bg-gray-50 p-4"
            >
              <p className="text-2xl font-semibold text-gray-950">{count}</p>
              <p className="mt-1 text-sm capitalize text-gray-500">{t("itemKind", { kind: label })}</p>
            </div>
          ))}
        </div>
        <dl className="mt-6 divide-y divide-gray-100 rounded-lg border border-gray-200">
          <ReviewRow label={t("name")} value={document.name || t("notProvided")} />
          <ReviewRow
            label={t("maturityLevels")}
            value={t("reviewLevelCount", { count: document.levels.length })}
          />
          <ReviewRow
            label={t("reviewEvaluation")}
            value={document.autoEvaluated ? t("reviewAutomatic") : t("reviewManual")}
          />
          <ReviewRow
            label={t("overallAggregation")}
            value={t(`aggregation_${document.aggregationRule}`)}
          />
          <ReviewRow
            label={t("reviewChangelog")}
            value={
              document.changelogMarkdown.trim()
                ? t("notesIncluded")
                : t("noReleaseNotes")
            }
          />
          <ReviewRow
            label={t("saveBehavior")}
            value={
              editing
                ? t("createsVersion")
                : t("createsModel")
            }
          />
        </dl>
        <div className="mt-6 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm leading-6 text-blue-900">
          {t("activationSeparate")}
        </div>
      </Panel>
      </div>
      <aside className="min-w-0 self-start rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <ExclamationTriangleIcon
            className={`h-5 w-5 ${errors.length ? "text-red-500" : "text-green-600"}`}
          />
          <h2 className="font-semibold text-gray-950">
            {errors.length
              ? t("blockingIssues", { count: errors.length })
              : t("readyToSave")}
          </h2>
        </div>
        <div className="mt-4 space-y-2">
          {[...errors, ...warnings].map((issue) => (
            <button
              key={issue.id}
              type="button"
              onClick={() => onIssueClick(issue)}
              className={`w-full rounded-lg border p-3 text-left text-sm transition hover:shadow-sm ${
                issue.severity === "error"
                  ? "border-red-200 bg-red-50 text-red-800"
                  : "border-amber-200 bg-amber-50 text-amber-900"
              }`}
            >
              {issue.message}
              {issue.source && <span className="mt-1 block text-xs opacity-80">{t("excelSource", { source: issue.source })}</span>}
            </button>
          ))}
          {!issues.length && (
            <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">
              {t("checksPass")}
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[10rem_1fr] gap-4 px-4 py-3 text-sm">
      <dt className="font-medium text-gray-500">{label}</dt>
      <dd className="min-w-0 break-words text-gray-900">{value}</dd>
    </div>
  );
}
