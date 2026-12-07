import { useTranslations } from "next-intl";
import { useCallback, type ReactNode } from "react";
import { MonitorCheck } from "lucide-react";
import AssessmentTopBar, { AssessmentBarTab } from "@/app/assessment/AssessmentTopBar";
import AssessmentNextBar from "@/app/assessment/AssessmentNextBar";
import { cn } from "@/lib/utils";
import { confirmLeaveEditor } from "../hooks/useUnsavedNavigationGuard";
import EditorNoticeView from "./EditorNoticeView";
import {
  EDITOR_STEPS,
  type EditorNotice,
  type EditorIssue,
  type EditorStep,
} from "../model/editorTypes";

export const MODELS_HREF = "/curator/maturity-models";

type EditorChromeProps = {
  editing: boolean;
  /** The model a new version belongs to, for the breadcrumb. */
  model?: { name: string; href: string };
  step: EditorStep;
  dirty: boolean;
  saving: boolean;
  importing: boolean;
  notice: EditorNotice | null;
  issueCountByStep: Record<EditorStep, number>;
  issues: EditorIssue[];
  /** Changes against the version being edited; null for a new model. */
  changeCount: number | null;
  /** The step fills the space between the bars and scrolls its own parts (Structure). */
  fullBleed?: boolean;
  children: ReactNode;
  onStepChange: (step: EditorStep) => void;
  onDismissNotice: () => void;
  onSave: () => Promise<void>;
};

/**
 * The Studio focus bar over every editor step, the step's content, and one bar under it with
 * the draft's state and the next action: Review and save, then Create on the Review step.
 */
export default function EditorChrome({
  editing,
  model,
  step,
  dirty,
  saving,
  importing,
  notice,
  issueCountByStep,
  issues,
  changeCount,
  fullBleed = false,
  children,
  onStepChange,
  onDismissNotice,
  onSave,
}: EditorChromeProps) {
  const t = useTranslations("editor");
  const nav = useTranslations("navigation");
  const leaveConfirm = t("leaveConfirm");
  const beforeNavigate = useCallback(
    async () => !dirty || confirmLeaveEditor(leaveConfirm),
    [dirty, leaveConfirm]
  );
  const errorCount = issues.filter((issue) => issue.severity === "error").length;
  const warningCount = issues.length - errorCount;
  const onReview = step === "review";

  const detail = [
    changeCount === null ? null : changeCount ? t("changeTotal", { count: changeCount }) : t("noChangesYet"),
    errorCount && warningCount ? t("warningTotal", { count: warningCount }) : null,
  ].filter(Boolean).join(" · ");

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-slate-100">
      <AssessmentTopBar
        title={editing ? t("barVersionTitle") : t("barModelTitle")}
        subtitle={model?.name}
        backHref={MODELS_HREF}
        backLabel={nav("models")}
        crumbs={model ? [{ label: model.name, href: model.href }] : []}
        mobileBack={model ? { href: model.href, label: t("backTo", { name: model.name }) } : undefined}
        beforeNavigate={beforeNavigate}
        tabsLabel={t("stepsLabel")}
        tabs={EDITOR_STEPS.map((item) => {
          const count = issueCountByStep[item.id];
          const hasErrors = issues.some((issue) =>
            issue.severity === "error" && (item.id === "review" || issue.step === item.id)
          );
          return (
            <AssessmentBarTab
              key={item.id}
              id={item.id}
              label={t(`${item.id}Step`)}
              title={t(`${item.id}StepDescription`)}
              count={count}
              countLabel={t("issueCount", { count })}
              countTone={hasErrors ? "error" : "warning"}
              active={step === item.id}
              onSelect={() => onStepChange(item.id)}
            />
          );
        })}
        actions={
          <span role="status" title={dirty ? t("draftSavedHelp") : undefined}
            className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] text-white/80 xl:inline-flex">
            <MonitorCheck className="size-4" aria-hidden="true" />
            {dirty ? t("draftSaved") : t("noChanges")}
          </span>
        }
      />

      <div id="model-editor-scroll" className={cn("min-h-0 flex-1", fullBleed ? "flex flex-col overflow-hidden" : "overflow-y-auto")}>
        <div className={cn(fullBleed ? "flex min-h-0 flex-1 flex-col" : "mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-7")}>
          {notice && (
            <div className={cn(fullBleed && "px-4 pt-4 sm:px-6")}>
              <EditorNoticeView notice={notice} onDismiss={onDismissNotice} />
            </div>
          )}
          <div
            role="tabpanel"
            id={`assessment-panel-${step}`}
            aria-labelledby={`assessment-tab-${step}`}
            className={cn(fullBleed && "flex min-h-0 flex-1 flex-col")}
          >
            <fieldset disabled={importing || saving} className={cn("min-w-0", fullBleed && "flex min-h-0 flex-1 flex-col")}>
              {children}
            </fieldset>
          </div>
        </div>
      </div>

      <AssessmentNextBar
        label={editing ? t("barVersionDraft") : t("barModelDraft")}
        title={errorCount ? t("fixBeforeSaving", { count: errorCount }) : t("readyToSave")}
        detail={detail || undefined}
        action={onReview ? {
          label: saving ? t("saving") : editing ? t("createVersion") : t("createModel"),
          hint: editing ? t("savesAsInactiveVersion") : t("savesAsInactiveModel"),
          icon: "save",
          disabled: saving || importing,
          onClick: () => void onSave(),
        } : {
          label: t("reviewAndSave"),
          hint: t("reviewAndSaveHint"),
          onClick: () => onStepChange("review"),
        }}
      />
    </div>
  );
}
