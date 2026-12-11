# Maturity Assessment Platform - Core Features

This document describes the platform's current capabilities and user workflows. Start with the [Project Overview](./PROJECT_OVERVIEW.md) for purpose, user roles, architecture, and repository structure. Request formats and endpoint permissions are documented in the [API guide](./backend/docs/api/README.md).

## Table of Contents

- [Accounts and Access](#accounts-and-access)
- [Domain Management](#domain-management)
- [Maturity Model Management](#maturity-model-management)
- [Questionnaire Configuration](#questionnaire-configuration)
- [Assessment Execution](#assessment-execution)
- [Evidence Management](#evidence-management)
- [Evaluation and Corrections](#evaluation-and-corrections)
- [Assessment Campaigns](#assessment-campaigns)
- [Results and Reporting](#results-and-reporting)
- [Assistant Integrations](#assistant-integrations)
- [Related Documentation](#related-documentation)

## Accounts and Access

- Self-registration creates an account pending administrator approval.
- Approved users sign in with email and password. JWT access tokens and rotating refresh tokens support authenticated sessions.
- Users conduct assessments and manage their own campaigns. Curators also manage models and review assessments; administrators additionally manage users and approvals.
- Campaigns invite organizations. Current organization administrators decide participation; contributors use their authenticated organization/grant access.

See [authentication and users](./backend/docs/api/reference/authentication-and-users.md) and [administration](./backend/docs/api/reference/administration.md).

## Domain Management

Curators and administrators organize maturity models into named domains with descriptions, icons, and colors. The platform shows model availability by domain and supports changes to domain appearance. A domain can be deleted only when it contains no models.

See the [domain reference](./backend/docs/api/reference/domains.md).

## Maturity Model Management

- Browse a catalog of models and inspect their structure and version history.
- Create models through the guided editor or API, with a domain, maturity scale, and questionnaire hierarchy.
- Import an Excel (`.xlsx`) workbook into the editor for review before saving, and export existing models as workbooks.
- Preserve unfinished editor work in a browser-local draft and receive unsaved-change prompts.
- Define between 2 and 12 named maturity levels and configure automatic or manual evaluation.
- Define versioned target profiles in the Target profiles tab: single-choice profiling trees route to one profile or no profile, with percentage minima for selected dimensions/modules and an optional expected overall maturity level.
- Edit a model by creating a new inactive version, with a changelog and stable public codes for model items.
- Configure minimum coverage and minimum included count as percentages on practices, modules and dimensions. Failed minima withhold scores from parent aggregation; evaluation stores completion metrics and states at every visible element. See [gating calculations](docs/gating-rules.md).
- Add Any/Every/No rules over visible direct-child states. Rules can withhold an aggregate or flag it for review; flags retain normal scoring, and withholding always wins.
- Create AND-only conditional gating rules over selected direct children: compare normalized scores, states, aggregate completion percentages, or typed question answers. Full hierarchical code references support matching numeric fields on another child, with validation and safe editor reference updates.
- Toggle module visibility from its editor or outline actions. Hidden modules remain editable and are excluded from assessments and evaluation for that version.
- Set module prerequisites in the Relationships tab using earlier modules in the same dimension. Invalid reorders and visibility changes are blocked. Assessment modules stay locked until required prerequisite answers and evidence are complete; relocking preserves existing answers and evidence.
- Define co-requisites and mutually exclusive modules in the same dimension. Co-requisite groups share visibility; mutually exclusive pairs allow at most one visible module. Changes preview affected visibility and preserve prerequisite consistency and completion threshold settings. Direct and indirect dependency conflicts are rejected; alternative modules may share a prerequisite.
- Add informational Mandatory, Reinforces X and Substitutes Y badges for future editors. Manage them in the module Relationships tab and view them on the module editor page. They impose no rules and do not appear in the sidebar or assessments.
- Activate or deactivate versions. Activation replaces the active version within the same lineage; other model lineages in the domain remain available.
- Keep existing assessments and campaigns tied to their original version. Deletion is rejected when assessments use that version.

Typical workflow: select a domain, create or import the structure, review validation, save the model, then activate the version for use.

See the [model management workflow](./backend/docs/api/workflows/model-management.md).

## Questionnaire Configuration

Models use **Dimensions → Modules → Practices → Questions** to organize assessment content.

| Question type | Respondent input |
| --- | --- |
| Boolean | Yes or no. |
| Scale (`likert`) | A point on a configured scale with endpoint labels. |
| Multiple choice | One of the configured answer options. |
| Multiple Selection | All applicable answer options, or an explicit “None of the above.” |
| Numeric | An integer within configured bounds. |
| Percentage | An integer percentage within configured bounds. |
| Open answer | Free text for evaluator review. |

Curators configure required question answers, practice evidence requirements, and applicable scoring settings, including answer direction, bounds, option scores, and weights. Questions can depend on a boolean parent in the same practice; dependent questions become applicable when the parent answer is Yes. Validation checks dependencies and public codes.

For Multiple Selection, curators assign non-negative raw values to options, with at least one positive value. Selected values are added and divided by the total available value for normalized scoring. Respondents see the option labels.

See the [model reference](./backend/docs/api/reference/maturity-models.md) for the editor contract and validation rules.

## Assessment Execution

1. An active organization administrator selects an active model version and creates a named organization assessment, or anyone with access opens a selected existing instance.
2. Read the instructions and navigate the questionnaire by dimension, module, and practice.
3. Enter answers and attach evidence. Completion indicators reflect required content and question applicability.
4. Autosave preserves answers and evidence; save-state feedback shows progress or a retry option. Continue Later saves pending changes before leaving.
5. A host organization administrator reviews saved answers/evidence and submits.
6. An automatic model produces completed results; a manual model enters the review queue.

When a model has target profiles, respondents first answer its profiling questions. Partial paths are saved, a matched profile appears on the dashboard, and profiling can be revised until first submission. Metadata updates preserve partial profiling; correction workflows retain the submitted profile. Profiling never changes questionnaire content or scoring.

Multiple named assessments of the same model/version coexist within an organization. Direct names are trimmed and unique case-insensitively across its history; campaign names are exempt. Creation retries return the same ID. Every respondent save uses a leased practice snapshot; personal ensure/reset/full-snapshot/conversion/delete operations are retired. Submission transitions the same assessment record and closes editing sessions.

| Status | Meaning |
| --- | --- |
| `DRAFT` | Respondent is preparing answers and evidence. |
| `PENDING_REVIEW` | Submission awaits evaluator decisions. |
| `CHANGES_REQUESTED` | Respondent must address reviewer feedback. |
| `COMPLETED` | Evaluation is finished and results are available. |

See the [assessment workflow](./backend/docs/api/workflows/assessments.md).

## Evidence Management

Respondents can attach files or HTTPS links to questions and add descriptions. Evidence is saved with the assessment so it can be restored when resuming a draft and inspected during review.

- Up to five evidence items per practice.
- File uploads are limited to 50 MB per file and 250 MB of new uploads per request.
- Required evidence is checked once per active practice during submission, even
  before any optional question is answered. A practice is active if at least one
  child question is visible.
- File contents use configured filesystem storage; assessment data stores their metadata.
- Campaign respondents access files through invitation-scoped download endpoints.

See the [evidence reference](./backend/docs/api/reference/evidence.md) for upload, retention, and access rules.

## Evaluation and Corrections

Curators and administrators review manual submissions, inspect answers and evidence, and save question-level decisions:

| Decision | Use |
| --- | --- |
| `ACCEPTED` | Accept the submitted content, supplying a score where required. |
| `ADJUSTED` | Adjust the evaluation with the required score and explanation. |
| `FLAGGED` | Identify content requiring respondent correction and provide a reviewer note. |

Review progress can be saved before the evaluation is finished. Evaluators can add an overall insight, send flagged content back to the respondent, or finish once all required reviews and scores are complete. Finishing recalculates the results.

A returned assessment keeps its ID. The respondent reads the feedback, corrects flagged content while preserving accepted answers, and resubmits it for review. Campaign respondents follow the same correction cycle through their invitation before the campaign deadline.

See [manual review](./backend/docs/api/workflows/assessments.md#review-a-manual-assessment) and [respondent corrections](./backend/docs/api/workflows/assessments.md#correct-a-returned-assessment).

## Assessment Campaigns

Eligible accounts create organization-only campaigns for an active exact model version and optional copied target profile. Current receiving organization administrators accept a round-bound request, creating one organization-owned assessment. Campaign management supplies summaries and no independent content or evaluator authority; reviewed account deletion supports manager succession.

Remove an organization to suspend all content access and exclude its metrics while retaining its assessment. Reinvitation requires a fresh decision and restores exactly the same ID, saved work and lifecycle. Closed organizations' included results remain reportable. Deadlines freeze drafts; returned corrections remain possible before finalization, and roster changes remain available after deadline.

Explicit finalization reviews unfinished work and freezes roster, results and every source write. Separate reviewed cleanup can delete safe excluded work and queues physical file removal after commit. Included results, unresolved reviews, referenced files and legacy archives remain preserved. Legacy individual campaigns are read-only organization-attributed archives, retaining separate historical entries, original IDs and frozen results. Unclaimed archive emails never attach to later registrations.

See the [campaign workflow](./backend/docs/api/workflows/campaigns.md).

## Results and Reporting

Completed assessments present overall maturity and dimension results, with charts and supporting answer information. Users can return to their assessment history, and campaign organizers can view aggregates from completed evaluations.

Completed organization assessments compare final evaluated scores against their selected target profile, with actual-versus-target bars and **met**, **not met**, or **not evaluated** outcomes. Any failed target yields not met even if another is unavailable. PDF/Excel reports preserve the comparison and profiling context. Live organization campaign assessments inherit their campaign profile.

Assessment reports can be exported as **PDF** or **Excel (`.xlsx`)**, including results and answer summaries. Model workbook export is a separate capability for exchanging model definitions.

Scores depend on the selected model's question settings and evaluation mode. Manual assessments require evaluator review before their results are final.

See the [assessment API reference](./backend/docs/api/reference/assessments.md) and [campaign results reference](./backend/docs/api/reference/campaigns.md).

## Assistant Integrations

The platform provides optional assistance that depends on backend configuration and the availability of the configured services:

- **Contextual chat:** authenticated users can ask the IAedu assistant for help from the dashboard or an assessment question. Public campaign sessions do not expose the authenticated assistant endpoint.
- **Evaluation suggestions:** curators and administrators can request an agent-generated evaluation draft for a pending assessment. Suggestions do not save review decisions or finish an assessment; evaluators apply their decisions through the review workflow.

See the [assistant reference](./backend/docs/api/reference/assistant.md) and [agent evaluation endpoint](./backend/docs/api/reference/assessments.md#post-apiv1assessmentsidagent-evaluationdraft).

## Related Documentation

- [Project Overview](./PROJECT_OVERVIEW.md) — purpose, users, and technical structure.
- [Getting Started](./GETTING_STARTED.md) — setup and optional service configuration.
- [API Documentation](./backend/docs/api/README.md) — contracts, permissions, and integration examples.
- [Architecture](./ARCHITECTURE.md) — implementation structure and technical design.
- [Database Schema](./DATABASE_SCHEMA.md) — persisted entities and relationships.

## Organizations and membership

Every account has one fixed organization. Create/join/invitation registration uses
independent platform approval and organization authorization. Founder approval
activates founder administration/access; existing-organization selection alone
grants no data access. Organization administrators manage details, invitations,
member access and administrator privileges, preserving a final active administrator.
Informative job roles are editable descriptions with no permission effect.

The Organization page manages organization details and membership. The usual
Dashboard discovers personal, organization-readable and accepted external
collaboration assessments; standard assessment flow opens each exact instance.
Access revocation blocks all application data and downloads while preserving
identity and contributions. See the [organization API](backend/docs/api/reference/organizations.md).

## Organization assessment collaboration

All organization work uses one exact-ID workflow. New assessments start with open module editing for eligible organization members and accepted external collaborators. Host administrators can enable strict module assignments. Each activation starts empty and ends existing editing sessions; everyone, including administrators, needs an explicit assignment. Disabling restores open editing and clears current assignments. Revision checks prevent stale Team changes. Team shows saved contributors separately from assignees, preserves former/deleted contributor identity, and marks incomplete historical authorship. Only committed answer, justification and evidence changes count; no-op saves, leases and evaluator edits do not. Practice sessions serialize changes to one practice while permitting independent work elsewhere. Session/access loss retains unsaved local work; stale saves cannot overwrite current content.

Host administrators manage details/profiling and submit latest committed content with active-editor and missing-profile acknowledgements. Existing completeness, evidence, prerequisite, correction and evaluation rules apply. Dashboard, model shortcuts, setup, organization history and exact bookmarks open the selected ID. Ownership and creator attribution are shown separately in assessment details/results/export/evaluation. Legacy individual campaigns use V72's read-only organization-attributed archive/result snapshots. See the [API contract](backend/docs/api/reference/assessments.md).

### Organization ownership/access foundation (plan 01)

Assessment reads use the assessed organization and accepted account/organization grants. Creator identity is historical attribution; a deleted creator does not hide the assessment. Reviewer authority does not grant respondent editing. Host closure and campaign revocation are checked before content routes, including evidence, logs and reviewer routes.

Platform-approved accounts that completed setup can browse model catalogs/details/versions and manage account settings while organization access is requested, denied or revoked. Assessment, editor/export and member-directory routes remain blocked. English/Portuguese notices explain access status, and access loss clears protected frontend state.

Platform administrators review permanent account deletion, select eligible campaign successors and explicitly confirm final-administrator organization closure. Closure deletes all remaining account states while retaining organization work and included campaign results. Actual deletion frees email addresses; new accounts inherit no identity or permissions. Registration rejection remains a separate retained decision. Organization administrators manage access and cannot delete accounts. Organization-assessment deletion remains unavailable. Named creation and collaboration activation/history are implemented in source. Campaign finalization/archives are implemented in source; reviewed member imports are implemented in source; coordinated release remains later work; see the [execution index](docs/plans/organization-platform-update/README.md).


Organization administrators can upload a Members XLSX template, review every normalized row and submit the complete list for platform approval without creating accounts or sending email. Platform administrators review submitted lists or prepare their own lists for existing/new organizations. Acceptance is atomic; new organizations require an initial new administrator. Existing accounts keep their state and credentials. Platform-origin additions to existing organizations require receiving-admin access/admin consent. Durable encrypted setup delivery reports queued/sent/failed/expired states independently and retries without account recreation. See [member-import contracts](backend/docs/api/reference/member-imports.md).
