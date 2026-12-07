"use client";

import { useTranslations } from "next-intl";
import { useRef, useState, type DragEvent } from "react";
import { FileSpreadsheet, FileUp, Lightbulb } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";

export const WORKBOOK_TEMPLATE_HREF = "/filipevm/templates/maturity-model-template.xlsx";

/**
 * Import from Excel, opened from the Overview step. It says what the workbook replaces before
 * anything happens, so importing needs no second confirmation.
 */
export default function ImportWorkbookDialog({
  open,
  editing,
  importing,
  onClose,
  onImport,
}: {
  open: boolean;
  editing: boolean;
  importing: boolean;
  onClose: () => void;
  onImport: (file: File) => Promise<boolean>;
}) {
  const t = useTranslations("editor");
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);

  const close = () => {
    if (importing) return;
    setFile(null);
    onClose();
  };
  // Closes either way: a failed import explains itself in the notice above the step.
  const submit = async () => {
    if (!file) return;
    await onImport(file);
    setFile(null);
    onClose();
  };
  const drop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) setFile(dropped);
  };

  return (
    <Modal
      isOpen={open}
      onClose={close}
      title={t("importDialogTitle")}
      maxWidth="xl"
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
      closeButtonDisabled={importing}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <a href={WORKBOOK_TEMPLATE_HREF} download className="text-sm font-semibold text-portal-700 hover:underline">
            {t("downloadTemplate")}
          </a>
          <div className="flex gap-2">
            <button type="button" onClick={close} disabled={importing}
              className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">
              {t("cancel")}
            </button>
            <button type="button" onClick={() => void submit()} disabled={!file || importing}
              className="inline-flex h-10 items-center rounded-lg bg-portal-action px-4 text-sm font-semibold text-white hover:bg-portal-action-hover disabled:cursor-not-allowed disabled:opacity-50">
              {importing ? t("importing") : t("importAction")}
            </button>
          </div>
        </div>
      }
    >
      <p className="text-sm text-slate-600">{editing ? t("importDialogVersionLead") : t("importDialogModelLead")}</p>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-700">
        {editing ? (
          <>
            <li>{t("importReplaced")}</li>
            <li>{t("importKept")}</li>
            <li>{t("importUnchanged")}</li>
          </>
        ) : (
          <li>{t("importReplacedAll")}</li>
        )}
      </ul>
      <div
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
        className={cn(
          "mt-4 flex flex-col items-center gap-1.5 rounded-xl border-[1.5px] border-dashed px-6 py-6 text-center",
          dragging ? "border-portal-500 bg-portal-50" : "border-slate-300 bg-slate-50"
        )}
      >
        {file ? (
          <>
            <FileSpreadsheet className="size-6 text-portal-700" aria-hidden="true" />
            <p className="break-all text-sm font-semibold text-slate-900">{file.name}</p>
            <button type="button" onClick={() => input.current?.click()} disabled={importing}
              className="text-sm font-semibold text-portal-700 hover:underline">
              {t("chooseAnotherFile")}
            </button>
          </>
        ) : (
          <>
            <FileUp className="size-6 text-portal-700" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-900">{t("dropWorkbook")}</p>
            <p className="text-sm text-slate-600">
              {t.rich("orChooseFile", {
                choose: (chunks) => (
                  <button type="button" onClick={() => input.current?.click()} className="font-semibold text-portal-700 hover:underline">{chunks}</button>
                ),
              })}
            </p>
          </>
        )}
        <input
          ref={input}
          type="file"
          accept=".xlsx"
          aria-label={t("chooseWorkbook")}
          className="sr-only"
          tabIndex={-1}
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            event.target.value = "";
            if (chosen) setFile(chosen);
          }}
        />
      </div>
      {editing && (
        <p className="mt-3 flex gap-2 text-[13px] leading-5 text-slate-600">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden="true" />
          {t("importIdentityTip")}
        </p>
      )}
    </Modal>
  );
}
