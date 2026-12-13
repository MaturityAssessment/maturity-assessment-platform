import { useFormatter } from "next-intl";

import type { AssessmentElementResult } from "@/api/types";
import { useTranslations } from "next-intl";

export default function AssessmentCompletionResults({ elements }: {
  elements?: AssessmentElementResult[] | null;
}) {
  const format = useFormatter();
  const ta = useTranslations("assessment");
  const aggregates = elements?.filter(element => element.elementType !== "question") ?? [];
  const notices = elements?.filter(element => element.state === "withheld" || element.state === "flagForReview") ?? [];
  if (!aggregates.length && !notices.length) return null;
  return <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 sm:p-6" aria-label={ta("completionHeading")}>
    {notices.length > 0 && <ul aria-label={ta("calculationNotices")} className="mb-4 space-y-2 text-sm text-amber-800">
      {notices.map((element, index) => <li key={index}>
        <span className="font-medium">{element.name}</span>{" · "}
        {element.state === "withheld" ? ta("withheld") : ta("flagForReview")}
      </li>)}
    </ul>}
    {aggregates.length > 0 && <details>
    <summary className="cursor-pointer font-bold text-slate-950">{ta("completionHeading")}</summary>
    <p className="mt-1 text-sm leading-6 text-slate-500">{ta("completionHelp")}</p>
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 text-xs text-slate-500"><tr>
          <th scope="col" className="px-3 py-3">{ta("element")}</th>
          <th scope="col" className="px-3 py-3">{ta("state")}</th>
          <th scope="col" className="px-3 py-3 text-right">{ta("includedCount")}</th>
          <th scope="col" className="px-3 py-3 text-right">{ta("coverage")}</th>
        </tr></thead>
        <tbody>{aggregates.map((element, index) => <tr key={index} className="border-b border-slate-100 last:border-0">
          <th scope="row" className="px-3 py-3 font-medium text-slate-900">
            <span className="block">{element.name}</span>
            <span className="text-xs font-normal capitalize text-slate-500">{ta(element.elementType === "global" ? "overall" : element.elementType)} · {[element.dimensionId, element.moduleCode, element.practiceCode].filter(Boolean).join(" / ") || ta("overall")}</span>
          </th>
          <td className="px-3 py-3"><span className={element.state === "withheld" ? "font-medium text-amber-700" : "text-slate-600"}>{element.state === "withheld" ? ta("withheld") : element.state === "flagForReview" ? ta("flagForReview") : ta("computed")}</span></td>
          <td className="px-3 py-3 text-right tabular-nums">{format.number(element.includedCount / 100, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
          <td className="px-3 py-3 text-right tabular-nums">{format.number(element.coverage / 100, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
        </tr>)}</tbody>
      </table>
    </div>
    </details>}
  </section>;
}
