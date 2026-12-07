# Maturity Model Editor Regression Checklist

Use this checklist when changing editor state, persistence, hierarchy operations,
or question configuration.

## Entry and persistence

- Start a new model manually and from a valid `.xlsx` workbook.
- Reject non-`.xlsx` files and show workbook parsing failures.
- Import incomplete fields, empty branches and invalid scores/weights without
  changing them; normal editor issues prevent saving and show Excel cell/row sources.
- Report malformed JSON, unsupported types, unreadable numbers, duplicate identifiers
  and broken/ambiguous references in a persistent error table. Abort without replacing
  the current draft or baseline. Retry the same file after both failure and success.
- Warn before every import during version editing, even with a clean draft: omitted
  items become removals and saving creates a new inactive version. In the editor the
  warning is in the Overview "Import from Excel" dialog, which is the confirmation;
  Import stays disabled until a file is chosen. Preserve shared
  name, description and domain; review additions/removals/scoring changes explicitly.
- Reach the import dialog's file picker, warning, Import and Cancel actions on short
  portrait and landscape screens by scrolling inside the dialog.
- Preserve supplied codes and mapping thresholds during import and draft restoration.
- Current workbooks use simple reference keys and optional public-code overrides.
  Generated labels preserve dependencies, gating/limit snapshots, evidence groups,
  module relationships and target profiles. Legacy code-header files still load.
- Exported hidden element identities survive code/name changes, reordering and
  version saves. New-model creation generates fresh identities. Duplicate, foreign
  or wrong-type identities fail at their source cell. External current workbooks
  without identities show additions/removals rather than guessed matches.
- Prevent overlapping imports and edits/saves during parsing.
- Load an existing model for version editing with public codes editable.
- Resume and discard browser drafts for both new and existing models.
- Autosave dirty documents under the existing user/model key after 500 ms.
- Preserve unload, link-navigation, cancel, and dirty-import confirmations.
- Click the header logo, the Models crumb, the model crumb or the phone back arrow with
  dirty edits: each asks once; cancelling keeps the editor open; confirming leaves and
  preserves the resumable browser draft.

## Editing

- Edit overview fields, automatic evaluation, and two to twelve scale levels.
- Set dimension weights beside overall aggregation in Scale, module weights in
  the dimension's Modules tab, practice weights in the module's Practices tab,
  and question weights in the practice's Questions tab. Child editors have no
  control for their own weight.
- Show weight controls only when the immediate parent's aggregation is Weighted
  average. Switching rules preserves configured weights; hidden unfinished weights
  do not block saving. Optional questions permit zero weight.
- Review weight errors open the parent's child tab (or Scale for dimensions) and
  focus the affected weight input. Errors on other fields open the element tab that
  holds the field; question errors open the question's side sheet at the field. Check weight editing and reordering at mobile
  and desktop widths.
- Child lists use shared column headings on desktop and labeled weights on mobile.
  Question text uses one line with an ellipsis and a full-text tooltip. Plain numbers double as drag handles
  in a narrow left column, with up/down chevrons above and below. Visible arrows support reordering;
  verify keyboard access, disabled boundary moves, visible delete buttons and delete confirmations.
- Tabs omit zero-count badges. Assessment availability in module Details retains its
  assessment exclusions and dependency alerts.
- Add, edit, move, drag, reorder, and delete dimensions, modules, practices,
  and questions.
- Toggle module visibility using Assessment availability in Details and the contents actions menu
  (⋯ or right-click);
  verify the hidden indicator and restore visibility through either control.
- Hide a module referenced by a dimension gate: show the dependency alert and
  block save until the rule is fixed or visibility restored. Any/all-child gates
  use visible modules and alert that their scope changes.
- Preserve visibility through browser drafts, version review/revert, save/reload,
  and Excel export/import. Workbooks without moduleVisible default to visible.
- Exclude hidden modules from assessment overviews, navigation, deep links,
  progress, required answers/evidence, manual/automatic evaluation, and results.
  A dimension with only hidden modules contributes no result or overall weight.
- Preserve the current selection behavior after additions and deletions.
- Generate editable codes for new items and preserve manually changed codes.
- Update dependency references when a question code changes.
- Change dimension, module, practice, and question codes in a new version and
  verify the saved version uses the new codes while the source version is unchanged.
- Clear dependency references after deleting their parent question.
- Configure Yes / No, Multiple choice, and Scale dependencies with one or more
  activation answers. Existing dependencies default to Yes.
- Prevent unsupported parent types, cross-practice, broken, and cyclic dependencies.
- Preserve choice option IDs through label/score edits, reorder, drafts, versions,
  and spreadsheet export/import; equal-scored options activate independently.
- Flag deleted activation options, reduced scales, and changed parent types for
  explicit repair. Clear conditions when removing the dependency.
- Verify inactive descendants do not block required completion or affect scoring;
  changing a parent retains the answer-clearing confirmation and accepted locks.
- Check the Question dependencies Storybook example at desktop and mobile widths,
  including long dropdown names, wrapping answer labels, and keyboard navigation.
- Configure boolean, Likert, multiple-choice, Multiple Selection, numeric,
  percentage, and open-answer questions with the existing defaults and constraints.
- Configure Multiple Selection with 1–100 labeled options and non-negative raw
  values. Reject missing/non-finite/negative values and a zero or non-finite total.
- Verify equal-valued options remain separately selectable and “None of the
  above” remains distinct from an unanswered question after assessment save/reload.

## Module prerequisites

- In Relationships, select zero or more earlier modules in the same dimension; later
  modules and modules from other dimensions are unavailable.
- Reject duplicate, missing, self and forward references through the API/import.
- Arrow moves, drag reorders and change-review reverts cannot violate dependency
  order. Allowed moves and renames preserve references by module identity.
- Hide dependents before hiding their prerequisite. Showing a dependent restores
  prerequisite visibility through the entire chain. Referenced modules cannot be
  deleted until their references are removed.
- Preserve prerequisites in browser drafts, new versions, review/revert and Excel
  round trips. Older workbooks and models start without prerequisites.
- Assessments grey out locked modules and show unmet names in desktop/mobile
  navigation. Direct practice links show the locked module overview.
- Required answers and evidence unlock dependents; optional unanswered questions,
  low scores and inactive conditional questions do not block completion.
- Incomplete prerequisites relock downstream modules while retaining their answers
  and evidence. Recompletion restores access; submission remains blocked until
  prerequisites are satisfied. Check individual and campaign assessments.
- Locked modules cannot be edited through feedback review or direct API writes.

## Co-requisites and mutually exclusive modules

- Relationships lists prerequisites, co-requisites and mutex in one tab. Only
  modules from the same dimension are selectable; invalid options explain why.
- Setting/removing a co-requisite or mutex pair from either module updates both
  endpoints. Sidebar badges summarize co-requisite groups and excluded modules.
- Showing/hiding a module changes its whole co-requisite group. Mutex switches
  preview all modules to show/hide before applying; cancelling
  leaves the document unchanged. Both mutex alternatives may be hidden.
- Block switches that hide prerequisites needed by other visible modules. Hidden
  modules are excluded from completion and score calculations.
- Reject mutex with direct or indirect prerequisites, mutex within co-requisite
  groups, mixed visibility implication conflicts, and modules requiring both
  alternatives. Permit alternatives sharing a prerequisite. Mutex is pairwise.
- Preserve both arrays through rename, reorder, drafts, review/revert, versions and
  Excel round trips. Legacy workbooks default to empty arrays. Deletion removes
  reciprocal edges, while prerequisite references still prevent deletion.
- Co-requisites/mutex add no completion locks or score operations during assessment;
  only visible modules appear and contribute to evaluation.

## Informational module badges

- Set Mandatory and select multiple Reinforces/Substitutes targets under
  Relationships → Informational badges. Hidden and later sibling modules are
  available; annotations are directional and add no reciprocal labels.
- Display the resulting badges only on the module editor page, across tabs.
  Keep the sidebar and assessment views free of these badges.
- A hidden Mandatory module stays hidden. Reinforcing/substituting prerequisites,
  co-requisites or mutex modules neither adds constraints nor changes visibility.
- Preserve badges in drafts, save/reload, versions, review/revert and Excel round
  trips. Legacy models/workbooks default to no badges.
- Rename/reorder updates target references and labels. Deleting a badge target
  removes incoming annotations without blocking deletion or retargeting another
  module after code renumbering.

## Structure layout

- Elements open on their child list: dimensions on Modules, modules on Practices,
  practices on Questions. The header breadcrumb opens each parent.
- Contents: hide leaves only "Show contents"; the state (open, pinned, width) survives
  reload. Unpinned or below 1024 px, contents open over the page and close after a
  choice or Escape. Pinned contents resize from 240 to 480 px by drag or arrow keys.
- Contents: right-click a row opens its actions; each group ends with "Add …" for its
  children; search hides the add links; drag still reorders with move limits.
- Question side sheet: "Question N of M", previous/next, Escape and Done close it; the
  question list stays usable beside it on wide screens; the open question is marked
  in the list. Importing or saving disables it.
- Opening from either the question list or the dependency graph focuses the active
  field. Closing returns focus to the opener; on phones Tab stays inside the sheet.

## Practice preview

- Preview shows every question with the questionnaire's card; questions hidden by
  their rules are disabled until test answers show them, and the count of questions
  shown and answered follows. Evidence requests follow their linked questions.
- Clear answers resets them; answers are lost when leaving the tab and never reach the
  draft, the browser draft or the saved payload.
- Changing or clearing a parent clears answers throughout its newly hidden dependency
  chain, as in the questionnaire; showing the questions again does not restore answers.
- "What this practice can give" matches the Scoring and Gating rules tabs: the
  aggregation, completion minimums (coverage only for weighted average), withhold and
  flag rules with their linked score limits, conditional questions with their hidden
  score, and N/A scores.

## Scale and scoring

- "From score to level" edits the same thresholds as each dimension's Scoring tab;
  "Use {first}’s for all" copies the first dimension's thresholds; a row that breaks
  the validation rule is flagged in the table, and Review lists the same issue.

## Review and save

- Show error counts on the correct top bar tabs.
- "Review and save" in the bottom bar opens Review on every tab; on Review it saves.
- Navigate from review issues to the correct item and focusable field.
- Review links select the intended tab directly, including mapping thresholds and
  question dependencies. Question weights open the list without opening a sheet.
- Block save while errors remain and retain non-blocking warnings.
- Create inactive models through `/api/v1/maturity-model/editor`.
- Create inactive versions through
  `/api/v1/maturity-model/{id}/versions/editor`.
- Preserve Multiple Selection option labels, order, and raw values through
  save/reload, version creation, and workbook export/import.
- Verify selected raw values are summed and normalized by the total available
  value; evaluator adjustments use the normalized 0–1 score.
- Clear the browser draft and redirect to the saved model after success.
# Text length limits

- Model, level, dimension, module, and practice names stop at 150 characters.
- Public codes stop at 64 characters.
- Descriptions stop at 2,000 characters.
- Question text and guidance stop at 500 characters.
- Multiple-choice and Multiple Selection option labels stop at 150 characters in the editor.
- Open assessment answers stop at 10,000 characters and show a live count.
- Evidence descriptions stop at 500 characters and evidence URLs at 1,000.
- Evaluator insight stops at 2,000 characters.
- Spreadsheet imports preserve overlong text as blocking editor issues; direct model
  writes exceeding a limit remain rejected with a clear validation error.

## Shared model settings

- Creation offers name, description, and domain; version editing offers release notes and evaluation settings.
- Model page Settings opens a prefilled modal for curators/admins; ordinary users have no settings action.
- Saving updates the name, description, domain label, and domain appearance across all versions without creating a version or changing activation.
- Cancel, Escape, backdrop, and the close button discard unsaved changes; closing is blocked during a save.
- Empty fields, failed domain loading, and failed saving keep the modal open with actionable feedback.
- Restoring an old browser draft or importing a workbook while editing preserves the current shared settings.

## Completion gating

- Gating tabs on practices, modules and dimensions contain minimum coverage and
  minimum included count percentages, defaulting to zero.
- Coverage gating is enabled only for weighted mean; switching methods retains
  the configured threshold. Invalid percentages block saving.
- Preserve both thresholds through drafts, review/revert, versions and Excel.
- Required and optional visible questions both count in practice completion.
  Untriggered dependencies and hidden modules do not count.
- Upper levels average direct-child included-count percentages. Withheld children
  contribute zero to completion and no score to aggregation.
- Results and exports show completion and withholding. Withheld elements have no
  score or maturity level. Equality with either minimum passes.

## Conditional gating

- Rules use version 1 with outer AND selection conditions and same-child AND
  comparisons; changing one scope must not silently change the other.
- Every selector/reference displays and stores the full hierarchical identifier.
  Parent renames, prefix swaps, hydration and revert preserve target identities.
- Deleting a target leaves a blocking reference error rather than retargeting the
  item inheriting its code. Option deletions/type changes invalidate incompatible
  answer predicates.
- Block question coverage/count, wrong units/operators, incompatible answer
  values, OR/NOT, and relative/out-of-owner/descendant references.
- Literal inputs retain invalid drafts as blocking errors. Choice predicates use
  stable option IDs even when scores/labels repeat.
- Preserve rules through drafts, source review, model versions and Excel.
- Withhold wins over all flags; referenced missing values compare false, even
  with inequality. Visible empty selections retain Any/Every/No semantics.
