# Maturity models

[API index](../README.md#endpoint-index) · [Model workflow](../workflows/model-management.md)

Sources: [controller](../../../src/main/java/com/master_thesis/maturity_assessment/maturity_models/controllers/MaturityModelController.java),
[DTOs](../../../src/main/java/com/master_thesis/maturity_assessment/maturity_models/dto/),
[service](../../../src/main/java/com/master_thesis/maturity_assessment/maturity_models/services/MaturityModelService.java).

The editor contract is the preferred way to author models. Public model reads
include database IDs needed to submit assessments. Each version has its own
numeric model ID; `baseModelId` groups a lineage.

Full models and editor documents accept optional
[`targetProfiles`](#target-profiles). Configuration belongs to the exact version
and does not affect questionnaire structure or scoring.

Unless stated otherwise, success is `200` JSON. Missing model IDs in these
services currently commonly return `500 INTERNAL_SERVER_ERROR`, not `404`.
Writes require curator/admin access and may return `400` for model validation.

## GET /api/v1/maturity-model

**Access:** Public. **Request:** Optional numeric `domainId` query filter; no body.
**Response:** Array of [model summaries](#model-summary), including versions.

## GET /api/v1/maturity-model/{id}

**Access:** Public. **Request:** Numeric model/version `id`; no body.
**Response:** Full [MaturityModelDTO](#model-contracts), with nested dimensions,
modules, practices, questions, and numeric question IDs.

## GET /api/v1/maturity-model/{id}/versions

**Access:** Public. **Request:** Numeric model `id` from the lineage; no body.
**Response:** Array of model summaries for that lineage, ordered by version ascending.

## GET /api/v1/maturity-model/{id}/export.xlsx

**Access:** Public. **Request:** Numeric model `id`; no body.
**Response:** `200` binary Excel workbook, content type
`application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, with attachment
filename `maturity-model-{id}.xlsx`. Do not parse the response as JSON.

## GET /api/v1/maturity-model/active

**Access:** Public. **Request:** Optional numeric `domainId` query filter; no body.
**Response:** Array of full MaturityModelDTO objects for active versions.

## POST /api/v1/maturity-model

**Access:** Curator/admin. **Request:** JSON [MaturityModelDTO](#model-contracts),
including an existing `domainId` and a complete hierarchy. Use the editor endpoint
below for the simpler authoring contract.
**Response:** Created full model. Defaults to version `1` and inactive when not
specified; the base-model reference is assigned to the created model when absent.
**Errors:** `400 DOMAIN_REQUIRED`, model structure/code/question validation failures.

## GET /api/v1/maturity-model/{id}/editor

**Access:** Curator/admin, even though other model GET endpoints are public.
**Request:** Numeric model `id`; no body.
**Response:** [Editor document](#editor-document), using hierarchy codes instead
of database primary/foreign keys for nested items.
**Errors:** `400` if persisted public codes are missing or invalid.

## POST /api/v1/maturity-model/editor

**Access:** Curator/admin. **Request:** Complete JSON [editor document](#editor-document).
**Response:** Created full MaturityModelDTO; an inactive first version with new
database IDs. The response is not an editor document.
**Errors:** `400` for missing domain, hierarchy, invalid levels/codes/questions,
mapping rules, gating rules, dependencies, or text limits.

## POST /api/v1/maturity-model/{id}/versions/editor

The model name, description, and domain are inherited from the saved source
version. Values supplied by browser drafts or workbook imports do not overwrite
these settings. Use `PUT /{id}/settings` from the model page to change them for
all versions.

**Access:** Curator/admin. **Request:** Numeric source-version `id` and complete
JSON editor document. This is not a partial update.
**Response:** New inactive MaturityModelDTO in the same lineage, with new `id`,
incremented `version`, `updateMode: "VERSIONED"`, and `assessmentUsageCount`
for the source version. Existing assessments retain their original model IDs.
**Errors:** Same model validation as creation; missing source currently returns `500`.

## POST /api/v1/maturity-model/editor/parse-upload

Parse an Excel workbook into an editable document without saving a model.

**Access:** Curator/admin. **Request:** `multipart/form-data`, required `file`
with a nonempty `.xlsx` filename (case-insensitive), optional numeric `domainId`,
and optional numeric `sourceModelId` when editing a saved version.

```bash
curl --fail-with-body "$API_ORIGIN/api/v1/maturity-model/editor/parse-upload" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -F 'file=@model.xlsx' \
  -F 'domainId=1'
```

Use an [exported workbook](#get-apiv1maturity-modelidexportxlsx) or the
[repository template](../../../../frontend/public/templates/maturity-model-template.xlsx)
for the expected workbook layout. Review the parsed document and submit it to
`POST /editor` or `POST /{id}/versions/editor` to persist it.

For Multiple Selection rows, use `questionType: multiple_selection` and put the
`choices` JSON array of `label`/`rawValue` objects in the `questionChoices` cell.
See [question types](#question-types) for configuration and scoring rules;
workbook export preserves these options and their order.

**Response:** `200`, `MaturityModelEditorImportResponse`:

| Field | Type / meaning |
|---|---|
| `success` | Boolean |
| `message` | Result description |
| `document` | Editor document on success; null on failure |
| `warnings` | Array of strings to review before saving |
| `errorDetails` | Error explanation, usually null on success |
| `issues` | Parse failures with `code`, `sheet`, one-based `row`, column letter, A1 `cell`, `field`, original `value`, and corrective `message` |
| `sources` | On success, original row and property-to-cell locations keyed by document paths such as `dimensions.0.modules.0.practices.0.questions.0` |

Import checks whether the workbook can be represented faithfully. It does **not**
apply save-time validation. Blank required text, missing numeric settings, empty
branches, invalid weights, and scores outside their valid range are preserved in
the editor. The normal editor issues identify what must be corrected before saving,
with Excel source locations. A successful parse does not mean the document is ready
to save. Nothing is persisted by this endpoint.

Required sheets and headers follow the template. Column order may change; blank
rows are ignored, text cells are trimmed, and row order within each structure sheet is preserved. Levels
are ordered by their explicit numbers, which must be distinct and contiguous from
1 to N. If both the Levels sheet and legacy `modelLevels` are empty, import uses
the standard five levels and returns a warning. Absent optional columns use editor
defaults; a supplied blank weight, scale point count, or numeric bound remains
missing. Blank aggregation rules use `WEIGHTED_AVERAGE`; blank gating thresholds
use zero; documented boolean defaults remain supported. Missing item codes are
generated deterministically without replacing supplied public-code overrides.

Current workbooks use `dimensionKey`, `moduleKey`, `practiceKey`, `questionKey`,
and `dependsOnQuestionKey` as file-local reference keys. Keys need no platform prefix
or public-code syntax; dots are reserved for full reference paths. The optional
`publicCode` column overrides generated labels. Blank cells generate codes such as
`D01_G` or `Q01_AP`; the template hides this optional column. Exports preserve labels.
Explicit overrides must satisfy public-code syntax and be unique within their
parent; invalid/colliding overrides abort before references could become ambiguous.
Module relationships use sibling keys; question dependencies, branching and evidence
groups use local question keys. Conditional gating and score-limit snapshots use
full workbook-key paths. Target profiles use dimension/module keys. Import resolves
and translates all references, so editing `publicCode` requires no reference changes.
Legacy code headers retain their old semantics; do not mix formats across sheets.

Exports also contain hidden `elementKey` UUID columns. These are stable logical
identities, independent of database IDs, public codes and positions. Preserve them
when editing an exported source version; leave them blank on additions. When
`sourceModelId` is provided, each identity must belong to that source version and
element type and occur only once. Invalid identities abort with cell diagnostics.
Current workbooks without identities are additions, even if public codes coincide.
New-model import discards exported identities; creation assigns fresh platform
identities. Version saves preserve valid existing identities and assign fresh
identities to additions. Legacy workbook comparison retains its code matching fallback.

Malformed JSON, unsupported types/values, unreadable or nonfinite numbers,
invalid booleans, duplicate identifiers/headers, incompatible question settings,
and broken, conflicting, or ambiguous references abort the entire import. No
partial document is returned. Identifiers are matched without case sensitivity;
name joins are accepted only when unique within the parent. If both an identifier
and a redundant name are supplied, they must identify the same item. Populated
unknown columns also abort rather than discarding their contents. Additional
auxiliary sheets are ignored with a warning naming each sheet. Formulas are
evaluated locally; Excel errors and unsupported formulas are reported at their
source cell. Numeric cells are read from their underlying values, independently
of currency, percentage, or grouping display formats. Legacy `questionRanges`
conversion produces an explicit warning to review the resulting linear scoring.

For example, an unreadable weight returns an issue like:

```json
{
  "code": "INVALID_NUMBER",
  "sheet": "Questions",
  "row": 10,
  "column": "F",
  "cell": "F10",
  "field": "questionWeight",
  "value": "heavy",
  "message": "Use a finite number."
}
```

When used while editing an existing model, the frontend warns before replacement,
including when the draft is clean. Import replaces draft structure, scoring, and
release notes; absent workbook items become removals. Shared name, description,
and domain are preserved. The review screen shows changes before saving a new
inactive version. A failed import leaves the draft and comparison baseline intact.

**Errors:** `400` for empty/wrong-type/invalid workbooks, using this same response
shape with `success: false`; `500` for processing failures; request-size `413` may
use the common error body. The former `/api/v1/maturity-model/upload` CSV route is
not exposed by the current controller.

## DELETE /api/v1/maturity-model/{id}

**Access:** Curator/admin. **Request:** Numeric model/version `id`; no body.
**Response:** Deleted model object, not an empty response.
**Errors:** `400 MATURITY_MODEL_IN_USE` when assessments use that exact version.
Other database relationships can also prevent deletion and produce `500`.

## PUT /api/v1/maturity-model/{id}/settings

Update the name, description, and domain across all versions in a model lineage
without creating a version or changing activation, assessment links, or scoring.

**Access:** Curator/admin.
**Request:** Numeric `id` of any version in the lineage; complete JSON settings:

```json
{"name":"Engineering maturity","description":"Assess engineering capabilities.","domainId":1}
```

Name and description are trimmed and required. Name is limited to 150 characters
and description to 2,000 characters after trimming. `domainId` must identify an
existing domain. All three fields are required; this is not a partial update.
**Response:** `200 OK`, array of [model summaries](#model-summary) for the updated
versions, ordered by version ascending, including the new domain appearance.
Repeating the same update is safe.
**Errors:** `400 MODEL_NAME_REQUIRED` or `400 MODEL_DESCRIPTION_REQUIRED` for
null/blank text; `400 TEXT_TOO_LONG` for oversized text; `400 DOMAIN_REQUIRED`
for a missing domain; `400 DOMAIN_NOT_FOUND` for an unknown domain; `404` when
the model does not exist. Validation failures do not modify any version.

## PUT /api/v1/maturity-model/{id}/activate

**Access:** Curator/admin. **Request:** Numeric model/version `id`; no body.
**Response:** Updated model with `isActive: true`. Deactivates other active versions
in the same lineage. Other model lineages can remain active.

## PUT /api/v1/maturity-model/{id}/deactivate

**Access:** Curator/admin. **Request:** Numeric model/version `id`; no body.
**Response:** Updated model with `isActive: false`. Does not delete historical assessments.

## PUT /api/v1/maturity-model/{id}

**Access:** Curator/admin. **Request:** Numeric source-version `id` and complete
JSON MaturityModelDTO hierarchy.
**Response:** New inactive version, with `updateMode: "VERSIONED"` and
`assessmentUsageCount`. Despite the PUT method, this endpoint **always creates a
new version**, even when the source has no assessments. It does not replace the
source in place. A retry can create another version; use the returned model ID.
The new version inherits the source's current name, description, and domain;
these fields in the request are ignored. Use `PUT /{id}/settings` to update the
whole model lineage.

## Editor document

This example creates a small model. Replace `domainId` with an existing domain.

```json
{
  "name": "Engineering maturity",
  "description": "A small example model",
  "changelogMarkdown": "Initial version.",
  "autoEvaluated": true,
  "domainId": 1,
  "aggregationRule": "AVERAGE",
  "levels": [
    {"number":1,"name":"Initial","description":"Starting point"},
    {"number":2,"name":"Established","description":"Consistent practice"}
  ],
  "dimensions": [{
    "code": "engineering",
    "name": "Engineering",
    "weight": 1,
    "aggregationRule": "AVERAGE",
    "mappingRules": [],
    "minimumCoverage": 0,
    "minimumIncludedCount": 0,
    "modules": [{
      "code": "delivery",
      "name": "Delivery",
      "visible": true,
      "weight": 1,
      "aggregationRule": "AVERAGE",
      "minimumCoverage": 0,
    "minimumIncludedCount": 0,
      "practices": [{
        "code": "review",
        "name": "Code review",
        "requiresEvidence": false,
        "weight": 1,
        "aggregationRule": "AVERAGE",
        "minimumCoverage": 0,
    "minimumIncludedCount": 0,
        "questions": [{
          "code": "reviewed",
          "text": "Are changes reviewed before merging?",
          "type": "boolean",
          "weight": 1,
          "required": true,
          "booleanCorrectAnswer": true
        }]
      }]
    }]
  }]
}
```

The top-level fields are exactly the authoring fields shown above. Each nested
dimension, module, and practice can also have `description`. Questions can have
`help` and `dependsOnQuestionCode`, plus type-specific settings below. Array order
determines display order. Dimensions require modules, modules require practices,
and practices require questions; each collection must contain at least one item.
Dependencies must resolve inside the same practice and must not form cycles.

Modules accept `visible` in both editor and public model contracts. It defaults
to `true` when omitted or null. Setting it to `false` preserves the authored
module and descendants, while excluding them from assessment navigation,
required answers/evidence, scoring, aggregation, gating, and maturity mapping.
Dimensions without visible modules are omitted from assessment results. Visibility
belongs to the exact model version; changing it through version editing leaves
existing assessments on their original version.

Hidden modules do not contribute to completion percentages or scores.
The editor alerts on affected rules and blocks saving until they are repaired.
`anyChild` and `allChildren` evaluate only visible, scored modules. Rules inside a
hidden module are retained for editing and do not run during assessment.
Assessment submissions referencing hidden-module questions are rejected with `400`.
Public model reads and editor reads retain the full authored hierarchy, including
hidden modules; assessment clients filter `visible: false` before presentation.
Workbook exports include optional `moduleVisible` in the Modules sheet. Imports
without that column default all modules to visible.

Modules also accept `prerequisiteModuleCodes`, an optional array of module codes
(default `[]`). References are case-insensitive and resolve only to distinct
**earlier modules in the same dimension**, using array order. Self-references,
forward references, duplicate entries, unknown modules and cross-dimension
references return `400 INVALID_MODULE_PREREQUISITES`. These restrictions prevent
cycles and reject reorders that violate the dependency order. The editor updates
references when modules are renamed or valid reorders renumber their codes.

A visible module must have visible prerequisites; inconsistent API writes return
`400 HIDDEN_MODULE_PREREQUISITE`. The editor blocks hiding a prerequisite while
visible modules depend on it. Showing a dependent module also shows its entire
prerequisite chain. Remove prerequisite references before deleting a module.

During assessment, every selected prerequisite must have all active required
answers and required practice evidence complete. Optional answers may remain
unanswered; no numeric score or evaluator approval is needed. Unmet prerequisites
lock the module and its practice links, with the missing module names shown.
If a prerequisite becomes incomplete, downstream content is retained and locked;
it becomes editable again when prerequisites are complete. Draft writes cannot
modify locked content, and submission is blocked until prerequisites are complete
(`400 MODULE_PREREQUISITES_INCOMPLETE`). This applies to individual and campaign
assessments. Each model version retains its own prerequisite configuration.

Workbook Modules sheets use optional `modulePrerequisites`, a JSON array such as
`["M01_FOUNDATION", "M02_PLANNING"]`. Older workbooks default to no prerequisites.

Modules accept two further optional arrays, defaulting to `[]`:

| Field | Meaning |
|---|---|
| `coRequisiteModuleCodes` | Symmetric co-requisite edges: connected modules share visibility, either all visible or all hidden |
| `mutexModuleCodes` | Symmetric exclusions: a pair may have at most one visible module; both may be hidden |

Both fields reference distinct other modules in the same dimension. Define a pair
on either endpoint; the service canonicalizes spelling/order and returns reciprocal
entries on both. Full-document clients must remove a pair from both endpoints to
remove it. The editor handles both sides automatically in the **Relationships**
tab, alongside prerequisites. Renaming, allowed reordering, drafts, review/revert
and version creation preserve references. Deleting a module removes its reciprocal
co-requisite/mutex edges; prerequisite references must first be removed explicitly.

Validation rejects configurations where showing any module would force both
members of a mutex pair to be visible, regardless of current visibility. This
includes direct/indirect prerequisites (A → B → C forbids mutex A/C), exclusions
inside co-requisite groups, combined co-requisite/prerequisite paths, and a module
requiring both alternatives. Alternatives may share a prerequisite. Mutex edges
remain pairwise and are not transitive.

Errors are `400 INVALID_MODULE_RELATIONSHIPS` for self, duplicate, missing or
out-of-dimension references; `400 CONFLICTING_MODULE_RELATIONSHIPS` for impossible
visibility implications; and `400 INCONSISTENT_MODULE_VISIBILITY` for co-requisites
with different visibility or a mutex pair with both modules visible. API writes
reject inconsistent visibility rather than changing it implicitly.

The editor previews group visibility changes and mutex switches before applying
them. It blocks hiding a prerequisite still needed by another visible module and preserves completion thresholds. Sidebar badges summarize relationships. Co-requisites
and mutex affect visibility only: assessment completion, scoring and gating gain
no additional runtime rules. Existing hidden-module exclusion still applies.

Workbook Modules sheets add optional `moduleCoRequisites` and `moduleMutex`, each
a JSON array of sibling codes. Older workbooks default to no such relationships.
The shipped template and exports include both columns.

Modules also carry optional **informational editor badges**:

| Field | Default | Meaning |
|---|---|---|
| `mandatoryBadge` | `false` | Display a “Mandatory” editorial label |
| `reinforcesModuleCodes` | `[]` | Display “Reinforces X” for each target module |
| `substitutesModuleCodes` | `[]` | Display “Substitutes Y” for each target module |

These fields are notes for future model editors. They impose no visibility,
prerequisite, completion, scoring, aggregation, mapping or gating constraints.
A hidden module can carry Mandatory, and a note may refer to a prerequisite,
co-requisite or mutually exclusive module without adding any rule. Notes are
directional; targets receive no reciprocal annotations. Historical/unresolved
codes are retained as notes and do not block saving.

The module editor shows badges below its header and offers controls under
Relationships → Informational badges. It supports multiple targets from the same
dimension, including hidden and later modules. Badges are absent from the sidebar,
model browsing and respondent/evaluator assessment views. Rename/reorder updates
references; deleting a target removes its incoming badge references in the editor
without blocking deletion. Drafts, change review/revert and model versions preserve
the annotations.

Optional workbook columns are `moduleMandatoryBadge` (boolean), `moduleReinforces`
and `moduleSubstitutes` (JSON arrays of module codes). Legacy workbooks default to
no badges. These annotations are included in exports and the shipped template.

## Model contracts

MaturityModelDTO uses `dimensions[].id` for the string dimension code, while the
editor uses `dimensions[].code`. Its remaining authoring hierarchy corresponds
to the editor structure; public DTOs additionally carry database identifiers and
response metadata:

| Object | Additional public fields |
|---|---|
| Model | `id`, `isActive`, `version`, `baseModelId`, `domain`, `creatorId`, `creatorName`, `createdAt`, `updateMode`, `assessmentUsageCount` |
| Dimension | String `id` in place of `code`; `sortOrder` |
| Module | Numeric `dimensionId`; `sortOrder` |
| Practice | Numeric `id`, `moduleId` |
| Question | Numeric `id`, `practiceId`, `dependsOnQuestionId`; `sortOrder` |

Use server-returned identifiers for assessment requests. Do not copy nested
database IDs into editor writes. Public codes are at most 64 characters; missing
codes can be generated, but explicit stable codes make authoring easier to track.
Codes must start with a letter and contain only letters, numbers, underscores,
or hyphens. Uniqueness is case-insensitive among siblings: dimensions within a
model, modules within a dimension, practices within a module, and questions
within a practice.
Names are limited to 150 characters, descriptions to 2,000, question text/help
to 500, and `changelogMarkdown` to 50,000.

Levels have `number`, `name`, and optional `description`; explicit scales contain
2–12 sequential levels numbered `1..N`. When omitted, the service supplies its
default five-level scale. Read the returned `levels`; do not hard-code level names.

Aggregation rules at model/dimension/module/practice level are `AVERAGE`,
`WEIGHTED_AVERAGE`, `MINIMUM`, `MAXIMUM`, `SUM`, and `MEDIAN`. Each parent consumes exact normalized numeric direct-child scores before level assignment or display rounding. SUM saturates to 0–1 at each parent; other methods preserve their existing formulas. Authored decimal values and integer response ratios retain exact arithmetic through calculation. Weights apply according
to the configured rule. Dimension `mappingRules` entries have `levelNumber` and
`minimumScore`. Explicit mappings need one entry for every level, starting with
level 1 at zero, then strictly increasing thresholds in 0–1. Omitted/empty rules
receive equal-width defaults. Practices, modules and dimensions have two gating
thresholds: `minimumCoverage` and `minimumIncludedCount`, both percentages in
0–100 (default 0, disabled). Invalid values return `400 INVALID_GATING_RULES`.
The `gatingRules` score-adjustment list has been retired.

An aggregate is withheld when either active minimum fails. Equality passes.
Coverage gating applies only to `WEIGHTED_AVERAGE`; included-count gating applies
to every method. No scored children also withholds the aggregate. Withheld scores
and levels are null and excluded from parent aggregation.

Practice included count is answered / visible questions, counting required and
optional questions equally and ignoring untriggered dependencies. Higher levels
average direct-child included-count percentages, with withheld children
contributing zero. Coverage weights those same child included-count percentages
for weighted mean; otherwise it equals included count. See
[the calculation details](../../../../docs/gating-rules.md).

Preserve thresholds and mapping configuration when editing existing documents.
These settings affect results, not which REST endpoints are available.

## Question types

Common question fields are `code`, `weight`, `text`, `type`, `help`,
`dependsOnQuestionCode`, `dependencyCondition`, `branchingRule`, `hiddenScore`,
`required`, `allowNotApplicable` and `notApplicableScore`.

`allowNotApplicable` defaults to false. Enabling it adds an N/A answer and requires
a finite `notApplicableScore` between 0 and 1, including zero. The configured
score participates in the normal weighted aggregation; N/A counts as answered.
These fields survive editor/model-version and workbook round-trips. Workbook
columns are `questionAllowNotApplicable` and `questionNotApplicableScore`.
See the [assessment request](assessments.md#assessment-request) for the tagged
N/A response format.

Dependencies target one Yes / No, Multiple choice, or Scale question in the same
practice. Set `dependencyCondition` to one of:

```json
{ "type": "boolean", "answers": [false] }
{ "type": "multiple_choice", "optionIds": ["option-a", "option-b"] }
{ "type": "likert", "points": [3, 4, 5] }
```

Any listed answer activates the child, provided its parent and all ancestors are
active. Conditions match respondent answers independently of scoring direction,
option scores, evaluator scores, and weight. Lists must be nonempty, unique, and
valid for the parent's current configuration. Self-reference, cycles, missing
parents, conflicting parent ID/code, and cross-practice links are rejected.
Conditions without a parent are rejected. Legacy boolean dependencies without a
condition still activate on Yes. Other parent types require an explicit condition.

Multiple-choice options carry a persistent string `id` (generated for legacy
options without one). Preserve it when editing labels or scores, reordering,
exporting/importing, or creating a new model version. Dependency `optionIds`
reference these identifiers, never option labels, scores, or positions. Assessment
responses retain their existing numeric `response` and `choiceIndex` fields;
activation resolves the index against the assessment's model version. Historical
score-only answers activate an option-specific rule only when the score identifies
exactly one option; ambiguous editable answers need an explicit option selection.

Practices define `evidenceRequirements`, an ordered array of up to 50 entries:

```json
[{"code":"monthly-report","name":"Monthly incident report","instructions":"Use the last day of the reporting period as the evidence date.","required":true,"format":"FILE_OR_URL","frequency":"monthly","maxAgeDays":null}]
```

Codes are unique (case-insensitive) within a practice, start with a letter and contain
up to 64 letters, digits, underscores or hyphens. Names are required. `instructions` stores the optional acceptance criteria (up to
500 characters), labelled **Acceptance criteria** in the editor and assessment UI.
These criteria are entirely informational guidance for respondents and evaluators;
the platform does not evaluate them, use them to block submission, or change scores
based on their content. `format` is `FILE`, `URL`, `FILE_OR_URL`, or `ANY`
(the latter also permits notes). Requirements are copied into new model versions.
`required` blocks submission when that specific requirement has no evidence, provided
the practice has an active question. Evidence question references remain optional.
The editor exposes lifecycle configuration in the practice's Evidence tab.
`frequency` is `adhoc` (default), `monthly`, `quarterly` or `yearly`. An omitted/null
`maxAgeDays` uses 31 days for monthly, 92 for quarterly and 366 for yearly; ad hoc
indicators without an override do not expire. An explicit `maxAgeDays` must be a
nonnegative integer and overrides the frequency default (zero means same-day
validity). Expiry uses days, never calendar-month arithmetic. Lifecycle settings
are versioned and survive editor and workbook round-trips. Verification remains
deferred. These informational indicators do not impose score penalties.

`requiresEvidence` remains a compatibility field, derived from mandatory named
requirements on write. Legacy writes with a true flag and no requirements become
one `supporting-evidence` requirement accepting any format. Excel/CSV preserves
requirements as JSON in the optional `practiceEvidenceRequirements` column;
`practiceRequiresEvidence` remains supported for older workbooks. Legacy
question-level evidence flags are ignored.

| Type | Authoring settings | Respondent value |
|---|---|---|
| `boolean` | `booleanCorrectAnswer` | JSON boolean (also accepts 0/1) |
| `likert` | `scalePointCount` (2–100, default 5), `scaleMinLabel`, `scaleMaxLabel` (max 50 each), `scaleHighPointIsMaximum` | Integer point from 1 through the configured count |
| `multiple_choice` | `choices`: 1–100 objects with nonblank `label` and `score` in 0–1 | Configured numeric score, not label or option index |
| `multiple_selection` | `choices`: 1–100 objects with nonblank `label` and finite non-negative `rawValue`; total must be finite and positive | Array of unique zero-based option indexes; `[]` explicitly means none apply |
| `open_answer` | Common fields | Text, up to 10,000 characters |
| `numeric` | Integer `rangeMin` < `rangeMax`, `rangeHighValueIsMaximum` | Integer within inclusive bounds |
| `percentage` | Same range settings as numeric | Integer within inclusive bounds |
|
Multiple Selection uses creator-defined `rawValue` values for cumulative
scoring. For example, a question can include:

```json
{
  "type": "multiple_selection",
  "choices": [
    {"label": "Policy documented", "rawValue": 2},
    {"label": "Staff trained", "rawValue": 3},
    {"label": "Practice audited", "rawValue": 5}
  ]
}
```

Selecting `[0, 2]` sums to 7 out of 10, producing a normalized score of `0.7`.
Selecting every option scores `1`; selecting none scores `0`. Zero-valued options
are allowed, but at least one option must have a positive raw value. The `score`
field is used by Multiple Choice; it is not required or used for Multiple
Selection. See [assessment requests](assessments.md#assessment-request) for
answer validation and [review requests](assessments.md#review-request) for
manual adjustments.

Scores for objective questions normalize to 0–1 according to their configuration.
Open answers need reviewer scores for manual evaluation. Maturity levels and
overall/dimension results are calculated by the backend; clients should use the
returned results instead of deriving them from a fixed five-level formula.

## Question branching (V59)

Questions may use `branchingRule` instead of a legacy dependency. This versioned
answer-only expression supports multiple parents within one practice:

```json
{
  "version": 1,
  "when": {
    "kind": "and",
    "conditions": [
      {"kind":"parent","code":"Q1","predicate":{"kind":"answered"}},
      {"kind":"not","condition":{"kind":"parent","code":"Q2","predicate":{"kind":"in","values":[true]}}}
    ]
  }
}
```

Parent codes are local question codes, matched case-insensitively, as for existing
dependencies. Each parent appears once. AND/OR use `conditions`; NOT uses one
`condition`. A parent predicate is either `answered` (a valid answer exists) or
`in` with a nonempty accepted-values array. Booleans use JSON booleans;
scale/numeric/percentage answers use integers within the configured range; text
uses exact case-sensitive strings; choice answers use stable option IDs. For
multiple selection **all** listed IDs must be selected, and extras are allowed.
If the accepted list also contains N/A, it is an alternative to those option IDs.
A respondent selecting N/A replaces ordinary selections; only N/A and its configured score apply.
A permitted scored N/A matches `{"notApplicable":true}` or the presence predicate.
Scores and reviewer adjustments do not determine answer identity.

Missing or hidden parents produce an unknown predicate. NOT preserves unknown;
AND is false if any operand is false; OR is true if any operand is true; otherwise
unknown propagates. Only true presents the question. Parentless questions remain
visible. Conditions cannot reference scores, evidence, result states, completion
or other practices. Backend writes reject cycles across legacy/new dependencies,
self-reference, repeated parents, invalid accepted values, dangling references,
and simultaneous legacy/new conditions with `400 INVALID_QUESTION_BRANCHING`
(or the existing dependency error when a legacy field is invalid). Limits are
200 expression nodes, depth 20, 100 conditions per AND/OR and 1000 accepted values.

`hiddenScore` is an optional finite normalized number from 0 to 1, including zero,
on a question with branching or a legacy dependency. When hidden, the question
uses that score and its normal weight in aggregation and completion metrics.
Its result is computed and available to score/state gates. It has no answer and
cannot activate a descendant through answer predicates. When visible, the default
is ignored. Hidden questions without a default leave scores, completion denominators
and gate selections. Visible unanswered optional questions retain their completion
weight. Existing scored N/A remains allowed on required questions; hidden defaults
are never persisted as respondent answer rows. A hidden module excludes defaults.

Evidence indicators may add `questionCodes`, a nonempty array of distinct local
question codes. An indicator is active when any linked question is visible,
regardless of whether it is answered. Inactive indicators impose no evidence
requirement and are omitted from freshness summaries. Without `questionCodes`,
an indicator retains whole-practice scope. Empty/dangling groups are invalid;
renames must update references in the same document. Uploads and their question
references are retained when an indicator becomes inactive.

Both DTO families, model versions, and workbook round trips preserve these fields.
Questions sheets append optional `branchingRule` JSON and `questionHiddenScore`
columns; indicator groups are carried inside `practiceEvidenceRequirements` JSON.
Older workbooks default to no new branching/default/group configuration.

## Model summary

`MaturityModelSummaryDTO` includes `id`, `name`, `description`, `isActive`,
`autoEvaluated`, `version`, `baseModelId`, `domainId`, `domainName`, `domainIconKey`,
`domainColorKey`, `creatorName`, `createdAt`, `dimensionCount`, `moduleCount`,
`totalQuestions`, and `levelCount`. It does not include the nested question hierarchy.

### Child-state gating

On practices, modules and dimensions, `childStateGatingRules` is an optional array
(default empty). Example: `[{"quantifier":"any","state":"withheld","effect":"flagForReview"}]`.
Quantifiers are `any`/`every`/`no`; tested states are `computed`/`withheld`; effects
are `withheld`/`flagForReview`. Invalid rules return `400 INVALID_GATING_RULES`.
Rules inspect visible direct children only. Flagged children also match computed
and retain their score and completion contributions. Withholding from any rule
or minimum always wins. Flags do not trigger review actions.

### Conditional gating (V56)

Practices, modules and dimensions accept `conditionalGatingRules`, an optional
array defaulting to empty. Rules contain `version: 1`, an AND-only `when` tree,
and `effect: "withheld" | "flagForReview"`. Every selection uses Any/Every/No;
its comparisons all bind to the same child. Different selection clauses bind
independently. Full public references such as `D1.M1.P1` or `D1.M1.P1.Q1` are
required in both selection `codes` and right-operand `code`. References must
identify direct children of the rule owner. Questions expose score, answer,
state and answered; aggregate children expose score, state, coverage and
includedCount. Only matching numeric fields can be compared by reference.

Invalid schemas, fields, operators, values or references return
`400 INVALID_GATING_RULES`. See the [schema, examples and evaluation semantics](../../../../docs/gating-rules.md#conditional-rules-v56).

## Target profiles

`targetProfiles` is optional/nullable on both `MaturityModelDTO` and the editor
document. Omission or `null` disables profiling on the new saved version. Edits
create an inactive version; previous configuration and assessments stay unchanged.
Browser drafts and change previews retain the configuration.

```json
{
  "version": 1,
  "rootQuestionId": "context",
  "questions": [{
    "id": "context",
    "text": "Does your organization operate in a regulated sector?",
    "options": [
      {"id": "yes", "label": "Yes", "destination": {"type": "profile", "id": "regulated"}},
      {"id": "no", "label": "No", "destination": {"type": "none", "id": null}}
    ]
  }],
  "profiles": [{
    "id": "regulated",
    "name": "Regulated organization",
    "description": "Expected minimum capabilities for this context.",
    "requirements": [
      {"elementType": "dimension", "dimensionCode": "D01_GOV", "moduleCode": null, "minimumScore": 0.6},
      {"elementType": "module", "dimensionCode": "D01_GOV", "moduleCode": "M01_MGMT", "minimumScore": 0.7}
    ],
    "expectedLevel": 3
  }]
}
```

- Version `1` supports single-choice questions. Destinations are `question`,
  `profile`, or `none`. Question/profile destinations require an existing ID;
  `none` requires a null ID.
- Define 1–128 profiles, 1–128 questions, and 2–32 options per question. Stable IDs
  contain 1–80 ASCII letters, digits, underscores, or hyphens. Question/profile
  IDs are unique in their respective lists; option IDs are unique per question.
- The root has no parent. Every other question has exactly one parent option
  and is reachable from the root. Cycles and dangling references are rejected.
  Multiple terminal branches may identify the same profile.
- Names/option labels have a 200-character limit, question text a 1,000-character
  limit, and profile descriptions a 4,000-character limit.
- Each profile can target selected dimensions and/or visible modules, once per
  element, with up to 2,048 requirements. References use case-insensitive,
  version-local codes. `minimumScore` is finite and normalized to 0–1 inclusive;
  the UI displays percentages. Dimension targets have null `moduleCode`.
- Optional `expectedLevel` must belong to this model's scale. Results at or above
  the expectation meet it. Profiles without any requirements are permitted with
  an authoring warning; their outcome is `NOT_EVALUATED / NO_REQUIREMENTS`.
- Invalid configuration returns `400 INVALID_TARGET_PROFILES`. Editor references
  follow item identities through renames/reorders. Deleting a targeted element or
  hiding a targeted module requires explicit repair/removal of its target.

Excel round trips preserve configuration in an optional `TargetProfiles` sheet.
Column A has header `configurationJsonChunks`; concatenate subsequent rows to
obtain one JSON object. Older workbooks may omit the sheet. Parsing validates
configuration against the imported hierarchy. Preserve the sheet when exchanging
models and use the Target profiles tab for normal authoring.
