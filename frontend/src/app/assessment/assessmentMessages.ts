import type { useTranslations } from "next-intl";

export type AssessmentTranslator = ReturnType<typeof useTranslations<"assessment">>;
export type EvidenceTranslator = ReturnType<typeof useTranslations<"evidence">>;
