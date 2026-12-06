import type { ReactNode } from "react";
import type { NotApplicableAnswer } from "@/api/types";

export type QuestionResponseValue =
  | string
  | number
  | number[]
  | NotApplicableAnswer
  | undefined;

export type QuestionCardStatus =
  | "unanswered"
  | "complete"
  | "disabled"
  | "accepted"
  | "flagged"
  | "flagged-updated"
  | "adjusted";

export type QuestionCardFeedbackTone =
  | "accepted"
  | "flagged"
  | "updated"
  | "adjusted";

export interface QuestionCardFeedbackModel {
  tone: QuestionCardFeedbackTone;
  title: string;
  note?: string;
  result?: string;
  readOnly?: boolean;
  prompt?: string;
}

export interface QuestionCardAnchors {
  root?: string;
  requirements?: string;
  actions?: string;
  guidance?: string;
}

export interface QuestionCardProps {
  title: string;
  instruction: string;
  status: QuestionCardStatus;
  /** Position in the practice, shown until the question is answered. */
  number?: number;
  required?: boolean;
  complete?: boolean;
  interactionDisabled?: boolean;
  disabledMessage?: string;
  guidance?: ReactNode;
  feedback?: QuestionCardFeedbackModel;
  headerActions?: React.ReactNode;
  responseDetails?: React.ReactNode;
  footer?: React.ReactNode;
  /** More quiet actions for the row under the answer, such as Add evidence. */
  actions?: ReactNode;
  onAskAssistant?: () => void;
  onClear?: () => void;
  anchors?: QuestionCardAnchors;
  children: ReactNode;
}

export interface QuestionInputProps<T extends QuestionResponseValue> {
  value: T;
  disabled?: boolean;
  name?: string;
  onChange: (value: T) => void;
}

export interface QuestionChoiceOption {
  label: string;
  value: number;
}
