"use client";
import Tippy from "@tippyjs/react";
import { Info } from "lucide-react";
import type { ReactNode } from "react";

/** Contextual help for controls whose meaning needs more than a label. */
export function InfoTip({ label, content }: { label: string; content: ReactNode }) {
  return <Tippy content={<span className="text-sm font-normal normal-case tracking-normal">{content}</span>} delay={[150, 0]} maxWidth={280}>
    <button type="button" aria-label={label} className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300">
      <Info className="size-[15px]" aria-hidden="true" />
    </button>
  </Tippy>;
}
