"use client";

import Tippy from "@tippyjs/react";
import { useTranslations } from "next-intl";
import type { QuestionLastEditor } from "@/api/types";
import { initials } from "./assessmentTeam";

export default function QuestionLastEditorBadge({ editor }: { editor: QuestionLastEditor }) {
  const ta = useTranslations("assessment");
  const name = editor.name.trim();
  if (!name) return null;
  const label = ta("workspace.lastEditedBy", { name });
  return (
    <Tippy content={label} delay={[150, 0]} maxWidth={280}>
      <span tabIndex={0} role="img" aria-label={label}
        className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-portal-100 text-[11px] font-bold text-portal-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400 focus-visible:ring-offset-2">
        {initials({ name, email: name })}
      </span>
    </Tippy>
  );
}
