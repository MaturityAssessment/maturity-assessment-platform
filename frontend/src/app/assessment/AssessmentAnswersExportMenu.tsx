"use client";

import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { Download, FileJson, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import apiClient from "@/api/axios";
import type { AssessmentResponse, MaturityModel } from "@/api/types";
import type { AssessmentPracticeStep } from "./AssessmentStep";
import { buildAssessmentAnswersExportData, type AssessmentAnswersExportFormat } from "./assessmentAnswersExport";

const formats = [
  { format: "xlsx", label: "exportAnswersExcel", Icon: FileSpreadsheet },
  { format: "csv", label: "exportAnswersCsv", Icon: FileText },
  { format: "json", label: "exportAnswersJson", Icon: FileJson },
] as const;

export default function AssessmentAnswersExportMenu({ assessmentId, model, practiceSteps, disabled, onError }: {
  assessmentId: number;
  model: MaturityModel;
  practiceSteps: AssessmentPracticeStep[];
  disabled: boolean;
  onError: (failed: boolean) => void;
}) {
  const ta = useTranslations("assessment");
  const [exporting, setExporting] = useState(false);
  const busy = useRef(false);
  const label = exporting ? ta("exportingAnswers") : ta("exportAnswers");

  const download = async (format: AssessmentAnswersExportFormat) => {
    if (busy.current || disabled) return;
    busy.current = true;
    setExporting(true);
    onError(false);
    try {
      // Recheck access and include teammates' latest saved work at download time.
      const [{ data: snapshot }, { exportAssessmentAnswers }] = await Promise.all([
        apiClient.get<AssessmentResponse>(`/api/v1/assessments/${assessmentId}`),
        import("./assessmentAnswersExportClient"),
      ]);
      await exportAssessmentAnswers(buildAssessmentAnswersExportData(snapshot, model, practiceSteps), format);
    } catch {
      onError(true);
    } finally {
      busy.current = false;
      setExporting(false);
    }
  };

  return (
    <Menu as="div" className="relative shrink-0">
      <MenuButton aria-label={label} title={disabled ? ta("exportAnswersSaveFirst") : label} disabled={disabled || exporting}
        aria-busy={exporting}
        className="inline-flex size-10 items-center justify-center rounded-lg text-white/85 transition hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:cursor-wait disabled:opacity-50">
        {exporting ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <Download className="size-5" aria-hidden="true" />}
      </MenuButton>
      <MenuItems anchor="bottom end" portal
        className="z-50 w-52 rounded-lg border border-slate-200 bg-white p-1.5 shadow-xl outline-none [--anchor-gap:8px] [--anchor-padding:8px]">
        <p className="px-3 py-2 text-xs font-semibold text-slate-500">{ta("exportAnswers")}</p>
        {formats.map(({ format, label, Icon }) => (
          <MenuItem key={format}>
            <button type="button" onClick={() => void download(format)}
              className="flex min-h-10 w-full items-center gap-2.5 rounded-md px-3 text-left text-sm text-slate-900 data-[focus]:bg-slate-100">
              <Icon className="size-4 text-slate-500" aria-hidden="true" />{ta(label)}
            </button>
          </MenuItem>
        ))}
        <p className="mt-1 border-t border-slate-100 px-3 pb-2 pt-2.5 text-xs leading-relaxed text-slate-500">{ta("exportAnswersEvidenceHint")}</p>
      </MenuItems>
    </Menu>
  );
}
