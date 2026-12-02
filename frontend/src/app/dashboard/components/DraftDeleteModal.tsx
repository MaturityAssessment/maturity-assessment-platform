"use client";

import { useTranslations } from "next-intl";
import type { AssessmentResponse } from "@/api/types";
import { Button, Modal } from "@/components";
import {
  getAssessmentName,
  getAssessmentVersion,
  type ModelDetails,
} from "../dashboardAssessments";

export default function DraftDeleteModal({
  draft,
  modelDetails,
  deletingDraftId,
  error,
  onClose,
  onConfirm,
}: {
  draft: AssessmentResponse | null;
  modelDetails: ModelDetails;
  deletingDraftId: number | null;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const t = useTranslations();
  return (
    <Modal
      isOpen={draft !== null}
      onClose={onClose}
      title={t("dashboard.deleteDraftTitle")}
      maxWidth="md"
      closeButtonDisabled={deletingDraftId !== null}
      footer={
        <div className="flex justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={deletingDraftId !== null}
          >
            {t("common.actions.cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={onConfirm}
            disabled={deletingDraftId !== null}
          >
            {deletingDraftId !== null ? t("common.actions.deleting") : t("dashboard.deleteDraft")}
          </Button>
        </div>
      }
    >
      <div className="space-y-3 text-sm leading-6 text-slate-700">
        <p>{t.rich("dashboard.deleteDraftDescription", {
          name: (draft ? getAssessmentName(draft, modelDetails, t) : t("dashboard.thisModel")) +
            (draft && getAssessmentVersion(draft, modelDetails) != null ? ` (v${getAssessmentVersion(draft, modelDetails)})` : ""),
          model: chunks => <span className="font-semibold">{chunks}</span>,
        })}</p>
        {error && (
          <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 font-medium text-red-700">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
