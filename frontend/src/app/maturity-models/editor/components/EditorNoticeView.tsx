import { useTranslations } from "next-intl";
import { Notice } from "@/components";
import type { EditorNotice } from "../model/editorTypes";

export default function EditorNoticeView({ notice, onDismiss }: { notice: EditorNotice; onDismiss: () => void }) {
  const t = useTranslations("editor");
  return (
    <div className="mb-5">
      <Notice type={notice.type} message={notice.messageKey ? t(notice.messageKey, notice.messageValues) : notice.message} onDismiss={onDismiss} durationMs={notice.type === "error" ? null : undefined} />
      {Boolean(notice.details?.length) && (
        <div role="alert" className="max-h-96 overflow-auto rounded-lg border border-red-200 bg-white">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Workbook import errors</caption>
            <thead className="bg-red-50 text-red-900"><tr>
              <th className="px-4 py-3">Location</th><th className="px-4 py-3">Field / value</th><th className="px-4 py-3">How to fix</th>
            </tr></thead>
            <tbody className="divide-y divide-red-100">{notice.details!.map((issue, index) => (
              <tr key={index} className="align-top">
                <td className="whitespace-nowrap px-4 py-3 font-medium">{issue.sheet || "Workbook"}{issue.cell ? `!${issue.cell}` : issue.row ? `, row ${issue.row}` : ""}</td>
                <td className="max-w-xs break-words px-4 py-3"><span className="block font-medium">{issue.field}</span><code className="whitespace-pre-wrap">{issue.value || "(empty)"}</code></td>
                <td className="px-4 py-3">{issue.message}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
