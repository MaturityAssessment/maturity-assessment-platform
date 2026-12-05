import { workbookIssueMessage, workbookWarningMessage } from "../model/editorImport";
import { useTranslations } from "next-intl";
import { Notice } from "@/components";
import type { EditorNotice } from "../model/editorTypes";

export default function EditorNoticeView({ notice, onDismiss }: { notice: EditorNotice; onDismiss: () => void }) {
  const t = useTranslations("editor");
  const location = (issue: import("@/api/types").WorkbookImportIssue) => issue.cell ? `${issue.sheet || t("workbook")}!${issue.cell}` : issue.row ? t("workbookRow", { sheet: issue.sheet || t("workbook"), row: issue.row }) : issue.sheet || t("workbook");
  const message = [notice.messageKey ? t(notice.messageKey, notice.messageValues) : notice.message,
    ...(notice.warningDetails ?? []).map(issue => `${location(issue)}: ${workbookWarningMessage(issue, t)}`),
    ...(notice.versionImport ? [t("versionImportWarning")] : [])].join(" ");
  return (
    <div className="mb-5">
      <Notice type={notice.type} message={message} onDismiss={onDismiss} durationMs={notice.type === "error" ? null : undefined} />
      {Boolean(notice.details?.length) && (
        <div role="alert" className="max-h-96 overflow-auto rounded-lg border border-red-200 bg-white">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t("workbookErrors")}</caption>
            <thead className="bg-red-50 text-red-900"><tr>
              <th className="px-4 py-3">{t("workbookLocation")}</th><th className="px-4 py-3">{t("workbookFieldValue")}</th><th className="px-4 py-3">{t("workbookRemedy")}</th>
            </tr></thead>
            <tbody className="divide-y divide-red-100">{notice.details!.map((issue, index) => (
              <tr key={index} className="align-top">
                <td className="whitespace-nowrap px-4 py-3 font-medium">{location(issue)}</td>
                <td className="max-w-xs break-words px-4 py-3"><span className="block font-medium">{issue.field}</span><code className="whitespace-pre-wrap">{issue.value || t("emptyValue")}</code></td>
                <td className="px-4 py-3">{workbookIssueMessage(issue, t)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
