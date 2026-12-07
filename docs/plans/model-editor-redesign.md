# Model editor redesign (direction A)

Status: all phases done (2026-12-07). Preview ships without computed scores (option 3
below); a scoring endpoint can follow.
Started 2026-12-06. Mockups: the "Final" and "Round 3 · A"
pages of the [model editor canvas](https://claude.ai/artifact/7yQqoKA8uo1G2L1MBTJxan).

## Goal

Give the maturity model editor the Studio look already used by the assessment flow,
without changing what can be built. Every model that the original editor can create or
version must still be creatable, with an identical saved payload.

## Principle: a new view over the same editor

The editor already separates its data from its screens:

| Layer | Files | Rule during the redesign |
| --- | --- | --- |
| Document model, mutations, validation, changes, revert, import, serialization | `editor/model/*` | No behavior change. Additive helpers only, each with unit tests. |
| State and persistence (reducer, drafts, autosave, guards, save/import calls) | `editor/state/*`, `editor/hooks/*` | No behavior change. `useMaturityModelEditor` keeps its return shape. |
| Screens | `MaturityModelEditorPage.tsx`, `MaturityModelEditorEntryChoice.tsx`, `components/*`, `steps/*` | Rebuilt or restyled. Field editors are reused where possible. |

Check before each merge: `git diff main -- frontend/src/app/maturity-models/editor/model frontend/src/app/maturity-models/editor/state frontend/src/app/maturity-models/editor/hooks`
must be empty, or every change must be listed under "Data-layer changes" below.

## What changes for users

- Studio top bar on every editor screen: logo and breadcrumb (Models / model / draft),
  the same five tabs (Overview, Scale and scoring, Structure, Target profiles, Review)
  with issue counts, "Draft saved in this browser" and account.
- Bottom bar with one action: "Review and save" on every tab; "Create inactive version"
  or "Create inactive model" on Review. Exit becomes the breadcrumb and logo, with the
  same unsaved-changes guard.
- Create model: its own page with the two existing starts (build it yourself, start
  from Excel, template download).
- Overview: model details (new model only, as today), release notes, evaluation,
  and an Import from Excel card. The always-visible import warning moves into the
  import dialog.
- Scale and scoring: levels, overall score with dimension weights, and one
  "From score to level" table for all dimensions.
- Target profiles: profile cards, the profiling decision tree, question editors and
  "Try it".
- Review: summary counts, changes with Undo/Restore, issues with links, structure
  overview linking to each module, and side cards linking back to the other tabs.
- Structure:
  - Contents panel like the assessment one: hidden shows only "Show contents";
    open as overlay or pinned beside; add dimension/module/practice; right-click or
    the row menu for open, add, move, hide, delete; drag to reorder; search.
  - Element header (type, code, change markers, location) with today's tabs.
    Practices open on Questions, modules on Practices, dimensions on Modules.
  - A question opens in a side sheet (today's modal fields and its two tabs)
    instead of a modal, so the list stays visible; previous/next question.
  - New Preview tab on practices: the questions as respondents see them, answered with
    test answers that are never saved (same question card and visibility rules as the
    questionnaire), beside "What this practice can give": the kinds of result the
    settings allow and the rules behind each. No score is calculated (see "Open decisions").

## Parity checklist (original control → new place)

| Original | New place | Notes |
| --- | --- | --- |
| Top tabs 1–5 with issue counts and error colouring | Top bar tabs | Same ids and counts. |
| Import Excel button (header) + version warning banner | Overview › Import from Excel card → dialog with the warning | Hook confirmations unchanged. |
| Exit (bottom bar) | Breadcrumb, logo | `cancel` and leave guard unchanged. |
| Continue (bottom bar) | Tabs; bottom bar goes to Review | Continue order no longer needed. |
| Save / Create (Review) | Bottom bar on Review | Stays enabled; with errors it shows the notice and opens Review, as today. |
| Notices, draft error | Below the top bar on every tab | Same component. |
| Entry choice page | Create model page | Same handlers. |
| Overview fields | Overview cards | Same fields per mode. |
| Scale: levels, aggregation, dimension weights | Scale and scoring | Same field components. |
| Dimension › Scoring › mapping thresholds | Scale and scoring table **and** dimension Scoring tab | Same data in two places. |
| Target profiles: list + editor, tree, questions, try | Cards, tree, question editors, Try it | All limits and confirmations kept. |
| Review: changes, counts, summary rows, activation note, issues | Review dashboard | `ChangesPreview` logic reused. |
| Model outline (search, expand/collapse, drag, menu, hidden badge, relationship badges) | Contents panel | Same commands. |
| Element editors and their tabs | Element header + same tabs | Same field components. |
| Question modal (details, dependencies) | Side sheet: tabs "Question" and "Show only when" | Edits apply live, as today. Same field ids. |
| Element "Back to …" link | Breadcrumb of parents in the element header | |

## Tests

Run from `frontend/`: `yarn typecheck`, `yarn lint`, `yarn test`, and
`npx playwright test tests/browser/modelEditor*.spec.ts` (mocked API, no backend).

1. **Unit (existing).** All pass. Three tests that read the old components' internals
   were moved to the new structure, keeping what they check:
   - `editorImport.test.mts` "both file pickers reset…": the editor's picker is now in
     the import dialog; the test checks the input resets and the dialog forgets the file
     after each attempt, and that importing disables the form.
   - `modelSettings.test.mts`: mocks for the new Overview imports only.
   - `logoHomeNavigation.test.mts`: the fake link gains `getAttribute`, plus a check
     that links which confirm on their own are not confirmed twice.
2. **Feature-complete fixture:** `frontend/tests/fixtures/richEditorModel.json`.
3. **Browser parity** (`tests/browser/`, driver `drivers/modelEditorDriver.ts`,
   goldens `golden/round-trip.json` and `golden/build.json`, recorded on the original
   design):
   - `modelEditorRoundTrip.spec.ts`: open the fixture as a new version, visit every
     tab, element, element tab and question, save. Payload equals the golden.
   - `modelEditorBuild.spec.ts`: build a model from scratch through every kind of
     control. Payload equals the golden. Only label changes were needed in the spec
     ("Release notes", "Show only when", profiling field names).
4. **Browser, new behaviour** (`modelEditorRedesign.spec.ts`): import dialog without a
   second confirmation; leave guard from the Models crumb, logo and model crumb;
   bottom bar to Review; Review issue links (field on a non-default tab, question field
   in the side sheet); "Open" from Review; copying thresholds; Make first and Try it;
   default tabs and the element breadcrumb; contents hide/show/persist/unpin;
   right-click menu and inline "Add practice"; contents on a phone; question sheet
   previous/next, list beside it, Escape; Preview answers showing and hiding questions,
   Clear answers, the outcomes list, and saving after test answers giving the golden payload.
5. **Unit tests for new helpers:** `mappingThresholds.test.mts`, `reviewSummary.test.mts`,
   `practiceOutcomes.test.mts`.
6. **Manual:** screenshots at 1440, 1280 and 390 px in `.playwright-mcp/model-editor/`.

## Phases

| # | Phase | Status |
| --- | --- | --- |
| 0 | Safety net on the original design: fixture, mocks, round trip and build goldens | Done |
| 1 | Shell: top bar, bottom bar, notices, import dialog, leave guard | Done |
| 2 | Create model page, Overview | Done |
| 3 | Scale and scoring | Done |
| 4 | Target profiles | Done |
| 5 | Review | Done |
| 6 | Structure: contents panel, element header and tabs, question sheet | Done |
| 7 | Preview tab | Done without computed scores (option 3) |
| 8 | Phone layout, regression checklist update, remove unused old code | Done |

## Areas more likely to break or that differ more

- **Default tab change (found and fixed).** Elements open on their child list instead
  of Details. Review issues without a `tab` (names, descriptions, codes) relied on
  Details being first. `model/issueNavigation.ts` chooses the tab and question section
  before rendering; the page and sheet focus the field after mounting, without timers
  or simulated tab clicks. Question weight issues stay in the list. Covered by
  `modelEditorRedesign.spec.ts` and `modelEditorRegression.spec.ts`.
- **Contents panel (restyled model outline).** Same commands, drag, keyboard
  reordering, move limits and confirmations; new are right-click, inline "Add …"
  links, pin/hide/resize and the saved panel state (`localStorage`
  `maturity-model-editor:contents:v1`). Drag was not re-tested by hand at 390 px.
- **Question side sheet (replaces the modal).** The page behind stays usable on wide
  screens. Opening focuses the active field, Escape closes the sheet, and closing
  restores focus to its opener. Below 640 px it covers the screen and contains Tab
  navigation. It is rendered inside the editor's `fieldset`, so importing or saving
  disables it like the rest. Below 1280 px it overlays the page.
- **Thresholds in two places.** The Scale table and the dimension Scoring tab edit the
  same `mappingRules` through the same helpers (`mappingThresholds.ts`).
- **Import entry point.** The warning moved from a banner on every tab into the dialog,
  and the dialog counts as the confirmation (`importWorkbook(file, { confirmed: true })`).
  The Create page and the hook's other confirmations are unchanged. The dialog scrolls
  within the viewport, including on short phones and in landscape.
- **Exit.** No Exit button; leaving uses the breadcrumb, logo or phone back arrow with
  the same guard and keeps the browser draft.
- **Target profiles layout.** List-and-detail became cards; limits, placeholder options
  and confirmations kept. The first question is chosen with "Make first" on a question
  instead of a select. Profiling default texts are now translated (English unchanged).
- **Translations.** New strings in `en.json` and `pt-PT.json`; 23 keys the old screens
  used were removed. `node scripts/check-messages.mjs` passes.

## Differences from the original, by choice

- Bottom bar: "Review and save" replaces "Continue to next step".
- Issue counts stay on every top tab (the mockup showed one only on Review).
- "Use {first dimension}’s for all" in the score-to-level table is new.
- Review adds a structure overview with issue and change marks per module.
- Expected level stays a select (the mockup showed chips); the overall rule is a
  labelled select (the mockup used an inline sentence).
- Not built: "Draft release notes from changes".

## Open decisions

- **Preview results.** Practice scoring lives in the backend: `MaturityScoringService`
  plus the practice evaluation inside `AssessmentService` (about 3,000 lines, working on
  saved entities). Options:
  1. A backend endpoint that scores one draft practice from test answers and returns
     the steps (exact, same code as real results; needs approval and a refactor that
     lets the evaluation run on unsaved data).
  2. A TypeScript copy of the practice evaluation (no backend change; can drift from
     real results, which matters for traceable results).
  3. Preview without computed results: what people see with test answers, and the
     rule-based list of what the practice can give.
  **Decided 2026-12-07: 3 for now.** 1 remains the way to add the score, the steps
  that produced it and which rules matched. The outcomes list is read from settings
  only (`model/practiceOutcomes.ts`) and follows `docs/gating-rules.md`; if the
  scoring rules change there, update it.
- **Questionnaire wording (found while building Preview, not changed).** A question
  hidden by a branching rule shows "Dependency needs attention." to respondents,
  because the card's message only understands the older single-parent dependencies.
  Preview shows the same text, since it reuses the card.

## Data-layer changes

All additive; the existing behaviour is unchanged unless stated.

- `hooks/useMaturityModelEditor.ts`
  - `importWorkbook(file, { confirmed })`: skips `window.confirm` when the import dialog
    already showed the warning.
  - `selectIssue`: selects the step and element; view selection and field focus live in
    the page and element editors rather than querying and clicking the rendered tabs.
- `model/issueNavigation.ts` (new): maps review issues to element tabs and question
  sections. This is view state only and never enters drafts or saved payloads.
- `assessment/assessmentFlowUtils.ts`: extracts `pruneDisabledPracticeData` so Preview
  and the questionnaire clear hidden dependent answers and justifications with the
  same rules, including dependency chains.
- `hooks/useUnsavedNavigationGuard.ts`: skips links marked
  `data-navigation-guard="page"`, which confirm on their own (top bar crumbs and logo).
- `model/mappingThresholds.ts` (new): threshold helpers shared by the dimension field
  and the Scale table.
- `model/reviewSummary.ts` (new): Review's structure overview and issue paths.
- `model/practiceOutcomes.ts` (new): Preview's "What this practice can give".
- `model/gatingRuleLabels.ts`: `conditionalSummary` moved here from `GatingRuleField.tsx`
  (unchanged) and `stateRuleSummary` added, so the Gating tab and Preview share wording.
- `model/scoreLimits.ts`: `linkedScoreLimits` lists the valid limits of one flag rule.
- Shared assessment components: `AssessmentTopBar` tabs accept `countLabel`,
  `countTone` and `title`; `AssessmentNextBar` accepts the `save` icon.
