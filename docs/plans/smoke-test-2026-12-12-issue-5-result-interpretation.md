# Smoke-test finding 5: calculated results and assessor guidance

Date: 2026-12-13. Status: agreed presentation changes implemented and verified locally.
See the [implementation and verification follow-up](../smoke-test-2026-12-12/issue-5/README.md).
The investigation below records the original behaviour and agreed scope.

## Recommendation

Address finding 5 as a results-presentation issue. Automatic scoring produces
calculated scores and model-defined maturity levels. Interpreting answers,
evidence and results, recommending improvements and proposing a roadmap remain
the assessor's work. Automatic assessments finish successfully without that
input; their results must not imply that an assessor reviewed them or failed to
provide something expected.

Remove those misleading claims and empty assessor sections. Do not introduce
automatic feedback, roadmap generation, an extra review stage, or a prominent
message about missing guidance. Separate the remaining readability observations
from an expectation that the platform should decide what the organization ought
to improve.

## Context and verified causes

The [12 December smoke test](../smoke-test-2026-12-12/README.md) used model 894,
an automatically evaluated model, for assessments 560–562 in campaign 864.
Assessor review was outside the test's scope. Finding 5 combined empty reviewer
guidance, a single suggested improvement dimension, technical completion
percentages, unexplained ties and confusing answer/result scales.

Findings 1–2 have already corrected numeric aggregation and item-distribution
charts. Finding 3 now explains automatic versus manual submission outcomes.
Those fixes do not close finding 5: the completed-results presentation still
uses the same assessor-oriented wording for both workflows.

| Verified observation | Source and implication |
| --- | --- |
| Automatic submission goes directly to `COMPLETED`; manual submission goes to `PENDING_REVIEW`. | `submitAssessment` in [AssessmentService.java](../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/services/AssessmentService.java). Completion is a lifecycle state, not evidence of human review. |
| Automatic submission calculates initial question scores without assigning reviewer classifications. | `synchronizeQuestionResponses` in the same service. Null review status is expected in this workflow. |
| The results header says “Revisão final” in Portuguese. Recommendations and item-note panels render unconditionally. | [AssessmentResultsTab.tsx](../../frontend/src/app/assessment/AssessmentResultsTab.tsx) and [Portuguese messages](../../frontend/messages/pt-PT.json). The empty message says “O revisor não acrescentou recomendações finais para esta avaliação.” |
| The “Best improvement focus” card chooses one minimum `averageScore`, retaining the first dimension on a tie. | `focusDimension` in `AssessmentResultsTab.tsx` and [assessmentResults.ts](../../frontend/src/app/assessment/assessmentResults.ts). It compares rounded display scores; it has no assessor judgement or prioritization logic. |
| Exports lose the evaluation mode. PDF always includes an evaluator-recommendations section; XLSX always includes its row. Answers use “Final review score” and null review statuses become “Not reviewed.” | [assessmentResultsExport.ts](../../frontend/src/app/assessment/assessmentResultsExport.ts) and [assessmentResultsExportClient.tsx](../../frontend/src/app/assessment/assessmentResultsExportClient.tsx). Fixing only the page would leave the same misleading interpretation in downloaded reports. |
| The completion table displays state, included count and coverage, but no practice scores. | [AssessmentCompletionResults.tsx](../../frontend/src/app/assessment/AssessmentCompletionResults.tsx). Its 100% values concern calculation participation/completion, not maturity, effectiveness or a positive evidence review. |
| Manual review already has final remarks and question notes. | [EvaluationPanel.tsx](../../frontend/src/app/assessment/evaluation/EvaluationPanel.tsx), `evaluatorInsight` and `reviewerNote`. The existing remarks field supports assessor conclusions and recommendations; this finding does not justify a new roadmap workflow. |

There is also assessor-initiated local-agent drafting in the manual-review
tooling. [LocalAgentEvaluationService.java](../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/services/LocalAgentEvaluationService.java)
requires a pending review and rejects automatic models. This is separate from
automatic result calculation and does not provide feedback for the smoke-test
assessments. It does not change the proposed responsibility for assessor guidance.

## Agreed scope

### A. Correct the claims in results and exports

1. Use a neutral final-results label: **“Resultados da avaliação” / “Assessment
   results.”** If evaluation mode is displayed in ordinary metadata, use
   **“Cálculo automático” / “Automatic calculation.”** Keep the assessment final;
   do not describe it as preliminary or awaiting review.
2. Omit the recommendations and reviewer-note sections for automatic assessments
   with no assessor content. Do not replace them with “no assessor,” “feedback
   unavailable,” a warning, or a request to obtain a review. For manual results,
   show the actual recorded remarks and notes; empty optional fields need no
   prominent placeholder. Notes alone must remain visible even without final
   remarks, and final remarks must remain visible without notes.
3. Give PDF and XLSX the same semantics. Carry evaluation mode from the model
   version used by the assessment into export data. Automatic scores are
   **“Calculated score,”** without reviewer recommendations or an unfinished
   “Not reviewed” status. Omit inapplicable review fields; if a stable tabular
   schema requires them, use **“Not applicable”** for review status. Keep real
   reviewer classifications and notes for reviewed assessments.
4. Decide presentation from the assessment's model version and actual recorded
   content, never from `COMPLETED`, viewer role or the absence of final remarks
   alone. The results component already receives the model. Follow the existing
   `autoEvaluated !== false` convention for supported legacy defaults; do not
   introduce a new backend lifecycle or database migration for this change.
   Any unexpected historical assessor content on an automatic model needs an
   explicit preservation rule rather than being silently discarded.

### B. Describe scores without making recommendations

Replace **“Principal área de melhoria” / “Best improvement focus”** with a
descriptive label such as **“Dimensão com menor pontuação” / “Lowest scoring
dimension.”** Compare underlying normalized scores, report all true minimum
ties, and expose enough precision to explain apparent ties caused by rounding.
Model order must not become an implied improvement priority.

This is a factual summary. A low score alone does not determine urgency,
organizational risk, implementation cost or the order of a roadmap. Those
decisions require the assessor's interpretation of the submitted material.

### C. Track readability separately

- Put the full completion/coverage table under an expandable **“Detalhes do
  cálculo” / “Calculation details.”** Explain that completion percentages are
  not maturity scores. Keep withheld results and calculation flags visible in
  the main results view even when full diagnostics are collapsed. A calculation
  flag does not by itself establish that an assessor is assigned or a correction
  round is pending.
- Explain answer scores and maturity levels briefly and using the model's actual
  configuration. In model 894, “1 – Initial” is an answer option worth 0.25;
  “Initial” is also a maturity-level name. The 1–5 display projection is
  `1 + 4 × normalized score`; the awarded level follows its mapping separately.
  Do not suggest that the platform simply adds one to every answer or that this
  model-specific scale applies to every model.
- A future practice-results drill-down could show recorded answers, evidence and
  authoritative practice scores as material for interpretation. A new “weak
  practices” list, generated advice or ranked roadmap is not required to resolve
  the misleading assessor claims. Avoid expanding this fix into a results redesign.

## Verification of the investigation

Read the current submission, review, results, translation and export paths, plus
the [sanitized original inputs and independently calculated expected results](../scoring-correctness/reference-cases.md).
A read-only Node probe invoked the current `buildAssessmentResultMetrics` and
`buildAssessmentResultsExportData` with all three sanitized assessments and their
corrected expected snapshots. It reproduced the card's selection expression:

| Assessment | Rounded dimension scores | Current selected “focus” | Lowest underlying dimension(s) |
| --- | --- | --- | --- |
| 560 / Norte | 4.3, 4.2, 4.3 | Protection | Protection |
| 561 / Sul | 2.3, 1.8, 1.8 | Protection | Response and recovery |
| 562 / Centro | 2.8, 3.7, 2.8 | Governance and risk | Governance and risk; Response and recovery |

For Sul, Protection is `5/24` normalized (projected `11/6`); Response and
recovery is `3/16` (projected `7/4`). Both display 1.8, but the latter is lower.
Centro has a true tie: both minimum dimensions are `7/16` normalized.

The probe also confirmed zero reviewer notes, empty final remarks, 15 exported
answers marked “Not reviewed” per assessment, and identical export-data objects
when only the model's automatic/manual flag was changed. That confirms the export
builder currently drops the distinction.

These are source and fixture checks, not a new browser smoke test or a query of
the application database. Application code and stored assessments were unchanged.

## Acceptance criteria for implementation

- All three automatic smoke-test assessments remain completed with their
  corrected scores, levels, answers and evidence preserved.
- Results, PDF and XLSX imply neither an assessor review nor missing expected
  assessor work. No automatic-feedback or roadmap generator is added.
- Manual assessments with remarks, notes only, both, or neither render correctly;
  automatic and manual modes are not inferred from the presence of feedback.
- The descriptive lowest-score summary selects Sul's actual minimum and shows
  both of Centro's tied minima. Comparison uses underlying scores, not rounded
  display values; unavailable/withheld results are not treated as zero.
- Portuguese and English labels agree. Focused rendering/export checks cover
  automatic and manual results; a browser check verifies the original automatic
  examples and a manual example with recorded assessor guidance.

Finding 5 is closed for the agreed presentation scope by the linked implementation
and verification follow-up. Automatic feedback and roadmap generation remain
outside its scope. A future practice-results drill-down is independent work, not
a requirement for resolving this finding.
