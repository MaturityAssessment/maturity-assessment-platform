# Unified organization assessment workflow

Status: ready for implementation after [01](01-data-ownership-and-access.md), using [00](00-shared-contracts.md). Covers roadmap P2. [03](03-module-collaboration.md) supplies module eligibility; [05](05-organization-campaigns.md) supplies campaign availability and archives.

## Result

An organization admin starts a named assessment in the active version of a model. Every entry point opens that exact organization-owned assessment using one practice-save engine. Members and accepted external collaborators contribute according to the current access/mode; only host organization admins manage metadata and submit.

Remove individual creation, one-draft-per-user behavior, “Just me / My team,” and conversion-to-shared UI. Preserve assessment identity, saved work, lifecycle, evidence, scores, profiling, evaluation and bookmarked links.

## Proposed API contract

| Route | Request/result | Authority |
| --- | --- | --- |
| `POST /api/v1/assessments/organization` | `{maturityModelId, name, context?, operationKey}` → canonical `AssessmentResponse` | Active own-organization admin; exact model version must currently be active |
| `GET /api/v1/assessments/visible` | Accessible assessments once per ID; current permissions and availability | Current data access; existing read/evaluator boundaries apply |
| Existing exact assessment detail | Canonical response including organization owner and creator snapshot | Composed read policy |
| `PUT /api/v1/assessments/{id}/details` | Existing metadata payload/revision → canonical response | Host admin in editable lifecycle |
| `POST /api/v1/assessments/{id}/submit` | Existing `{acknowledgeActiveEditors, acknowledgeMissingProfile}` JSON → canonical response | Host admin; normal validation/correction rules |
| Existing practice lease/save routes | Keep practice-scoped multipart payload, lease token and revision | Current module eligibility plus valid lease |

The new create endpoint takes no organization ID or campaign ID; ownership derives from the actor. Campaign assessments are created/restored only through campaign acceptance. Treat unknown forbidden ownership fields as invalid input, not a way to select another host.

`POST /shared`, `PUT /{id}/shared-details`, and `POST /{id}/shared-submit` may delegate to the canonical service during the compatibility window, with identical new authority and validation. Retire `/convert-to-shared` and personal multipart/full-snapshot draft/submit/reset/ensure-by-model writes at cutover. A retired route returns `410 INDIVIDUAL_ASSESSMENTS_REMOVED`; it does not save a partial client snapshot or silently create a new assessment.

Keep old exact-ID GET links and redirects. A model-only legacy URL with several accessible instances opens the assessment picker; it must not choose someone else's/latest draft or create one as a side effect of reading.

## Name and model contract

Direct names are required, trimmed, at most 255 characters, and unique case-insensitively within the organization across direct assessment history. Campaign assessments are exempt. Use the same rule for create and rename. A frontend availability check is optional convenience; the database is the final conflict check.

After the C1 backfill, enforce:

```sql
CREATE UNIQUE INDEX assessments_direct_org_name
  ON assessments (assessed_organization_id, lower(btrim(name)))
  WHERE campaign_id IS NULL;
```

Also enforce nonblank names for non-campaign rows and drop the old `ux_assessments_user_model_draft`. Do not add a replacement model/version draft limit. Translate only the specific name-uniqueness violation to `409 ASSESSMENT_NAME_EXISTS`; do not mask unrelated constraint failures.

Lock/recheck the selected model's active state during creation. If deactivation wins the race, return a model-not-active validation conflict and keep the form. Subsequent model activation/deactivation never changes an existing assessment's pinned version.

For legacy direct names, retain a valid unique name where possible. Process assessment IDs in ascending order; generate missing names from model display name plus assessment ID; suffix duplicate names with ` (assessment #ID)`, truncating the base to fit 255 characters. Check generated names against all reserved names and use a deterministic additional suffix if necessary. Produce a naming map. Do not recalculate scores or reference dates during naming.

## Backend work packages

- [ ] **ASM-01 Canonical creation.** Refactor `SharedAssessmentService.create` into a common organization workflow service or clearly named facade. Derive host from the current actor, validate active version/name, persist creator snapshots and defaults, record actual creator audit, and return exact ID/capabilities. Operation-key retries return the same created ID after current authorization is rechecked.
- [ ] **ASM-02 Canonical metadata/submission.** Reuse current metadata revision, missing-profile acknowledgement, active-editor warning, required-answer/evidence/prerequisite checks and correction behavior. Submission freezes only latest committed practice content and closes leases atomically.
- [ ] **ASM-03 One save engine.** Route every live organization assessment through practice leases and practice-scoped saves. Remove ownership/full-snapshot branches in `AssessmentService`, evidence adapters, campaign-response adapters, evaluation entry points and repository selectors. Preserve reviewer saves as their own authority.
- [ ] **ASM-04 Discovery and routes.** Use organization/grant discovery, deduplicate overlapping grants by assessment ID, map creator snapshots, and preserve campaign/assignment/assessment context through navigation. List/history reads have no creation side effects.
- [ ] **ASM-05 Retired endpoints.** Add coded retirement responses and compatibility delegates with the canonical checks. Remove creator-based direct-draft delete rights; this update does not add a new organization draft-deletion feature.
- [ ] **ASM-06 Backfill handoff.** Supply C1 name mapping, individual→organization engine conversion, old-index removal and archive-aware validation requirements to 07. 05 marks legacy individual campaigns as read-only before conversion.

Existing entry points: [SharedAssessmentService](../../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/services/SharedAssessmentService.java), [AssessmentController](../../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/controllers/AssessmentController.java), [SharedAssessmentController](../../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/controllers/SharedAssessmentController.java), assessment repository/service, evidence workflow service and campaign respondent service.

## Frontend work packages and design

- [ ] **ASM-07 One create dialog.** Adapt [NewAssessmentDialog](../../../frontend/src/app/dashboard/components/NewAssessmentDialog.tsx) and [StartTeamAssessmentDialog](../../../frontend/src/app/organization/components/StartTeamAssessmentDialog.tsx) to one shared form. Fields: read-only host organization, searchable active model/version selector, required name, existing optional context/profile controls. Submit has one meaning: create a fresh organization assessment.
- [ ] **ASM-08 Catalog and setup.** Replace `useModelAssessmentStart` personal draft lookup. An admin can deliberately open existing assessments or create another named instance. Members/pending-approval users browse without creation authority. `/assessment/setup` uses the common form or redirects to it with a selected model.
- [ ] **ASM-09 Workspace integration.** Remove conversion state, dual autosave selection, owner-only submission branches, and shared/personal UI labels from [AssessmentFlow](../../../frontend/src/app/assessment/AssessmentFlow.tsx). Keep one exact-ID loaded state. Integrate 03's `canEditModule` rather than reading assignment IDs directly.
- [ ] **ASM-10 Lists and supporting surfaces.** Update Dashboard hooks, organization overview/history, `/assessments`, old organization viewer redirect, top bar, evidence/results/export owner labels, evaluator identity, assistant context, navigation and tours. Show organization ownership and creator attribution separately where useful.

Creation layout:

```text
New assessment                 [close]
Organization: Example Org
Maturity model/version [select active model]
Assessment name        [required input]
Context                [optional existing control]
                  [Cancel] [Create assessment]
```

Retain form values on model-deactivation/name/network errors. Map name conflicts inline to the name field, focus the first invalid field, and prevent duplicate submits while preserving the operation key for a retry of the same request. Generate a new key after the user edits a failed request body.

Opening work shows current access and saved/editing state. A read-only viewer never acquires a lease. Navigating among several instances of one model keeps the selected assessment ID; a late response from a previous assessment cannot overwrite current state. Preserve unsaved local content if access or a lease is lost, but do not submit it through a retired endpoint.

Update `frontend/messages/en.json`, `pt-PT.json`, tours and related stories. Keep URLs with `draftId` working even though the assessment may no longer be a personal draft.

## Verification

Extend existing assessment lifecycle, shared integration, evidence workflow, assessment routes/autosave/dashboard/setup unit suites and `assessmentWorkspace.spec.ts`.

| Scenario | Expected evidence |
| --- | --- |
| Two simultaneous creates/renames to normalized-equivalent names | One succeeds; other gets specific 409; no duplicate row or overwritten content |
| Two distinct names, same org/model/version | Two IDs; both discoverable and independently editable |
| Campaign name equals direct name or another campaign name | No direct-name uniqueness failure |
| Current/old active version race | Creation rechecks activity; existing assessments keep original version |
| Non-admin, external collaborator, creator of an older assessment | Cannot create/manage/submit solely through those identities |
| Legacy full-snapshot save/reset/convert URL | Retirement error; no side effects |
| Existing answer/evidence/profile/feedback migration fixture | Same IDs and stored values after conversion; no scoring recomputation |
| Two exact-ID tabs plus overlapping grants | No draft substitution; revisions/leases isolate writes |
| Submission races a practice save | Linearized latest committed state; active sessions close; late save fails |

## Completion

All live assessment entry points use organization ownership and one editing engine; direct names are enforced; personal mutation routes cannot bypass it; frontend paths preserve exact identity and role boundaries. Hand off C1 constraints/backfill and test evidence to 07. Merge `AssessmentFlow` changes before 03 and 05 integrate their decorations.
