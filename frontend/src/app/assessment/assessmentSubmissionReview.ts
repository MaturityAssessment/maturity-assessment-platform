import type { AssessmentResponse, MaturityModel } from "@/api/types";
import { hydrateEvidenceByField } from "./assessmentEvidence.ts";
import { getPracticeCompletionIssues } from "./assessmentFlowUtils.ts";
import { getModulePrerequisiteStates } from "./assessmentModulePrerequisites.ts";
import { hydrateQuestionResponses } from "./assessmentQuestionResponses.ts";
import { getPracticeReviewCounts } from "./assessmentReviewFeedback.ts";
import { buildPracticeSteps } from "./assessmentRoutes.ts";

/** Review is built exclusively from the persisted snapshot, independently of live editing state. */
export function buildSubmissionReview(model: MaturityModel, assessment: AssessmentResponse) {
  const steps = buildPracticeSteps(model);
  const formData = hydrateQuestionResponses(assessment.questionEvaluations);
  const evidenceFiles = hydrateEvidenceByField(assessment.evidence, steps);
  const respondentUpdatedResponseKeys = new Set(Object.values(assessment.questionEvaluations ?? {})
    .filter(answer => answer.respondentUpdated).map(answer => answer.responseKey));
  const prerequisites = getModulePrerequisiteStates(model, steps, formData, evidenceFiles);
  const blockers = steps.flatMap(step => {
    const issues = getPracticeCompletionIssues(step, formData, evidenceFiles);
    const outstanding = assessment.status === "CHANGES_REQUESTED"
      ? getPracticeReviewCounts(step, assessment.questionEvaluations, respondentUpdatedResponseKeys).outstandingFlaggedCount : 0;
    const locked = Boolean(prerequisites.get(step.module)?.locked);
    return issues.missingRequiredAnswerCount || issues.invalidAnswerCount || issues.missingEvidenceCount || outstanding || locked
      ? [{ step, issues, outstanding, locked }] : [];
  });
  return { steps, formData, evidenceFiles, respondentUpdatedResponseKeys, blockers, ready: steps.length > 0 && blockers.length === 0 };
}
