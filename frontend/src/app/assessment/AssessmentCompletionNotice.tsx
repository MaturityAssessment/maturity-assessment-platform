import { cn } from "@/lib/utils";
import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import {
  getAssessmentCompletionIssueLabel,
  type AssessmentCompletionIssues,
} from "./assessmentFlowUtils";

export default function AssessmentCompletionNotice({
  issues,
  modules,
  className,
}: {
  issues: AssessmentCompletionIssues;
  modules?: { name: string; href: string }[];
  className?: string;
}) {
  const ta = useTranslations("assessment");
  const label = getAssessmentCompletionIssueLabel(ta, issues);
  if (!label) return null;

  return (
    <span className={cn("flex min-w-0 items-start gap-1.5 text-xs font-medium leading-5 text-amber-700", className)}>
      <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className={modules ? "block truncate" : undefined} title={modules ? label : undefined}>{label}</span>
        {modules && modules.length > 0 && (
          <span className="flex min-w-0 items-center gap-1.5">
            <Link href={modules[0].href} title={modules[0].name}
              className="min-w-0 truncate rounded underline underline-offset-2 hover:text-amber-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700">
              {modules[0].name}
            </Link>
            {modules.length > 1 && <span className="shrink-0" title={modules.slice(1).map(module => module.name).join(", ")}>{ta("moreWarningModules", { count: modules.length - 1 })}</span>}
          </span>
        )}
      </span>
    </span>
  );
}
