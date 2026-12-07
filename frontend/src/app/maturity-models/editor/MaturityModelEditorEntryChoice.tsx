"use client";

import { useTranslations } from "next-intl";

import { useRef, useState, type ChangeEvent, type DragEvent, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, FileUp, Layers } from "lucide-react";
import AssessmentTopBar from "@/app/assessment/AssessmentTopBar";
import { cn } from "@/lib/utils";
import type { EditorNotice } from "./model/editorTypes";
import EditorNoticeView from "./components/EditorNoticeView";
import { MODELS_HREF } from "./components/EditorChrome";
import { WORKBOOK_TEMPLATE_HREF } from "./components/ImportWorkbookDialog";

type MaturityModelEditorEntryChoiceProps = {
  notice: EditorNotice | null;
  importing: boolean;
  onSelectManual: () => void;
  onCancel: () => void;
  onImportFile: (file: File) => void;
  onDismissNotice: () => void;
};

/** Create model: choose to build the model in the editor or to start from a workbook. */
export default function MaturityModelEditorEntryChoice({
  notice,
  importing,
  onSelectManual,
  onCancel,
  onImportFile,
  onDismissNotice,
}: MaturityModelEditorEntryChoiceProps) {
  const t = useTranslations("editor");
  const nav = useTranslations("navigation");
  const importInput = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleImportChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onImportFile(file);
  };
  const drop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file && !importing) onImportFile(file);
  };

  return (
    <div className="flex min-h-dvh flex-col bg-slate-100">
      <AssessmentTopBar title={t("createTitle")} backHref={MODELS_HREF} backLabel={nav("models")} />
      <div className="mx-auto w-full max-w-[56rem] px-4 py-8 sm:px-8 sm:py-11">
        <h1 className="text-2xl font-bold text-slate-900 sm:text-[26px]">{t("createTitle")}</h1>
        <p className="mt-1.5 text-[15px] leading-6 text-slate-600">{t("createLead")}</p>
        {notice && (
          <div className="mt-5">
            <EditorNoticeView notice={notice} onDismiss={onDismissNotice} />
          </div>
        )}
        <div className="mt-6 grid items-stretch gap-5 md:grid-cols-2">
          <StartOption
            icon={<Layers className="size-[22px]" aria-hidden="true" />}
            title={t("manual")}
            text={t("manualHelp")}
            points={[t("manualPointOverview"), t("manualPointScale"), t("manualPointStructure"), t("manualPointReview")]}
          >
            <button
              type="button"
              onClick={onSelectManual}
              disabled={importing}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-portal-action px-4 text-[15px] font-semibold text-white shadow-sm transition hover:bg-portal-action-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400 focus-visible:ring-offset-2 disabled:opacity-60"
            >
              {t("startBuilding")}
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </StartOption>
          <StartOption
            icon={<FileUp className="size-[22px]" aria-hidden="true" />}
            title={t("excelStart")}
            text={t("excelHelp")}
            points={[t("excelPointStructure"), t("excelPointRows")]}
          >
            <div
              onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={drop}
              aria-busy={importing}
              className={cn(
                "flex flex-col items-center gap-1 rounded-xl border-[1.5px] border-dashed p-4 text-center",
                dragging ? "border-portal-500 bg-portal-50" : "border-slate-300 bg-slate-50"
              )}
            >
              {importing ? (
                <p role="status" className="text-sm font-semibold text-slate-700">{t("loadingWorkbook")}</p>
              ) : (
                <>
                  <p className="text-sm font-semibold text-slate-900">{t("dropWorkbook")}</p>
                  <p className="text-[13px] text-slate-600">
                    {t.rich("orChooseFile", {
                      choose: (chunks) => (
                        <button type="button" onClick={() => importInput.current?.click()}
                          className="font-semibold text-portal-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400">
                          {chunks}
                        </button>
                      ),
                    })}
                  </p>
                </>
              )}
            </div>
            <a href={WORKBOOK_TEMPLATE_HREF} download className="mt-3 inline-flex text-[13px] font-semibold text-portal-700 hover:underline">
              {t("downloadTemplate")}
            </a>
          </StartOption>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="mt-6 inline-flex items-center gap-1.5 rounded text-sm font-semibold text-slate-600 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t("cancel")}
        </button>
        <input
          ref={importInput}
          type="file"
          accept=".xlsx"
          aria-label={t("chooseWorkbook")}
          tabIndex={-1}
          className="sr-only"
          onChange={handleImportChange}
        />
      </div>
    </div>
  );
}

function StartOption({ icon, title, text, points, children }: {
  icon: ReactNode;
  title: string;
  text: string;
  points: string[];
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <span className="grid size-11 place-items-center rounded-xl bg-portal-50 text-portal-700">{icon}</span>
      <h2 className="mt-4 text-lg font-bold text-slate-900">{title}</h2>
      <p className="mt-1.5 text-sm leading-6 text-slate-600">{text}</p>
      <ul className="mt-3.5 space-y-1.5 text-[13px] text-slate-700">
        {points.map((point) => (
          <li key={point} className="flex gap-2">
            <Check className="mt-0.5 size-3.5 shrink-0 text-portal-700" aria-hidden="true" />
            {point}
          </li>
        ))}
      </ul>
      <div className="flex-1" />
      <div className="mt-5">{children}</div>
    </section>
  );
}
