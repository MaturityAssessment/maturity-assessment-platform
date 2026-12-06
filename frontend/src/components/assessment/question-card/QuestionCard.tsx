"use client";

import { cn } from "@/lib/utils";
import { cva } from "class-variance-authority";
import {
  Bot,
  Check,
  Flag,
  Lightbulb,
  LockKeyhole,
  PencilLine,
  RotateCcw,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type ReactNode } from "react";
import type {
  QuestionCardFeedbackModel,
  QuestionCardFeedbackTone,
  QuestionCardProps,
  QuestionCardStatus,
} from "./types";

const cardVariants = cva(
  "group overflow-hidden rounded-xl border bg-white shadow-sm transition-[border-color,box-shadow] duration-200 focus-within:border-portal-200 focus-within:shadow-[0_0_0_3px_rgb(var(--portal-50))]",
  {
    variants: {
      status: {
        unanswered: "border-slate-200",
        complete: "border-slate-200",
        disabled: "border-slate-200 bg-slate-50/80 opacity-70",
        accepted:
          "border-emerald-300 bg-emerald-50/20 shadow-emerald-950/[0.04]",
        flagged:
          "border-orange-300 bg-orange-50/20 shadow-orange-950/[0.04]",
        "flagged-updated":
          "border-orange-300 bg-orange-50/20 shadow-orange-950/[0.04]",
        adjusted:
          "border-cyan-300 bg-cyan-50/20 shadow-cyan-950/[0.04]",
      },
    },
    defaultVariants: { status: "unanswered" },
  }
);

const indicatorVariants = cva(
  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[13px] font-bold tabular-nums transition-colors",
  {
    variants: {
      status: {
        unanswered: "border-[1.5px] border-slate-300 bg-white text-slate-600",
        complete: "border-transparent bg-emerald-100 text-emerald-600",
        disabled: "border-slate-200 bg-slate-50 text-slate-400",
        accepted: "border-emerald-300 bg-emerald-100 text-emerald-700",
        flagged: "border-orange-300 bg-orange-100 text-orange-700",
        "flagged-updated":
          "border-emerald-300 bg-emerald-100 text-emerald-700",
        adjusted: "border-cyan-300 bg-cyan-100 text-cyan-700",
      },
    },
    defaultVariants: { status: "unanswered" },
  }
);

const feedbackContainerVariants = cva("mt-4 rounded-xl border px-3.5 py-3", {
  variants: {
    tone: {
      accepted: "border-emerald-200 bg-emerald-50",
      flagged: "border-orange-200 bg-orange-50",
      updated: "border-emerald-200 bg-emerald-50",
      adjusted: "border-cyan-200 bg-cyan-50",
    },
  },
});

const feedbackTextVariants = cva("text-xs", {
  variants: {
    tone: {
      accepted: "text-emerald-800",
      flagged: "text-orange-800",
      updated: "text-emerald-800",
      adjusted: "text-cyan-800",
    },
  },
});

export function QuestionCard({
  title,
  instruction,
  status,
  number,
  required = false,
  complete = status === "complete",
  interactionDisabled = false,
  disabledMessage,
  guidance,
  feedback,
  headerActions,
  responseDetails,
  footer,
  actions,
  onAskAssistant,
  onClear,
  anchors,
  children,
}: QuestionCardProps) {
  const ta = useTranslations("assessment");
  const assistant = useTranslations("assistant");
  const guidanceId = useId();
  const [guidanceOpen, setGuidanceOpen] = useState(false);
  const disabled = status === "disabled";
  // Review markers remain visible when a dependency disables the answer.
  const indicatorStatus = disabled && feedback
    ? ({
        accepted: "accepted",
        flagged: "flagged",
        updated: "flagged-updated",
        adjusted: "adjusted",
      } as const)[feedback.tone]
    : status;

  const answered = complete && !disabled;
  const showNumber = number !== undefined && !answered && (indicatorStatus === "unanswered" || indicatorStatus === "complete");
  const hasActions = Boolean(guidance || actions || onAskAssistant || onClear);

  return (
    <article
      data-help-tour={anchors?.root || undefined}
      className={cardVariants({ status })}
    >
      <div className="px-4 pb-2 pt-4 sm:px-[22px] sm:pb-3 sm:pt-5">
        <div className="flex items-start gap-3 sm:gap-3.5">
          <div className={indicatorVariants({ status: indicatorStatus })}
            role={answered || showNumber ? "img" : undefined}
            aria-label={answered ? ta("workspace.answeredMarker") : showNumber ? ta("workspace.questionMarker", { number }) : undefined}
            aria-hidden={answered || showNumber ? undefined : true}>
            {showNumber ? number : <StatusIcon status={indicatorStatus} complete={answered} />}
          </div>
          <div className="min-w-0 flex-1">
            <div data-help-tour={anchors?.requirements || undefined}>
              <div className="flex items-start gap-2.5">
                <h3
                  className={cn(
                    "mt-0.5 min-w-0 flex-1 whitespace-pre-wrap text-[15px] font-semibold leading-snug sm:text-base",
                    disabled ? "text-slate-500" : "text-slate-950"
                  )}
                >
                  {title}
                </h3>
                {!required && !disabled && (
                  <span className="mt-0.5 shrink-0 whitespace-nowrap rounded-full border border-slate-200 px-2 py-px text-xs font-semibold text-slate-600">
                    {ta("workspace.optional")}
                  </span>
                )}
                {headerActions && (
                  <div className="flex shrink-0 flex-wrap items-center gap-1">{headerActions}</div>
                )}
              </div>
              {instruction && <p className="mt-1 text-[13px] text-slate-500">{instruction}</p>}
            </div>
            {disabledMessage && (
              <p className="mt-2 text-xs leading-5 text-slate-500">
                {disabledMessage}
              </p>
            )}
            {feedback && <QuestionCardFeedback feedback={feedback} />}
            {guidance && guidanceOpen && (
              <div id={guidanceId} className="mt-3.5 flex gap-2.5 rounded-[10px] border border-amber-200 bg-amber-50 px-3.5 py-3">
                <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[13px] font-bold text-amber-900">{ta("workspace.howToAnswer")}</p>
                  <div className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-6 text-amber-950">{guidance}</div>
                </div>
              </div>
            )}
            <fieldset
              disabled={interactionDisabled}
              className="mt-3.5 disabled:pointer-events-none"
            >
              {children}
            </fieldset>
            {responseDetails}
            {hasActions && (
              <div data-help-tour={anchors?.actions || undefined} className="-ml-2 mt-3 flex flex-wrap items-center gap-0.5">
                {guidance && (
                  <QuietAction icon={Lightbulb} onClick={() => setGuidanceOpen(open => !open)} anchor={anchors?.guidance}
                    expanded={guidanceOpen} controls={guidanceOpen ? guidanceId : undefined}>
                    {ta("workspace.howToAnswer")}
                  </QuietAction>
                )}
                {actions}
                {onAskAssistant && (
                  <QuietAction icon={Bot} onClick={onAskAssistant} label={assistant("askAboutItem")}>
                    {assistant("ask")}
                  </QuietAction>
                )}
                <span className="flex-1" />
                {onClear && (
                  <QuietAction icon={RotateCcw} onClick={onClear} muted>
                    {ta("clearAnswer")}
                  </QuietAction>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      {footer}
    </article>
  );
}

/** A low-key text action under a question, such as How to answer or Add evidence. */
export function QuietAction({ icon: Icon, onClick, label, muted = false, expanded, controls, anchor, children }: {
  icon: LucideIcon;
  onClick: () => void;
  label?: string;
  muted?: boolean;
  expanded?: boolean;
  controls?: string;
  anchor?: string;
  children: ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} aria-label={label} aria-expanded={expanded} aria-controls={controls}
      data-help-tour={anchor || undefined}
      className={cn("inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-[13px] font-semibold transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400",
        muted ? "text-slate-500 hover:text-slate-700" : "text-slate-600 hover:text-slate-900",
        expanded && "bg-amber-50 text-amber-900 hover:bg-amber-100")}>
      <Icon className="size-[15px]" aria-hidden="true" />
      {children}
    </button>
  );
}

function QuestionCardFeedback({
  feedback,
}: {
  feedback: QuestionCardFeedbackModel;
}) {
  const ta = useTranslations("assessment");
  const Icon = getFeedbackIcon(feedback.tone);

  return (
    <div className={feedbackContainerVariants({ tone: feedback.tone })}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={cn(
            feedbackTextVariants({ tone: feedback.tone }),
            "inline-flex items-center gap-1.5 font-bold"
          )}
        >
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          {feedback.title}
        </span>

        {feedback.readOnly && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
            <LockKeyhole className="h-3 w-3" aria-hidden="true" /> {ta("readOnly")} </span>
        )}
        {feedback.result && (
          <span
            className={cn(
              feedbackTextVariants({ tone: feedback.tone }),
              "text-[11px] font-semibold"
            )}
          >
            {feedback.result}
          </span>
        )}
      </div>

      {feedback.note && (
        <p
          className={cn(
            feedbackTextVariants({ tone: feedback.tone }),
            "mt-2 whitespace-pre-wrap leading-5",
            feedback.tone === "flagged" && "text-orange-900",
            feedback.tone === "adjusted" && "text-cyan-900"
          )}
        >
          {feedback.note}
        </p>
      )}
      {feedback.prompt && (
        <p className="mt-2 text-[11px] font-semibold text-orange-700">
          {feedback.prompt}
        </p>
      )}
    </div>
  );
}

function StatusIcon({
  status,
  complete,
}: {
  status: QuestionCardStatus;
  complete: boolean;
}) {
  if (status === "accepted") return <LockKeyhole className="h-3.5 w-3.5" />;
  if (status === "flagged") return <Flag className="h-3.5 w-3.5" />;
  if (status === "adjusted") return <PencilLine className="h-3.5 w-3.5" />;
  if (complete && status !== "disabled") {
    return <Check className="h-4 w-4" strokeWidth={2.5} />;
  }
  return <span className="h-1.5 w-1.5 rounded-full bg-current" />;
}

function getFeedbackIcon(tone: QuestionCardFeedbackTone) {
  if (tone === "accepted") return LockKeyhole;
  if (tone === "flagged" || tone === "updated") return Flag;
  return PencilLine;
}
