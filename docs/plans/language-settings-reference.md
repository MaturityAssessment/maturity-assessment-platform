# Language implementation reference

Lookup reference for the [execution plan](./language-settings.md). Read only the section needed for the current slice. The execution plan owns task status, run boundaries and verification policy. This reference owns stable implementation conventions and focused slice cards; the [inventory](./language-settings-inventory.md) owns source/error-contract lookup; the [completed record](./language-settings-completed.md) owns historical evidence.

## Established foundation

L01–L06 are complete. Keep Next.js 14.2.5/React 18 and pinned next-intl 4.16.2. Do not reinstall, re-evaluate or rebuild the language system unless the current task identifies an actual defect.

- `frontend/messages/en.json` and `pt-PT.json`: English source keys, matched Portuguese keys/ICU arguments, explicit recursive English runtime fallback. Add keys with their feature; no placeholder catalogs or split files per task.
- `frontend/src/i18n/{config,request,actions,messages,types.d}.ts`: supported locales, request/cookie resolution, persistence, allowlisted loading/fallback and message-key typing. `requestError.ts` maps stable error codes; feature-specific remedies may use the feature namespace.
- `frontend/src/config/app.mjs`: shared `/filipevm` deployment base. `maturity_locale` is a one-year, path-scoped, SameSite=Lax browser preference, Secure under HTTPS. Default Portuguese (Portugal); no browser auto-detection, account/database preference or cross-tab synchronization.
- Root layout supplies HTML language/metadata and an unkeyed `NextIntlClientProvider` above `AuthProvider`. Cookie writes rerender through the Server Action; no extra refresh/revalidation or full reload. Reading the cookie makes routes dynamic; do not disable data caching globally. `global-error.tsx` safely starts in Portuguese outside the root provider and recovers the cookie after hydration.
- `components/settings/LanguageSettings.tsx` and `SettingsButton.tsx` reuse shared Modal; authenticated `components/account/SettingsDialog.tsx` keeps Language between Account and Password. Account Save stays open, public Save closes. Cancel resets only the pending language; a failed write preserves selection for retry. Closing discards unapplied selection. Pending writes guard duplicates/dismissal.
- Settings remains available before login and through password/profile/organization gates. Shared Modal uses Headless UI. Preserve keyboard focus/return, password fields, active conversations and existing access restrictions.

## Implementation conventions

Use next-intl directly in components and pass narrow translators/formatters into presentation helpers. Stable code/key plus parameters belongs in durable validation/notification state; render text in the current locale. Keep translator identity out of data-fetching, autosave, draft persistence, lease and assistant initialization dependencies. Preserve React/data keys, tour targets/versions and route/query state when labels change.

Use semantic shallow keys, complete ICU messages, named arguments and numeric plural values. Avoid joining grammatical fragments or parsing translated strings to recover data. Rich links/emphasis use supported named tags. Translate headings, options, tooltips, alt/title/placeholder text, errors, announcements and confirmations alongside the control. Browser-owned file/date pickers and before-unload wording remain browser behavior; corrective application guidance must be available on screen.

Namespaces: `common` for unambiguous shared actions/roles/metadata; existing `settings`, `navigation`, `auth`, `dashboard`, `domains`, `models`, `assessment`, `evidence`, `assistant`, `tours`, `errors`; remaining slices introduce `evaluation`, `organization`, `campaigns`, `editor`, `admin` as needed. Reuse an existing message only when its meaning matches. Do not reorganize all catalogs during a feature pass.

Keep shared helpers below application components in the dependency direction. Avoid importing an application-specific translator type into a general library. Once the final UI caller migrates, remove temporary duplicated English UI branches; retain explicitly separate English report behavior. Do not create a global translation service or generalized preference abstraction to solve this.

### Formatting and content boundaries

- Use locale-aware display formatting and existing precision. `3.5 / 5` becomes `3,5 / 5`; percentages distinguish ratios (0–1) from percentage values (0–100). Preserve scoring, rounding used by rules, numeric input steps/parsing and serialized answers. Never split a formatted score string to recover the score/scale.
- Preserve browser-local timestamp meaning, offset-bearing campaign deadlines, offset-free API LocalDateTime values and calendar-only dates. Do not append `Z` to timestamps or change timezone policy. Existing assessment date helpers demonstrate the calendar-date boundary; the [API conventions](../../backend/docs/api/conventions.md) define timestamp contracts.
- Translate chart axes, legends, tooltips, SVG/accessible summaries, wrapper text and application fallbacks. Preserve authored names/data, chart order and filters. Update labels without refetching.
- Preserve authored model/domain/organization/campaign/profile names, questions/options/help/scale endpoints, evidence/notes/files, feedback, answers, changelogs and historical text. Built-in boolean UI labels translate; stored booleans and N/A sentinels do not change. Editor default maturity levels and synthesized legacy evidence requirements are model data, not UI copy.
- Exclude report/export bodies, workbook schemas/templates, emails, generated assistant replies, system prompts, agent/report JSON, diagnostics and developer documentation. Translate their on-screen controls/errors. Keep UI formatters independent of `assessmentResultsExport*`, `campaignResultsExportClient.ts` and report/insight generation inside `AgentReportPanel.tsx`. Explicit English report helpers introduced in L06 are intentional.
- Known server errors map by code, never English text. Broad validation/rejection codes need an operation-specific localized remedy. Add an additive code/parameter only where a generic fallback would lose necessary corrective information; keep status, authorization and business behavior stable and test the affected contract. Do not build backend translation infrastructure.

### Working Portuguese glossary

Keep concise European Portuguese and sentence case. Correct wording in the owning catalog keys rather than creating variants per task. The glossary records existing working conventions, not a new product interview.

| English meaning | Portuguese (`pt-PT`) | Usage |
| --- | --- | --- |
| Settings / Account / Language | Definições / Conta / Idioma | Settings sections and triggers. |
| Password / Sign in / Sign out | Palavra-passe / Iniciar sessão / Terminar sessão | Include temporary-password guidance. |
| Save / Cancel / Retry | Guardar / Cancelar / Tentar novamente | Reuse only where the action has the same meaning. |
| User / Member | Utilizador / Membro | Account identity versus organization membership. |
| Assessor / Interlocutor | Avaliador / Interlocutor | Display names for platform roles `CURATOR` / `USER`; keep API role values. |
| Organization / Platform admin / Organization admin | Organização / Administrador da plataforma / Administrador da organização | Keep organization membership separate from platform roles. |
| Maturity model / Model library | Modelo de maturidade / Biblioteca de modelos | Authored model names remain unchanged. |
| Assessment | Avaliação | The respondent's assessment and its answers/results. |
| Evaluation / Review / Evaluator | Revisão / Revisão / Revisor | Specialist review of an assessment; separate keys from assessment terminology. |
| Dimension / Module / Practice / Question / Answer | Dimensão / Módulo / Prática / Pergunta / Resposta | Translate element types and wrappers, not authored content. |
| Evidence / Evidence requirement | Evidência / Requisito de evidência | Evidence item names/descriptions stay authored. |
| Score / Maturity level / Withheld score | Pontuação / Nível de maturidade / Pontuação não divulgada | Preserve score calculations and authored level names. |
| Target profile / Profiling | Perfil-alvo / Definição do perfil | Distinguish from the user's account profile. |
| Draft / Submit / Pending review | Rascunho / Submeter / A aguardar revisão | UI labels for canonical assessment states. |
| Changes requested / Completed | Alterações solicitadas / Concluído | Agree grammatical gender in each complete message. |
| Campaign / Participant / Invitation / Deadline | Campanha / Participante / Convite / Prazo | Preserve campaign/organization names and timestamps. |
| Not applicable / Yes / No | Não aplicável / Sim / Não | Full accessible text; retain stored booleans and N/A sentinel. |

## Remaining slice cards

Source paths below are relative to `frontend/src` unless stated otherwise. Entry files locate the workflow; follow only necessary imports/callers. The inventory retains parent IDs: search L07 for L07A/B, L08 for L08A/B, and so on. Every slice includes both languages, its own accessibility/validation text, cheap code checks and the relevant focused interaction check from the execution plan. The cards add specific boundaries and completion evidence; they do not require reading other cards.

## L07A Evaluation queue and overview

**Start:** `app/evaluate/{page.tsx,EvaluationQueuePanel.tsx,[id]/page.tsx}`, `app/assessment/evaluation/{EvaluatorOverview,EvaluationNavigation}.tsx`. Namespace: `evaluation` plus existing shared messages.

Translate queue filters/status/actions, overview/navigation, loading/empty/error states and associated presentation helpers. Keep review-control internals for L07B. Preserve filters, assignment identity and permissions. Done: both-language queue/open/navigation journey, locale switch retains filters and route without refetch. Compile necessary shared-helper callers in the same increment. L06 assessment results/helpers are already localized; reuse them.

## L07B Evaluation review workspace

**Start:** `app/assessment/evaluation/{EvaluationPanel,EvaluationReviewQueue,EvaluationSummaryPanel,QuestionEvaluationControls,EvidenceReviewList,AgentReportPanel}.tsx`, `useEvaluation.ts`, `evaluationModel.ts`, `evaluationState.ts`.

Translate review controls, fixed agent/report interface, feedback/errors and display summaries. Keep generated content, scoring/override logic and report serialization unchanged. Store issue identities rather than translated strings. Done: locale change retains unsaved review notes/scores/selection and assistant thread; review/return/completion payloads stay canonical; report content remains independent of UI locale. Complete L07A first. At L07 completion, run one current production build.

## L08A Organization workspace

**Start:** `app/organization/{page.tsx,details/page.tsx,people/page.tsx,history/page.tsx}`, `organizationView.ts`, `components/{OrganizationShell,SideCards,AssessmentSections}.tsx`.

Translate workspace/read views, details editing, history wrappers, people filters/labels and their feedback. Reuse L06 assessment UI. Access/membership/invitation action internals belong to L08B; keep their shared calls compiling. Done: member/admin views retain filters and unsaved details across language changes; authored names, history content and data access are unchanged.

## L08B Organization access and invitations

**Start:** `app/organization/components/{MemberPanel,InviteDialog,NeedsDecision,StartTeamAssessmentDialog}.tsx`, `useOrganizationPeople.ts`, `useOrganizationAssessments.ts`, relevant `api/organizations.ts` error consumers.

Translate membership/access actions, invitations and shared-start dialogs. Reuse L04 entry-point codes; inspect only remaining management contract gaps in the inventory. Done: localized recoverable errors, retained invite/member input, unchanged last-admin/affiliation/access behavior and request payloads. Complete L08A first. Run focused backend contracts only if codes change, and one production build at L08 completion.

## L09A Campaign creation and management

**Start:** `app/campaigns/{page.tsx,CampaignsPanel.tsx,new/page.tsx,campaignForm.ts}`, `[id]/{page.tsx,CampaignSettingsTab,CampaignInviteDialog,CampaignParticipantsTab}.tsx`.

Translate lists, creation, settings, invitations and participant administration with their own validation/notices. Preserve exact model version, mode, organization/participant identities, deadline input parsing and lifecycle rules. Chart/results presentation belongs to L09B. Done: both-language creation/management flow retains draft input, selected targets and errors without extra writes. Requires completed L06 and L08B.

## L09B Campaign results and charts

**Start:** `app/campaigns/[id]/{CampaignOverviewTab,CampaignResultsTab,CampaignPaceChart,CampaignStageChart}.tsx`, `campaignFormat.ts`, `app/campaigns/{campaignStages.ts,CampaignProfileEditor.tsx}`.

Translate progress/results/profile controls, chart/SVG labels and display formatting. Keep canonical profile values, aggregation, date/ratio meaning, and exported workbook contents unchanged. Done: both-language summaries/axes/tooltips, narrow layout, retained selections, explicit unchanged export check if shared export helpers changed. Complete L09A first; one production build completes L09.

## L10A Editor shell and basic fields

**Start:** `app/maturity-models/editor/{MaturityModelEditorPage,MaturityModelEditorEntryChoice}.tsx`, `components/{EditorChrome,FormFields}.tsx`, `steps/{OverviewStep,ScaleStep}.tsx`, basic structure/list/question fields under `steps/structure/`.

Translate shell, metadata, scale and basic structure controls with their field-level validation. Rule/dependency subcontrols belong to L10B; central document validation/import/review belongs to L10C. Preserve draft/undo/node identity, authored defaults and serialized model content. Done: unsaved basic editor changes survive locale updates; opening/selecting/reordering nodes does not change semantics. L05 is complete. Further subdivide the basic structure group if its actual dependency set exceeds a coherent run.

## L10B Editor rules and dependencies

**Start:** rule/weight/aggregation/mapping/gating/score-limit components in `app/maturity-models/editor/components/`; `steps/structure/{ModuleRelationshipsField,ModuleBadgeFields,QuestionDependenciesPreview}.tsx`; corresponding presentation helpers under `model/` and `lib/questionDependencies.ts`.

Translate rule controls, messages and summaries without changing evaluation, branching or validation outcomes. Finish migrating shared UI helpers and remove temporary English UI fallback paths only when their UI callers are migrated. Preserve explicit report helpers. Done: representative nested rules and an invalid configuration retain selected values/error meaning across locale changes; canonical values and rule outcomes match. Complete L10A first; use existing rule tests rather than reproducing scoring tests.

## L10C Editor validation import and review

**Start:** `app/maturity-models/editor/model/{editorValidation,editorImport,editorChanges}.ts`, `components/{ChangesPreview,EditorNoticeView}.tsx`, `steps/{ReviewStep,TargetProfilesStep}.tsx`, notice production in `hooks/`.

Translate central document/import errors, review/change summaries and target-profile authoring. Earlier slices own their field-level errors; do not repeat them. Keep validation results as issue codes/parameters where necessary. Done: import errors and unsaved profile/change-review state survive switching; authored defaults, workbook schema, drafts/revert/undo and navigation guards are preserved. Complete L10B first; run one production build at L10 completion. Build Storybook if affected editor stories/components changed.

## L11 Administration

**Start:** `app/admin/{page.tsx,users/page.tsx,assessments/page.tsx,assessments/AssessmentsPanel.tsx}` and direct action helpers. Namespace: `admin` plus existing auth/error/shared keys.

Translate user provisioning/approval and assessment administration, action confirmation, validation and feedback. Preserve role/access decisions, temporary-password delivery and account state; email bodies remain excluded. Done: administrator actions/errors translate, unsaved input survives a locale change, request payloads and permissions are unchanged. L04 is complete; run focused backend tests only for changed contracts and one production build at L11 completion.

## L12A Consistency and release blockers

All feature slices must be complete. Compare affected UI/source against inventory ownership; check terminology, accessible text, residual English UI fallbacks and temporary application-specific type dependencies in shared helpers. Reuse the catalog validator; do not write a second extraction/translation platform or broadly refactor existing tests.

L07B visual finding: the existing practice-workspace `TopNavbar` in `AssessmentFlow.tsx` crowds the model title/subtitle and save/retry actions at 390px, especially in Portuguese with a save error. Correct the shared header layout here; L07B controls remain reachable through the practice scroller.

Resolve the documented baseline lint violations in a bounded change without disabling rules. Review remaining findings and fix release-affecting defects with targeted checks; list any nonblocking follow-up separately. Done: feature coverage is accounted for, baseline checks can run normally, and L12B has a short exact checklist rather than an implementation backlog. If a substantial missing area is discovered, give it an explicit slice and complete it before release verification.

## L12B Release verification

Run the cheap checks, full `yarn lint`, standard `yarn build`, `yarn build-storybook` and relevant backend checks. Use one current standalone output for the full applicable browser suite. Verify English/Portuguese entry/gates, Settings persistence/focus, discovery, individual/shared assessment, evaluator, organization/campaign, editor and administrator journeys, including narrow layouts, unsaved values, files/leases, dates/scores and excluded outputs.

Use live backend integration where available; fixture-only results cannot establish real collaboration/auth behavior. Record a material missing integration check and do not claim it passed. Fix discovered defects, then repeat affected checks; broader reruns need changed shared behavior or unresolved concern. Record the tested revision/worktree state and a concise final result. Do not deploy, merge or publish solely because verification finishes.

L12B checklist after L12A:

1. From `frontend`, run `yarn check:messages`, `yarn typecheck`, `yarn test`, `yarn lint`, `yarn build` and `yarn build-storybook`. Serve that standard standalone build with its matching static/public assets; keep dev servers stopped because they rewrite `.next`. Set `PLAYWRIGHT_MODULE` and `LANGUAGE_SETTINGS_BASE_URL` for the installed browser tooling and chosen server.
2. Run `scripts/check-language-settings.cjs` and `scripts/check-language-auth.cjs`; run `scripts/check-language-discovery.cjs` with no slice and with `LANGUAGE_CHECK_SLICE` set separately to `L08A`, `L08B`, `L09A`, `L09B`, `L10A`, `L10B`, `L10C`, `L11`; run `scripts/check-language-assessment.cjs` with no slice and separately with `L07A`, `L07B`, `L12A`. These are fixture UI/state checks using the real locale action. The no-slice runs require `LANGUAGE_CHECK_SLICE` to be unset.
3. Rerun the affected backend error-contract tests for auth/admin, organization, domain, assessment/evidence/evaluation, campaign and workbook import. Use the existing backend test configuration; no routine clean rebuild is required. Exercise live auth gates and two-session shared editing/lease conflict/recovery/submission with an available test backend, including a language change. Record missing credentials/services or unverified integration explicitly.
4. Confirm narrow EN/PT layouts, retained inputs/files/drafts/undo/threads/leases, no locale refetch/write, browser-local timestamps and calendar dates, score precision and unchanged report/workbook/email/generated content. Inspect localized not-found/error boundaries and both Storybook locales. Record revision/worktree state, results and any material limitation; Portuguese remains development-only until L12B acceptance.

## Known baseline and browser tools

L12A resolved the two remaining `@next/next/no-assign-module-variable` violations in `app/assessment/assessmentModulePrerequisites.ts` and `app/maturity-models/editor/model/modulePrerequisites.ts` by renaming local loop variables. L10B had corrected the other six in `moduleRelationships.ts`. Full lint now passes without rule changes; use standard builds for L12B.

L12A corrected the L10B checkpoint finding: `check-language-assessment.cjs` now waits for the localized submission-result dialog and cleaned dashboard URL rather than transient submission query parameters. Dashboard/submission behavior is unchanged.

L12A corrected the L10C wording finding with complete named/unnamed question-text messages in both catalogs; the unused `editor.currentPractice` fragment is removed. Validation targets and behavior are unchanged. The editor-review checkpoint covers both cases across language changes.

Existing checkpoints: `frontend/scripts/check-language-{settings,auth,discovery,assessment}.cjs`. The L11 admin checkpoint reuses `check-language-discovery.cjs` with `LANGUAGE_CHECK_SLICE=L11` and `scripts/lib/check-language-admin.cjs`. L12A reuses `check-language-assessment.cjs` with `LANGUAGE_CHECK_SLICE=L12A` for narrow header/save-error/retry coverage. They use an existing Playwright installation, a real locale Server Action and isolated mocked API responses. No backend data is created. Example, from `frontend`, against the chosen current server:

```sh
PLAYWRIGHT_MODULE=/absolute/path/to/playwright LANGUAGE_SETTINGS_BASE_URL=http://127.0.0.1:3107/filipevm node scripts/check-language-settings.cjs
```

Adjust server URL to the actual running server; no fixed port is required. Omit `PLAYWRIGHT_MODULE` only when resolvable. Do not install another testing framework or add a new large harness for each slice. Prefer extending the relevant feature check and reusing fixtures/actions when duplication is actually encountered. Run only the checkpoint relevant to the changed contract, unless broader regression is triggered. A programmatic click on an inert background isolates state retention; verify actual user interaction through normal reachable controls separately.

## Release acceptance criteria

1. Entire application-authored interface renders in both languages through the same components/routes, including validation, tours, role/status labels, accessibility, notifications, charts and activity wrappers.
2. Settings access, Save/Cancel/failure/focus and password behavior follow the execution plan; preference persists independently of login.
3. Valid cookies determine initial HTML/provider language; invalid/missing preference falls back. The documented root-failure fallback is the exception. No ordinary hydration mismatch or extra locale refresh.
4. Switching preserves routes, unsaved forms, files/autosave, draft/undo state, shared editing and assistant conversations without duplicate requests/actions.
5. Locale display preserves scores, timestamp/calendar meaning, parsing, canonical values, permissions and business rules.
6. Catalogs have matching nonempty keys/arguments, valid ICU and usable English runtime fallback. Authored content and excluded outputs remain unchanged; no content-translation migration.
7. Full lint and standard build, Storybook and required automated/browser/backend checks pass. Record exact limitations; material failed or unverified contracts remain release blockers.

## Primary documentation

Consult only for an unresolved API question; this feature's foundation is already established. Current library docs may differ from the pinned version, so inspect installed types/source first.

- [next-intl messages](https://next-intl.dev/docs/usage/translations), [request configuration](https://next-intl.dev/docs/usage/configuration), [TypeScript](https://next-intl.dev/docs/workflows/typescript).
- [Next.js 14 caching](https://nextjs.org/docs/14/app/building-your-application/caching) and [Server Actions](https://nextjs.org/docs/14/app/building-your-application/data-fetching/server-actions-and-mutations).
