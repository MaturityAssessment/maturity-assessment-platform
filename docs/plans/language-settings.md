# Language settings execution plan

Updated 5 December 2026. **L01–L12B are verified and complete; no slices remain.** Work is on `feat/language-settings` in `/home/renato-desktop/maturity-assessment-platform`. No additional worktree or task branches are needed. Portuguese remains development-only pending release acceptance. Verification does not authorize deployment, merging or publication.

## Instructions for each run

1. Read this short plan, then **only the requested slice card** in the [reference](./language-settings-reference.md#remaining-slice-cards). For “next task”, choose the first unfinished slice whose dependencies are complete. L07 means L07A and L07B; prefer an explicit slice ID in the request. Honor a user request for broader work.
2. Check branch/status and read that slice's entry files and immediate callers. Search the [inventory](./language-settings-inventory.md) for its owner ID or path only when locating coverage or an error contract. Read the relevant reference section when its rules apply.
3. Do not routinely read the full inventory, reference, [completed evidence](./language-settings-completed.md), both catalogs, prior transcripts, all browser scripts or unrelated feature trees. Search catalog namespaces/keys and inspect bounded sections. Reuse nearby terminology; consult the reference glossary for new terms. Expand reading when an actual dependency or failure requires it.
4. Name the intended slice and its checks before editing. Include its visible text, validation, accessibility and display helpers in both languages. Target one workflow and roughly 10–20 production files; this is a sizing signal, not a hard limit. Keep necessary caller changes together. If a slice is still too large, record a coherent smaller part and its remainder instead of growing the run silently or leaving broken call sites.
5. Protect existing working-tree changes; finished work may not yet be committed. Do not reset, restage or commit someone else's changes. Do not redo L01–L06 or redesign the established foundation. Work sequentially; do not introduce delegation or extra branches for this plan.
6. Run the proportionate checks below once the change is stable. Repeat checks only after relevant edits, failures or unresolved concerns. Finish with the short handoff; do not append another long completion narrative.

Keep tool output bounded too: use search matches/file ranges, retain long check logs locally when useful, inspect failures, and report concise results rather than printing full passing logs. These rules limit new reading and repeated work; they do not erase already supplied conversation or establish a credit budget.

## Rules that apply to every slice

- Use the existing `next-intl` provider, cookie action and two JSON catalogs. European Portuguese is the default language (updated 8 December 2026); saved language preferences are respected, and English remains supported and the fallback for missing translations. No framework upgrades, custom translation engine, locale routes or new preference stores.
- Translate application-authored interface text, including errors and accessible names. Keep complete messages and stable keys/parameters. Existing authored content, generated assistant replies, emails and report/export contents stay unchanged.
- Language changes must preserve routes, input, pending files/saves, draft/undo state, permissions, editing leases and assistant threads. Translate at display time; keep data-fetching and persistence effects independent of translation functions.
- Preserve scores, canonical identifiers, API payloads, timestamp/timezone meaning and numeric input parsing. Backend changes are limited to necessary stable error codes/parameters with unchanged business behavior and focused contract tests.
- Authenticated Language stays between Account and Password. Save leaves that dialog open; public Save closes its language-only dialog. Preserve the existing focus, Cancel, failure and password behavior.
- Do not refactor unrelated code or add abstractions solely to isolate tasks. Record unrelated findings briefly for L12A. Fix a defect within a slice when it blocks correct localization or state preservation; explain the added scope.

See the [conventions](./language-settings-reference.md#implementation-conventions) only when needed. The reference is authoritative for detailed formatting/content boundaries.

## Completed and user-validated milestones

| Task | Status | Implemented coverage | Verification record |
| --- | --- | --- | --- |
| L05 | Complete; user validated — 2 Dec 2026 | Dashboard, domains, model catalog, model/version details and draft selection | [L05 evidence](./language-settings-completed.md#l05-completion-evidence-and-l06-handoff) |
| L06 | Complete; user validated — 2 Dec 2026 | Assessment setup, respondent/shared work, evidence, profiling/team controls, review/results, logs and tours | [L06 evidence](./language-settings-completed.md#l06-completion-evidence-and-l07-handoff) |

The user confirmed validation of the listed L05/L06 pages on 2 December 2026. Implementation, automated verification and user page review are complete for these milestones. L07A and L07B are verified; L07 is complete. L08A and L08B are verified; L08 is complete. L09A and L09B are verified; L09 is complete. L10A, L10B and L10C are verified; L10 is complete. L11, L12A and L12B are verified and complete. L12B includes the integrated production, Storybook, browser, backend-contract and live auth/collaboration verification; see its archived evidence for the tested revision and limits.

## Remaining slices

Status starts as **not started** for every row. Update a row when its slice is verified; a parent milestone completes only when all its slices are done. Dependencies below are implementation dependencies, not instructions to reread earlier work.

| Slice | Bounded deliverable | Depends on | Status |
| --- | --- | --- | --- |
| [L07A](./language-settings-reference.md#l07a-evaluation-queue-and-overview) | Evaluation queue, overview and navigation | L06 complete | [Complete — 2 Dec 2026](./language-settings-completed.md#l07a-completion-evidence-and-l07b-handoff) |
| [L07B](./language-settings-reference.md#l07b-evaluation-review-workspace) | Review controls, feedback and agent-report interface | L07A | [Complete — 2 Dec 2026](./language-settings-completed.md#l07b-completion-evidence-and-l08a-handoff) |
| [L08A](./language-settings-reference.md#l08a-organization-workspace) | Organization overview, details, people and history display | L04 complete | [Complete — 2 Dec 2026](./language-settings-completed.md#l08a-completion-evidence-and-l08b-handoff) |
| [L08B](./language-settings-reference.md#l08b-organization-access-and-invitations) | Invitations, member/access actions and shared-start dialogs | L08A | [Complete — 2 Dec 2026](./language-settings-completed.md#l08b-completion-evidence-and-l09a-handoff) |
| [L09A](./language-settings-reference.md#l09a-campaign-creation-and-management) | Campaign list, creation, settings, invitations and participants | L06 complete, L08B | [Complete — 3 Dec 2026](./language-settings-completed.md#l09a-completion-evidence-and-l09b-handoff) |
| [L09B](./language-settings-reference.md#l09b-campaign-results-and-charts) | Progress/results, chart labels and summaries | L09A | [Complete — 3 Dec 2026](./language-settings-completed.md#l09b-completion-evidence-and-l10a-handoff) |
| [L10A](./language-settings-reference.md#l10a-editor-shell-and-basic-fields) | Editor shell, basic metadata, scale and structure fields | L05 complete | [Complete — 3 Dec 2026](./language-settings-completed.md#l10a-completion-evidence-and-l10b-handoff) |
| [L10B](./language-settings-reference.md#l10b-editor-rules-and-dependencies) | Rule/dependency/weight/badge controls and presentation | L10A | [Complete — 3 Dec 2026](./language-settings-completed.md#l10b-completion-evidence-and-l10c-handoff) |
| [L10C](./language-settings-reference.md#l10c-editor-validation-import-and-review) | Validation, import notices, change review and target profiles | L10B | [Complete — 5 Dec 2026](./language-settings-completed.md#l10c-completion-evidence-and-l11-handoff) |
| [L11](./language-settings-reference.md#l11-administration) | User/assessment administration and action feedback | L04 complete | [Complete — 5 Dec 2026](./language-settings-completed.md#l11-completion-evidence-and-l12a-handoff) |
| [L12A](./language-settings-reference.md#l12a-consistency-and-release-blockers) | Coverage/terminology consistency and bounded release blockers | L07–L11 complete | [Complete — 5 Dec 2026](./language-settings-completed.md#l12a-completion-evidence-and-l12b-handoff) |
| [L12B](./language-settings-reference.md#l12b-release-verification) | Integrated verification and release evidence | L12A | [Complete — 5 Dec 2026](./language-settings-completed.md#l12b-completion-evidence-and-release-handoff) |

Use the displayed order by default. L08A, L10A and L11 may start earlier once their dependencies are complete. Completed milestone evidence is [archived](./language-settings-completed.md); do not recreate it.

## Verification by change

Run commands from `frontend`. Retain meaningful tests for data/state boundaries; do not add tests that merely mirror label replacements.

| Change | Required verification |
| --- | --- |
| Documentation only | Check links, task ownership, preserved scope and `git diff --check`; no application builds/tests. |
| Each code slice | At the stable endpoint: `yarn check:messages`, `yarn typecheck`, `yarn test`, and lint the changed runtime/story files. Catalog checks cover all current keys. |
| Feature interface | One focused English/Portuguese check of the affected flow, including a representative error and unsaved state where applicable. Check narrow layout when labels/layout change. Reuse an applicable checkpoint; otherwise extend the feature's existing check or record a repeatable manual check. |
| Shared provider, Settings, auth, hooks or presentation helper | Also rerun the specific earlier checkpoint(s) whose contracts changed. Shared type/caller compilation alone does not require the entire browser suite. |
| Backend error code/parameter | Focused affected service/advice/controller tests. Broaden only if changed behavior or failures justify it; no routine clean rebuild of the entire backend. |
| Production/Storybook | Production build once at the end of L07, L08, L09, L10 and L11, or earlier for dependencies, server/client boundaries, locale plumbing or deployment changes. Build Storybook when stories, shared story components/provider or their dependencies change, and at L12B. Use the same current production build for multiple applicable checkpoints. |
| L12B | Full lint, standard production and Storybook builds, browser regression and required backend/integration checks. Resolve release blockers; record material unverified integration explicitly. |

During development, targeted browser checks can use a current dev server; production verification must use the current build. Do not rebuild just to switch between checkpoints. Fixtures prove UI/state contracts, not live backend collaboration. Programmatic clicks bypassing inert backgrounds are state-isolation tests, not normal user-interaction evidence.

**L12A resolved the known release blockers:** the two prerequisite-helper lint violations are corrected without rule changes; full lint and standard production/Storybook builds pass. The narrow workspace header, Portuguese validation fragment, remaining result labels and transient submission-URL assertion are corrected. See the [L12B checklist](./language-settings-reference.md#l12b-release-verification) for integrated release verification; a diagnostic `--no-lint` build is not a green standard build.

## Short handoff and upkeep

Update this plan's slice row and the single current handoff below. Update only affected inventory rows when ownership/contracts change. Keep future evidence to five bullets, roughly 150 words, per slice; append it to the completed record when verified. Cite checks and meaningful limitations, not every command or explored approach. Completed evidence is never required startup reading.

```text
Slice/status: ID; complete or exact remaining part
Changed: workflow, shared interfaces and relevant files
Verified: checks actually run and outcomes
Open: blocker/limitation, or none
Next: one slice ID and any necessary context
```

**Current handoff:**

```text
Slice/status: Portuguese-default and role-label follow-ups complete — 8 December 2026; L12B evidence remains archived in the completed record.
Changed: pt-PT remains the default with saved preferences respected. USER displays as Interlocutor in both languages; CURATOR displays as Assessor/Avaliador, following the user's corrected mapping. Updated account menus/settings, administration roles/help, studio navigation and tours. Generic users, organization membership, identifiers and permissions remain distinct.
Verified: catalogs, typecheck, all 86 unit tests, changed-runtime/story lint, production and Storybook builds, and diff checks. L11 administration browser checkpoint passed, including bilingual role edits with canonical payloads and retained drafts. Additional browser checks passed all three roles in EN/PT, generic user headings, role filters, account/settings labels and 360px layouts. Earlier DEFAULT_LOCALE checkpoint passed fresh PT responses and persisted language changes.
Open: No blocker for these requests. Browser API fixtures do not verify deployed services. The broader Settings script still has an outdated “Build manually” editor selector; its full run remains unverified.
Next: None for these requests. No deployment, merge or publication performed.
```

There is no next implementation slice. Preserve the completed work and its evidence when reviewing release acceptance.

The original 10–18 working days was a human development estimate, not an AI run-time or credit budget. Compare future runs by slice scope and verification, not by equal task numbers. This plan cannot infer credits from commit timestamps.
