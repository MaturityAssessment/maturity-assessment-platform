# Model management workflow

[API documentation](../README.md) · [Model reference](../reference/maturity-models.md)

## Create a model

1. Sign in as curator/admin.
2. Select a domain using `GET /api/v1/domain`, or create one with
   `POST /api/v1/domain`.
3. Build an [editor document](../reference/maturity-models.md#editor-document) with
   the selected `domainId`, levels, and complete hierarchy. Alternatively, parse
   an Excel workbook through `POST /api/v1/maturity-model/editor/parse-upload`.
4. Review the editor document, including generated codes, question settings,
   evidence requirements, scoring, and import warnings. Parsing a workbook does
   not save a model.
5. Submit the document to `POST /api/v1/maturity-model/editor` and keep the returned
   model `id` and `version`. It starts inactive.
6. Activate it using `PUT /api/v1/maturity-model/{id}/activate` when it should be
   available for new drafts and campaigns.

Public GET endpoints allow clients to read model definitions without a token;
authoring/editor operations require curator/admin. Use the exported workbook or
repository template for the import layout, rather than inventing a spreadsheet
column format. Import expects `.xlsx`; the old direct CSV upload route is absent.

### Excel round trip

Download `GET /api/v1/maturity-model/{id}/export.xlsx`, edit the workbook, then
use **Import Excel** in the model editor (or **Start from Excel** for a new model).
The workbook contains `Model`, `Levels`, `Dimensions`, `Modules`, `Practices`,
`Questions`, and an `Instructions` sheet with configuration examples.

Export/import preserves descriptions, level names and descriptions, item weights,
aggregation rules at every scope, dimension score mappings, gating rules, evidence
requirements, question help and required flags, boolean correct answers, choice
scores or raw values, scale labels and direction, numeric bounds and direction,
and dependencies. `modelChangelogMarkdown` can supply release notes for the
imported document; loading an existing model for editing still starts with empty
release notes. Domain selection, database IDs, activation and version lineage are
managed by the editor and save endpoint.

Keep sheet names and column headers. Dimension/module/practice sheet row order
controls structural order; Questions row order controls questions within each
practice. Levels are ordered by their explicit `number`. Child rows join using
`dimensionKey`, `moduleKey`, and `practiceKey`; dependencies use `questionKey`.
These workbook keys need no platform prefix and are separate from optional
`publicCode` overrides. Leave public codes blank to generate labels. Keys are unique
among siblings and may repeat in different branches. JSON references use workbook
keys, so public-code changes require no reference changes. Legacy code-header
workbooks remain supported. Empty branches are imported for
completion in the editor; every branch must lead to a question before saving.
Delete child rows when deleting their parent. Duplicate identifiers and broken or
ambiguous references abort the whole import with sheet/cell diagnostics.

Scoring mappings use JSON arrays; gating thresholds use numeric percentage cells;
examples and allowed values are in `Instructions`. Omitted optional columns retain
application defaults. Supplied blank numeric settings, missing text and readable
out-of-range values stay unchanged as normal blocking editor issues. Malformed
values are reported in a persistent cell/field/value error table; a failure keeps
the current draft and comparison baseline intact. Auxiliary sheets are named in
warnings, and populated unknown columns are rejected rather than silently lost.

Import into an existing model always warns before replacing the draft's structure,
scoring and release notes. Omitted items become removals; shared name, description
and domain remain unchanged. Review all differences before saving a new inactive
version. Existing versions and assessments are unchanged. A new-model import opens
the editor for review, domain selection, corrections and an explicit save.

Exports include hidden `elementKey` identities. Preserve them when editing that
source version, even when names, codes, positions or parents change. Leave them
blank for additions. The editor sends `sourceModelId` to validate identity ownership
before replacing the draft. External current workbooks without identities show
additions/removals rather than guessed matches. Creating a new model always generates
fresh identities. Migration V67 adds the persisted identity columns.

For conditional questions, use `dependsOnQuestionCode` and the optional
`dependencyCondition` JSON column on Questions. Conditions select boolean
`answers`, multiple-choice `optionIds`, or Scale `points`; any selected answer
activates the child. Preserve the option `id` values inside `questionChoices` when
editing a workbook. Existing workbooks with boolean dependencies and no condition
continue to activate on Yes. A deleted option, changed parent type, or invalid
scale point requires repairing the dependency before saving.

To regenerate the repository template after changing the workbook schema, run
from `backend`:

```bash
REGEN_TEMPLATE=true mvn test -Dtest=MaturityModelExcelServiceTest#regeneratePublicTemplateWhenEnvSet
```

`MaturityModelExcelWorkflowTest` checks the shipped template against export
headers, exercises edited workbooks and validates the editor/save conversion.
For a real persistence check, explicitly point `DB_URL`, `DB_USERNAME` and
`DB_PASSWORD` at a disposable PostgreSQL database with the current schema, then
run `MODEL_EXCEL_INTEGRATION_TEST=true mvn test
-Dtest=MaturityModelExcelPersistenceIntegrationTest`. This test validates the
schema, disables migrations and rolls back its test data.

## Update an existing model

1. Load `GET /api/v1/maturity-model/{id}/editor`.
2. Edit its content while preserving stable public codes and valid dependencies.
   Supply the complete hierarchy and the desired `changelogMarkdown`.
3. Send it to `POST /api/v1/maturity-model/{id}/versions/editor`.
4. Use the returned new ID to inspect and activate the version.

An update always creates a new inactive version, even if no assessments use the
source. `PUT /api/v1/maturity-model/{id}` has the same version-creation behavior
with the public DTO contract. Neither route replaces the source in place. Retrying
an update can create another version, so inspect the lineage if a response is lost.

The response includes `updateMode: "VERSIONED"` and the source's
`assessmentUsageCount`. Existing assessments and campaigns retain their original
model reference. Activating the new version deactivates other active versions in
that lineage; it does not deactivate unrelated models in the domain.

## Update model settings

Set the name, description, and domain during creation. To change them later,
select **Settings** on the model page as curator/admin. The modal opens with the
current details; edit them and choose **Save changes**. Cancel, Escape, or the
backdrop dismisses unsaved changes. Closing is disabled while saving.

The client sends `PUT /api/v1/maturity-model/{id}/settings` with the complete
`name`, `description`, and `domainId`, then refreshes the model header and version
list from the returned summaries. All versions receive the settings without
creating a revision or changing activation. Version editing, restored drafts,
and imported workbooks preserve the saved settings. The domain selector uses
`GET /api/v1/domain`; failed loading can be retried without losing form changes.

## Inspect and retire versions

Use `GET /api/v1/maturity-model/{id}/versions` for version history and
`GET /api/v1/maturity-model/{id}/export.xlsx` for a workbook export.
Deactivate a version with `PUT /api/v1/maturity-model/{id}/deactivate` to remove it
from active selection while preserving history.

Deleting a model version is rejected when assessments use it. Domain deletion is
rejected while models remain. Check the operation's error contract before
presenting a deletion option; deactivation is the appropriate action when the
intention is to stop new use while retaining existing results.

Module co-requisites and mutually exclusive modules are configured in the editor's
Relationships tab. In Excel, `moduleCoRequisites` and `moduleMutex` contain JSON
arrays of other module codes in the same dimension. Define each pair once or on
both endpoints; reads return both sides. Co-requisites share visibility; mutex
pairs may have zero or one visible module. The editor previews visibility changes
and rejects prerequisite conflicts, including indirect paths. Update relationship
references when changing codes manually in a workbook.
