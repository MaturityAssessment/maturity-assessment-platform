# Language settings and Portuguese interface implementation plan

Status: L01–L05 completed on 2 December 2026; L06 (assessment and shared work) is next. Runtime localization, language controls, the shared shell, authentication/account gates and discovery screens are implemented on `feat/language-settings`. The remaining feature translations follow L06–L11; Portuguese is not ready for production release until L12.

Introduce English and European Portuguese interface messages with a small Settings dialog. Keep translations in version-controlled JSON, use the same components for both languages, and preserve current workflows and unsaved work when the language changes.

## Branch and integration

- Development branch: `feat/language-settings`.
- Current feature checkout: `/home/renato-desktop/maturity-assessment-platform`, verified on 2 December 2026. The originally planned worktree at `/tmp/maturity-assessment-language-settings` is no longer present.
- Original base: `aebbf4b` on `main`. Completed navigation/account Settings changes from `c0a43a7` have now been merged from `main` into this branch.
- Reuse the completed account Settings dialog and accessible shared Modal. Continue in the current `feat/language-settings` checkout and leave any `main` checkout untouched.
- This branch is for language settings and the agreed translation scope. Dark theme is a separate development.

## Product decisions

| Decision | Behavior | Basis |
| --- | --- | --- |
| Supported languages | English (`en`) and European Portuguese (`pt-PT`). | Retained from the preceding design discussion. |
| First release coverage | Entire on-screen interface, including administration, model editor, tours, validation, and accessibility text. | Confirmed in the interview. |
| Preference storage | Persistent cookie for this browser, retained after logout. No account field or database migration. | Confirmed in the interview. |
| Settings access | User menu after login; a small Settings control on public entry and authentication screens. Also accessible during required account setup and organization access restrictions. | Before and after login confirmed; access during account gates follows the same rule. |
| Other generated output | Report/export labels, emails, and generated assistant responses remain outside the initial release. | Confirmed in the interview. |
| Initial language | English when no valid saved preference exists. No browser-language detection initially. | Retained from the preceding design discussion. |
| Applying a change | Select a language, then Save. Cancel resets the pending language selection. Escape or closing the dialog discards an unapplied selection. Applied changes remain saved. | Retained from the preceding design discussion, adapted to the completed Settings dialog. |
| Authenticated Settings layout | Add a Language section between Account and Password in the existing Settings dialog. Saving applies only the language and leaves the dialog open, preserving any entered password fields. | Integration choice based on the completed Settings code. |
| Authored content | Model names, questions, answer options, descriptions, organization names, evidence, and user-entered feedback remain in their authored language. | Retained from the preceding design discussion. |

The full interface is the release boundary. Implementation can proceed feature by feature, but an intentionally partial Portuguese release would require a change to that scope.

Keep one plan and a task checklist. Tasks share the architecture below; each should deliver a reviewable increment with clear completion evidence. They are not separate products, branches, translation systems, or production releases.

## Existing application constraints

The frontend uses Next.js 14.2.5 with the App Router, React 18, TypeScript, Tailwind, and a standalone deployment under `/filipevm`. At the feature baseline there was no translation dependency or language provider, and the root layout fixed `lang="en"` around `AuthProvider`. L02 now resolves the cookie through next-intl, supplies its client provider above `AuthProvider`, and translates HTML language, metadata, the skip link and application error states. The remaining feature text follows L06–L11.

Text exists in components and also in presentation helpers, validation, audit descriptions, tour builders, chart labels, and notification state. Server error messages are exposed directly in several flows. Translating only JSX labels would leave parts of the interface in English.

The completed [account Settings dialog](../../frontend/src/components/account/SettingsDialog.tsx) shows Account details followed by Password controls. [UserMenu](../../frontend/src/components/navigation/UserMenu.tsx) already opens it without navigating. The shared [Modal](../../frontend/src/components/ui/modal.tsx) now uses Headless UI Dialog, DialogPanel, and DialogTitle. Reuse that foundation and verify focus containment, focus restoration, Escape, and background interaction when adding language controls. No replacement modal system or navigation redesign is needed.

The assessment flow includes autosave, evidence uploads, active editing sessions, and navigation guards. The model editor includes unsaved drafts. Changing a display preference must not trigger those workflows or erase their state.

## Proposed architecture

### Messages and translation library

Use a pinned, compatible `next-intl` release, verified against the existing Next.js and React versions before adoption. Keep the framework versions unchanged for this feature. Use the explicit message-key API, ICU placeholders/plurals, and the library's formatting facilities; do not build a parallel translation engine or an application-wide wrapper around every library call. Follow the established next-intl [App Router setup](https://next-intl.dev/docs/getting-started/app-router) and [typed message-key configuration](https://next-intl.dev/docs/workflows/typescript), adapted to this repository's framework version.

Start with one UTF-8 JSON file per locale:

```text
frontend/
  messages/
    en.json
    pt-PT.json
  src/
    i18n/
      config.ts
      request.ts
      actions.ts
      messages.ts
      types.d.ts
    components/
      settings/
        LanguageSettings.tsx
        SettingsButton.tsx
```

`config.ts` defines supported locales, default locale, displayed language names, and the preference cookie contract. `request.ts` validates the cookie and supplies locale/messages to server rendering. `actions.ts` validates and persists a preference. `messages.ts` loads messages and explicitly overlays a selected language onto the English fallback. `types.d.ts` derives valid keys from the English catalog. Only add an additional client provider wrapper if client-specific error handling actually requires one.

`LanguageSettings.tsx` owns the language selector, draft selection, and preference save interaction. Reuse it inside a small public dialog and the existing account Settings dialog. `SettingsButton.tsx` supplies the minimal public trigger using the existing Modal. Keep `components/account/SettingsDialog.tsx` as the authenticated container; do not create a second competing account Settings component.

Namespace messages by meaning and feature, such as `common`, `settings`, `navigation`, `auth`, `assessment`, `evaluation`, `organization`, `campaigns`, `models`, `admin`, and `errors`. Keep nesting shallow. Share small unambiguous actions such as Cancel; retain separate keys where the same English word has different meanings.

Use complete messages with named placeholders. For example, `assessment.savedAt` accepts `{time}`. Use ICU plural rules for count-dependent phrases. Keep JSX, arbitrary HTML, and business logic out of JSON. Preserve canonical IDs, API status values, scoring rules, and stored model content.

English is the source catalog. New or edited UI copy ships with both languages. Missing Portuguese messages fall back to their English wording, while validation rejects incomplete catalogs for release. Runtime fallback is a safeguard, not the translation completion criterion. Use the same fallback policy on server and client.

### Reading and persisting the language

Use a dedicated persistent cookie named `maturity_locale`, valid for one year and scoped to the deployed app path (`/filipevm`). Use `SameSite=Lax`, `Secure` under HTTPS, and no broad domain attribute. Set it in a Next.js Server Action, with server-side validation against the two supported values. This preference is independent of authentication and contains no credentials. Keep the cookie path in one configuration constant and align it with deployment configuration.

The server reads the cookie before rendering. An absent, expired, or invalid value resolves to the agreed default. Explicitly load only allowlisted locale files. Supply the resolved locale and messages through `NextIntlClientProvider` above `AuthProvider`, so required password/profile/organization screens can translate too. Set `<html lang>` and application-authored metadata consistently.

Use one source of truth for the preference. Do not duplicate it in localStorage, auth state, and a separate global language store. Do not add locale path segments, rewrite existing links, introduce routing middleware, or duplicate page trees for this application setting.

Reading a cookie during root rendering makes dependent routes dynamically rendered in Next.js 14. Accept and verify that rendering change for this application; do not globally disable data caching. Confirm the production build and standalone deployment continue working under `/filipevm`. Next.js documents both this rendering behavior and Router Cache invalidation on a Server Action cookie change in its [version 14 caching reference](https://nextjs.org/docs/14/app/building-your-application/caching).

### Applying a change without losing work

Keep the dialog's pending selection local. Save invokes the preference action and lets the framework update the server-rendered locale and provider messages. Confirm the exact rerender behavior using the pinned library and existing Next.js version. Add an explicit router refresh only if necessary; avoid redundant refresh/revalidation calls and full browser reloads.

Keep the provider and application subtree identities stable. Never key the auth provider, page, editor, assessment flow, or settings subtree by locale. Saving the language must preserve URL/query parameters, scroll position, entered form values, files awaiting upload, assessment identity, and editing ownership.

Keep Save disabled when unchanged or pending, prevent duplicate submissions, and expose an accessible pending state. The public language-only dialog closes on successful application. The authenticated Settings dialog stays open; update the applied language and clear its pending/dirty state without resetting any existing account/password fields. If persisting fails, keep the current language and pending selection, and show a localized retryable error. A locale write does not submit, save, reset, or navigate away from an assessment.

Other tabs may keep their currently rendered language until a reload or navigation obtains the updated preference. Do not add cross-tab synchronization unless the interview requests it.

## Settings interaction

Keep the language control small: a labelled native select with `English` and `Português (Portugal)`, plus Cancel/Save behavior. The public dialog contains only that language control and its title. The authenticated dialog uses the same control in a Language section between Account and Password. Do not introduce a settings page, tabs, flags, theme controls, or a generic preference schema.

Preserve the completed account details, expandable password form, logout-after-password-change behavior, and Settings menu trigger. Add language controls without moving those features. Keep the dialog outside the popover that closes when Settings is clicked, as it is now.

Language Save and Cancel belong to the language section, independently of password submission. Do not nest the language form inside the password form. Cancel restores the applied language in the selector and does not reset password fields. Provide a subtle accessible confirmation after a successful language save rather than closing the authenticated dialog. Closing the whole Settings dialog retains its existing password-form dismissal behavior and discards any unapplied language selection.

Reuse one Settings trigger on the home/login/registration screens and on password/profile/access gates. Access to language settings must not require platform approval or active organization membership. Avoid an additional toolbar or navigation redesign.

On opening, initialize the draft selection from the applied language and move focus into the dialog. Use the existing Modal to trap keyboard focus, associate its title, and close with Escape. Verify focus returns to a stable trigger or user-menu button. Cancelling a pending language change leaves the applied language and cookie unchanged.

## Translation coverage and data boundaries

Create an inventory of application-authored display text across the entire interface. Include loading and empty states, buttons, headings, placeholders, tooltips, validation, accessibility labels, fixed role/status labels, confirmation dialogs, chart legends, guided tours, audit descriptions, and notifications. Include application error/not-found states; ensure any boundary rendered outside the usual provider has access to a minimal supported fallback. Translate the assistant's interface controls, fixed welcome text, and starter suggestions separately from generated conversation content. Preserve conversation history and thread identity when language changes.

Use hooks inside React components and explicit translator/formatter arguments in pure presentation helpers that need them. Keep language state out of API services, authorization, scoring, identifiers, and persistence. Preserve tour IDs/versioning, DOM targets, and existing completion preferences.

Avoid storing rendered translated text as durable application state. Validation and persistent on-screen errors should retain a stable code/key plus parameters and translate at rendering time, so they update after a language switch. Update locale-dependent memoization and effects carefully; translation changes must not restart data fetching, autosave, tour completion, or assistant sessions.

Map existing backend error codes to localized client messages. For broad codes such as `REQUEST_REJECTED`, use an appropriate operation-specific message instead of matching English server strings. Inventory any case where a generic message would hide necessary corrective instructions; agree a targeted stable error code/parameter addition if needed. Do not claim complete validation coverage while silently discarding actionable information. Do not translate logs or internal API diagnostics.

Format displayed dates, numbers, counts, scores, and percentages using the selected locale. Preserve existing timestamp/time-zone meaning and machine-readable values. Date-only values must not move to a different day. Do not change numeric input parsing or serialized answers implicitly while localizing their labels and displayed summaries. Verify Portuguese decimal formatting against score and percentage helpers.

Stored model titles, descriptions, questions, options, evidence requirements, changelogs, author-defined profile names, and free text remain as authored. Application-authored wrapper phrases around them translate. Built-in boolean UI labels translate while the stored boolean values remain unchanged. Do not rewrite audit records or historical answers into another language.

Report/export labels, outgoing email content, and generated assistant responses are excluded. Export controls translate, but downloaded report content keeps its existing language and machine-readable structure. Avoid accidentally changing exports through shared display helpers; pass an explicit report locale or keep existing export formatting independent of the selected UI language. Backend diagnostic wording and console logs also remain unchanged.

## Incremental implementation tasks

Track completion in this table and record substantive evidence alongside the task when it is finished. Keep the architecture and product rules in this plan instead of duplicating them in separate task documents. Detailed source coverage and error-contract findings live in the supporting [inventory](./language-settings-inventory.md); this plan owns decisions, conventions and task status. A completed inventory means the text sources have been identified; it does not mean they have been translated.

| Task | Status | Deliverable | Dependencies | Completion evidence |
| --- | --- | --- | --- | --- |
| L01 | Complete — 2 Dec 2026 | Inventory and conventions: list all screens and text-bearing helpers; agree a short terminology list, namespaces, formatting rules, and error-code mapping needs. | None. | [Source inventory](./language-settings-inventory.md) and [conventions below](#localization-conventions): all 28 page routes assigned, shared/helper coverage checked, working glossary and formatting rules recorded, existing error codes and actionable contract gaps identified, exclusions explicit. |
| L02 | Complete — 2 Dec 2026 | Localization foundation: compatible pinned dependency, JSON catalogs, request configuration, cookie action, root provider, HTML language/metadata, fallback, typed keys, catalog checks, and Storybook provider. | L01. | [L02 evidence below](#l02-completion-evidence-and-l03-handoff): first responses/cookie changes, fallback/ICU/typed keys, Storybook and standalone verified; standard lint/build retain eight unrelated baseline lint errors. |
| L03 | Complete — 2 Dec 2026 | Settings and shared shell: language section in the completed account dialog; reusable public dialog/trigger; translated navigation, common controls, role/status labels, feedback controls, and fixed assistant UI/welcome/suggestions. | L02. | [L03 evidence below](#l03-completion-evidence-and-l04-handoff): Save/Cancel/retry/focus, persistence and both directions verified; actual editor/assessment/password/chat state checkpoint passes in development and standalone Chromium runs with API fixtures. |
| L04 | Complete — 2 Dec 2026 | Authentication and account gates: home, login, registration/invitations, password changes, profile completion, organization access screens, and their language triggers. | L03. | [L04 evidence below](#l04-completion-evidence-and-l05-handoff): account screens, invitation states and all five gates translate; entered forms/errors and logout/login preference persist; targeted backend error contracts, 27 focused backend tests and standalone Chromium checkpoints pass. |
| L05 | Complete — 2 Dec 2026 | Dashboard, domains, and model catalog: lists, filters, cards, model/version detail, empty states, dashboard help/tours, and associated display helpers. | L03. | [L05 evidence below](#l05-completion-evidence-and-l06-handoff): discovery/resume, filters/forms/errors/tour state, locale dates/numbers, domain remedies, mobile views and unchanged export bytes verified in standalone Chromium; existing Settings/account checkpoints also pass. |
| L06 | Not started | Assessment and shared work: setup, module/practice/question flow, evidence, profiling, team controls, review, results UI, logs, notifications, tours, and associated helpers. | L03. | Individual/shared/campaign assessment flows translate; autosave, files, answers, scores, leases, and submission behave as before; report contents remain unchanged. |
| L07 | Not started | Evaluation: queue, evaluation controls, feedback/review states, and evaluation display helpers, reusing the translated assistant shell. | L06. | Evaluator journeys translate and language changes preserve unsaved review input and assistant conversation/thread identity. |
| L08 | Not started | Organization management: overview, people, invitations, access decisions, details/history, and management dialogs. | L03. | Member/admin views, roles, invitations, validation, and history descriptions translate without changing permissions or organization data. |
| L09 | Not started | Campaign management: creation, invitations, settings, participants, progress/results charts, and related formatting. | L06, L08. | Creator and participant UI translates; deadlines/data retain their meaning; SVG/chart text is readable; exported content is unchanged. |
| L10 | Not started | Model editor: all steps, structure/rule editors, import/review/validation, target profiles, and associated presentation helpers. | L05. | Editor controls and validation translate; unsaved drafts, undo/revert behavior, canonical codes, import/export schema, and authored content remain intact. |
| L11 | Not started | Administration: user provisioning, approvals, administrative assessment lists/actions, and their dialogs, validation, notifications, and accessibility text. | L04. | Admin journeys translate; provisioning errors remain actionable; account/organization permissions and temporary-password behavior remain unchanged. |
| L12 | Not started | Release verification and maintenance notes: complete the coverage sweep, terminology/layout review, both-language workflow checks, production/Storybook builds, and documented conventions. | L01–L11. | All acceptance criteria below pass; known baseline failures and excluded outputs are recorded precisely; full interface coverage is ready for release. |

Each task includes its English and Portuguese messages, relevant presentation-helper and formatting changes, and focused verification. Do not create a later cleanup task to translate missed validation or accessibility text. Catalog parity applies to all keys introduced so far; it does not require inventing unused placeholder messages for screens scheduled later.

Complete L01–L03 first. Before the broad translation pass, switch language with an unsaved assessment answer, a selected evidence file, an unsaved model draft, entered password fields in Settings, and an existing assistant conversation. Verify that the root/provider update itself preserves them and the active shared editing session. This early checkpoint catches architectural problems before they spread. Repeat relevant checks when each feature is localized, since new translation hooks can affect effect dependencies and memoization.

After the shared foundation and Settings are stable, feature tasks can be reordered within their dependencies. L04/L05/L06/L08 are separate feature passes, not fully isolated implementations: they still share catalogs and common components. Work sequentially on `feat/language-settings` with small coherent commits; do not introduce a branch per screen or task. If a necessary shared helper changes, include its dependent call sites in the same commit or explicitly finish that dependency before the feature task.

Keep shared conventions stable after L02. Do not build a generic translation abstraction merely to make tasks appear independent, split the two JSON catalogs solely by task ownership, or refactor unrelated business logic during translation. Use this plan and the task IDs as the handoff contract.

The feature branch can contain a partially translated interface during development. Do not expose a production Portuguese choice until L12 confirms full interface coverage; a partial release would require an explicit scope change. No feature-flag framework is needed while this work remains on its dedicated branch.

## Localization conventions

### Terminology and message conventions

Use the following working glossary for European Portuguese. It establishes implementation defaults, not a claim of additional product-interview approval. Correct terminology centrally in this table and both catalogs when review identifies a better term. Use sentence case, concise actions, accented UTF-8 text, and neutral instructions; avoid Brazilian Portuguese terms such as “usuário”, “senha” and “salvar”. Display language names as `English` and `Português (Portugal)` in both interfaces.

| English meaning | Portuguese (`pt-PT`) | Usage |
| --- | --- | --- |
| Settings / Account / Language | Definições / Conta / Idioma | Settings sections and triggers. |
| Password / Sign in / Sign out | Palavra-passe / Iniciar sessão / Terminar sessão | Include temporary-password guidance. |
| Save / Cancel / Retry | Guardar / Cancelar / Tentar novamente | Reuse only where the action has the same meaning. |
| User / Member | Utilizador / Membro | Account identity versus organization membership. |
| Organization / Platform admin / Organization admin / Curator | Organização / Administrador da plataforma / Administrador da organização / Curador | Translate display roles; keep API role values. |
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

Use these namespaces in the two catalogs; introduce keys only with the owning implementation task:

| Namespace | Owns |
| --- | --- |
| `common` | Unambiguous shared actions, loading/dismiss/empty defaults, role labels, accessibility primitives and metadata. |
| `settings`, `navigation`, `auth` | Language/account dialog; menus/tabs/breadcrumbs; login/registration/password/profile/access gates. |
| `dashboard`, `domains`, `models`, `editor` | Workspace; domain management; model catalog/repository/version views; authoring controls/validation/change summaries. |
| `assessment`, `evidence`, `evaluation` | Respondent/setup/shared-work/results/logs/profiling UI; evidence lifecycle and inputs; specialist review/agent controls. |
| `organization`, `campaigns`, `admin` | Membership/access/history; campaigns and charts; platform administration. |
| `assistant`, `tours`, `errors` | Fixed assistant UI; tour chrome and feature step copy; reusable known-code messages and generic request failures. |

Use semantic lower-camel-case keys with shallow groups, for example `settings.language.saved`, `assessment.savedAt`, `editor.validation.modelNameRequired`, and `errors.uploadTooLarge`. Feature-specific errors belong with the feature when context changes the remedy. Do not derive keys from the English sentence, HTTP error text, an authored model name, or a filename. Keep canonical roles/statuses separate from their display-message mapping.

Use the library directly from components or pass the narrow translator/formatter needed by a pure display helper. Validators and durable notification/error state should expose a stable key/code and named parameters, then render the message with the current locale. Keep memoized issue data and effects independent of the translator when translation would trigger fetches, saves, draft persistence, or session initialization. Do not introduce a global translation service or translate values while serializing API requests.

Write complete ICU messages. For example, `assessment.savedAt` is `Saved at {time}` / `Guardado às {time}`, and a count uses `{count, plural, one {# question} other {# questions}}` / `{count, plural, one {# pergunta} other {# perguntas}}`. Keep argument names and types identical across catalogs. Give counts to ICU as numbers; format timestamps explicitly for `{time}`. Avoid concatenating translated fragments, English suffixes, punctuation-dependent splits, HTML, or executable logic in catalogs. Use rich text only through supported named tags when a message needs a link or emphasis.

### Formatting and content boundaries

- Use the resolved `en` or `pt-PT` locale explicitly with next-intl formatting facilities, including display helpers and charts. Replace implicit browser-locale `Intl`/`toLocale*` calls and display-only `toFixed`/manual percent strings. Keep each display's existing precision: for example, a one-decimal score becomes `3.5 / 5` in English and `3,5 / 5` in Portuguese. ICU/formatters handle grouping and percent spacing; do not replace decimal characters manually.
- Distinguish normalized scores/ratios (`0–1`) from already scaled scores (`1–N`) and percentages (`0–100`). A percent formatter expects a ratio: do not multiply twice. Preserve calculations, rounding used by scoring/rules, numeric input steps/parsing, JSON values, and range comparisons. `CampaignOverviewTab.tsx` currently splits a formatted score on `" / "`; render numeric score and scale separately when localizing that view.
- Preserve time meaning. Campaign deadlines are offset-bearing `Instant` values; assessment/model timestamps are offset-free `LocalDateTime` values as documented in [API conventions](../../backend/docs/api/conventions.md). Do not append `Z`, introduce a new timezone policy, or alter `toCampaignEndIso`/`toLocalDateTimeInput`. Format date-only evidence/reference dates as calendar dates without shifting them through a different timezone. Relative-day/deadline/count messages use ICU with the same existing day/deadline rules.
- Translate chart axes, tick wrappers, legends, tooltips, SVG titles and accessible summaries. Authored dimension/module/organization names on charts stay authored. Recompute display labels when locale changes without restarting data requests or changing chart data/order or selected filters.
- Preserve model/domain/organization/campaign/profile names and descriptions, questions/options/help/scale endpoints, evidence filenames/notes/URLs, answers, feedback, release notes, historical records and generated assistant responses. Translate application fallbacks such as “Untitled module” and “Unknown option”. Existing default maturity levels and synthesized legacy evidence requirements in `editorDocument.ts` are materialized model data; do not rewrite them when applying a display language.
- Exclude report/export bodies and labels, workbook schemas/templates, machine-readable agent context/report JSON, outgoing email content, system prompts, server/console diagnostics, code comments, and developer documentation. Translate the on-screen controls, progress and failures for these operations. In particular, keep `app/assessment/{assessmentResultsExport.ts,assessmentResultsExportClient.tsx}`, `app/campaigns/[id]/campaignResultsExportClient.ts`, and export/insight helpers inside `evaluation/AgentReportPanel.tsx` independent of the selected UI locale. `assessmentResultsExportClient.tsx` currently imports `targetStatusLabel`/`targetReasonLabel`: retain existing English export behavior explicitly when those helpers gain UI translation.
- Translate accessible names, title/alt/placeholder text, validation guidance, `role="alert"`/`role="status"` announcements, native select options, and application-authored `window.confirm` messages in the same task as the visible control. Browser-native date/file pickers, built-in constraint-validation bubbles, browser-owned before-unload messages and framework development diagnostics follow browser/framework behavior. Keep actionable application validation available in translated on-screen text rather than relying solely on browser bubbles.

## L01 completion evidence and L02 handoff

- [x] Enumerated every current `app/**/page.tsx` (28 routes), both layouts and the in-provider account gates; checked shared component/helper families against the source tree. No custom framework boundary files currently exist.
- [x] Searched UI, helpers and API consumers for display literals, label maps, validation/notices, `aria-*`/title/placeholder text, confirmations, date/number/score formatting and raw-server error rendering; traced the common backend error handler and representative feature producers.
- [x] Recorded terminology, namespace ownership, complete-message/ICU rules, formatting/data boundaries, error mappings and actionable contract gaps. Conventions remain in this plan; source coverage, error details and implementation findings live in the linked inventory. No placeholder catalogs were introduced.
- [x] Source-specific state-preservation, export and formatting hazards are recorded in the [inventory findings](./language-settings-inventory.md#implementation-findings), with implementation owners in its coverage tables.
- [x] Documentation verification: route/owner coverage, referenced source paths, existing error-code coverage and Markdown links checked; `git diff --check` passes. Runtime tests/builds are deferred to L02 because L01 changes documentation only; no baseline build result is claimed.

L02 can now implement only the agreed foundation: verify/pin a compatible next-intl version without upgrading Next.js/React, create the allowlisted catalogs/request/cookie action/types/fallback/checks, integrate the stable root/Storybook provider and HTML/metadata, and address application boundary fallback. L03 then introduces the language controls and exercises the state-preservation checkpoint before broad translation. Keep runtime checks and actual localization completion evidence with their task rows.

## L02 completion evidence and L03 handoff

Completed on 2 December 2026. Runtime files live in `frontend/src/i18n/`, catalogs in `frontend/messages/`, and catalog validation in `frontend/scripts/`. The foundation uses the library directly and introduces no locale routes, middleware, auth changes or preference store.

- [x] Pinned `next-intl` **4.16.2** after checking its published peer ranges against unchanged Next.js **14.2.5**, React/React DOM **18.3.1** and React 18 types. The lockfile records the dependency graph. Pinned `@formatjs/icu-messageformat-parser` **3.5.23** for catalog validation.
- [x] Added supported/default locales, stable language names, an allowlisted message loader, recursive English fallback and message-key/locale augmentation. The two catalogs currently contain only foundation messages; later tasks add their own keys in both languages. Missing/empty translated leaves fall back at runtime, while release validation rejects incomplete, malformed or empty catalogs and mismatched ICU arguments/types/tags.
- [x] Added `saveLocale` as a validated Server Action returning stable `invalidLocale`/`localeSaveFailed` errors for localized rendering. It writes the one-year, `SameSite=Lax`, path-scoped cookie, with `Secure` on HTTPS, and performs no explicit refresh/revalidation/navigation. `src/config/app.mjs` supplies one shared `/filipevm` constant to Next.js and the cookie contract. The preference is deliberately readable by the root-failure fallback; it contains no credentials.
- [x] Integrated the unkeyed `NextIntlClientProvider` above the unchanged auth provider; the request locale controls initial HTML, metadata and skip text. All dependent routes are dynamically rendered in the production build. Added localized `error.tsx` and `not-found.tsx`; `global-error.tsx` works outside the provider, starts with safe English and recovers the cookie after hydration. The root-failure fallback is the one exception to first-response cookie rendering because the root/request provider itself may have failed.
- [x] Added the Storybook locale toolbar/decorator using the same fallback merge, plus English and Portuguese error examples. The built iframe examples were checked in Chromium. Account/password Settings and public language triggers remain L03 work.
- [x] Automated checks pass: `yarn check:messages`, `yarn typecheck`, `yarn test` (64 reported entries), plus eight named i18n checks run directly with Node for validation, fallback, ICU interpolation/plurals and locale/cookie behavior. Compile-time negative checks reject unknown message keys/namespaces and unsupported locales. Catalog validation is required by `yarn build` and uses plain JavaScript compatible with the existing Node 20 production image.
- [x] Browser checks passed using a temporary local probe, removed before the final build: first responses for English/Portuguese/missing/invalid cookies; matching metadata/HTML/provider text; Portuguese 404; valid/invalid writes, one-year/path/SameSite/Secure attributes; persistence after reload and switching back to English. Cookie writes updated the root/provider without refresh: an unsaved text input, selected evidence file, query string and document marker survived; no hydration errors occurred. The full assessment/editor/password/chat checkpoint still belongs to L03.
- [x] `yarn build-storybook` passes. `yarn check:messages && yarn next build --no-lint` passes, and its standalone output was served with the Docker asset layout: `/filipevm` fresh responses, cookie/default fallback, Portuguese 404, assets and login hydration pass. The temporary probe route is absent from the final output.

**Existing check limitation:** `yarn lint` and the normal `yarn build` fail on eight unchanged `@next/next/no-assign-module-variable` violations: `app/assessment/assessmentModulePrerequisites.ts:22`, `app/maturity-models/editor/model/modulePrerequisites.ts:8`, and `app/maturity-models/editor/model/moduleRelationships.ts:44,61,74,89,114,120`. Focused lint passes for the new/changed runtime files. No lint rules were disabled in repository configuration; the explicit `--no-lint` build above verifies production compilation independently. Existing Browserslist, dependency peer and Storybook asset-size warnings remain nonblocking.

The L02 browser probe established that a cookie action rerenders the tree without an extra `router.refresh`; L03 retained and verified that behavior with the real controls. Resolve the baseline lint violations separately before requiring a completely green standard build for release.

## L03 completion evidence and L04 handoff

Completed on 2 December 2026. Reuses the existing Modal, account Settings container, cookie action and unkeyed provider; adds no preference store, reload, refresh, locale routes or backend changes.

- [x] Added the reusable `components/settings/LanguageSettings.tsx` form and `SettingsButton.tsx` public dialog. The account Language section sits between Account and Password, saves independently, stays open with an accessible confirmation, and preserves entered password fields. Public Save closes its language-only dialog. Cancel resets the draft; closing/Escape discards it. Save is disabled when unchanged or pending, duplicate submissions are guarded, and returned/thrown failures retain the selection with localized retry guidance. Dismissal is blocked only while the write is pending.
- [x] Wired the public trigger on home/login/registration and the required password/profile/organization-access gates. Added the existing account menu to the model editor header and made it available throughout signed-in assessments, where it was previously absent. This makes the state-preservation checkpoint reachable without leaving the current workspace. Newly exposed sign-out actions reuse the assessment save/release checks and editor leave confirmation. Surrounding authentication copy and validation, including `ChangePasswordForm`, remain L04 work; `/account/password` still needs its page trigger in L04.
- [x] Translated navigation, account details/fallbacks, shared role/status labels, loading/retry/dismiss/close controls, progress/count/percentage displays, and shared tour controls. Navigation/permission/route/count identities remain stable; helpers receive explicit next-intl translators. Caller-provided messages and tour steps remain with their feature owners. Text-free primitives (`form`, `DomainIcon`, `NavButtons`) require no catalog text of their own.
- [x] Translated assistant headers, item-help trigger/title, fixed welcomes, placeholders, send/open/responding accessible names and availability/error messages. Fixed welcomes render outside conversation state. `requestErrorKey` maps known codes without exposing backend diagnostics; broad rejection/validation codes accept an operation-specific fallback. Generated replies, user text, system prompts and serialized context remain unchanged. No starter-suggestion list currently exists.
- [x] Fixed two chat-lifetime hazards: an opened chat remains mounted while closed for Settings (initially hidden chats do not initialize), and assessment chat keeps its last context when dismissed. Cookie/provider updates do not restart sessions. Settings dismissal restores focus to the stable user-menu button, including inside the mobile navigation drawer, rather than the removed popover item.
- [x] Automated checks pass: `yarn check:messages`, `yarn typecheck`, `yarn test` (65 reported entries), focused lint for all changed/new runtime and story files, and `yarn build-storybook`. Existing component tests now supply catalog/provider fixtures; added coverage checks translated navigation identities and stable error-code/operation fallback behavior. Both-language account/form stories, bidirectional saves and returned/thrown failure previews render in Chromium.
- [x] Development and production standalone browser checkpoints pass under `/filipevm`: real cookie action, both language directions, saved language in a fresh server response/reload, unchanged URL/document/form input, Cancel/Escape/focus return, failed-write retry, accessible pending state, duplicate-submit and dismissal guards. Portuguese Settings at 360px has no horizontal overflow and contains keyboard focus; nested mobile drawer/Settings dismissal restores each trigger and shared Modal still prevents background interaction. No page/hydration errors occurred.
- [x] The early state checkpoint uses the actual model editor, assessment flow, autosave and shared-session hooks, with controlled API responses and deliberately delayed saves. Unsaved model name/description/domain, assessment answer, queued evidence filename/bytes, in-flight autosave, shared edit token/editability, password values/visible validation and assistant messages/draft/thread survive language Save. Request assertions detect extra model/data fetches, saves, assistant initialization and lease acquisition/release. Additional browser checks verify editor sign-out cancellation, assessment sign-out waiting for pending save/lease release, and locale-cookie retention after logout. These checks isolate the locale rerender; live backend collaboration and complete feature/error translations remain L06/L12 verification.
- [x] `yarn next build --no-lint` passes, and its standalone output is served with the Docker public/static asset layout. The same saved browser checkpoint passes against that production output. Normal `yarn lint` and `yarn build` still fail on exactly the eight unchanged baseline violations listed under L02; no repository lint rules were disabled.

The repeatable browser checkpoint is [frontend/scripts/check-language-settings.cjs](../../frontend/scripts/check-language-settings.cjs). With an existing Playwright installation and a local development or standalone server, run from `frontend`:

```sh
PLAYWRIGHT_MODULE=/absolute/path/to/playwright LANGUAGE_SETTINGS_BASE_URL=http://127.0.0.1:3107/filipevm node scripts/check-language-settings.cjs
```

`PLAYWRIGHT_MODULE` can be omitted when Playwright is already resolvable. The script uses isolated browser storage and intercepted backend API fixtures; the Next.js locale Server Action is real. It does not create backend accounts or alter backend data, and introduces no browser-testing dependency. `LANGUAGE_SETTINGS_SCREENSHOT` optionally saves the narrow Portuguese Settings view.

The L04 handoff above is now implemented; see its completion evidence below. The partially translated Portuguese UI remains development-only until L12.

## L04 completion evidence and L05 handoff

Completed on 2 December 2026. Reuses the existing catalogs, cookie action, Settings controls and provider identities; no database migration or backend translation subsystem.

- [x] Translated home, sign-in, registration, organization selection, invitation details/status/actions, optional and required password changes, profile completion and organization-access screens. Added the remaining `/account/password` Settings trigger. Rich messages retain inline sign-in/registration links, invitation timestamps use the selected locale with the browser's existing timezone, and authored names/emails plus canonical payloads remain unchanged. Public forms and gates fit a 360px viewport; the organization select has a separate associated label.
- [x] Validation and request errors retain stable keys and translate at rendering time, including visible errors after a language switch. Required names/emails/organization selection and password checks show localized on-screen guidance. Registration and password changes enforce the existing 12-character minimum and 72 **UTF-8 byte** maximum; accents/emoji are covered without treating bytes as characters. Public forms no longer rely solely on browser validation bubbles.
- [x] Added targeted server codes for duplicate account/organization identity (including unique-key races), fixed affiliation, conflicting organization selection, invitation existing-account/wrong-recipient/closed/invalid/not-found states, and organization selection/not-found. `CodedResponseStatusException` preserves the existing HTTP status and diagnostic wording through the shared handler; uncoded operations still return `REQUEST_REJECTED`. Account/password/gate codes map to localized client remedies without matching or displaying server English. Organization-management-only contracts and the remaining `organizationError` consumers remain L08 work.
- [x] Fixed the password-page redirect race: an explicit sign-out destination now survives both optional and required password success on a direct account URL, retaining the confirmation and `returnTo`. The transient sign-out flag resets on navigation or successful sign-in. Account refresh failures now reach explicit form/access-check callers for localized retry guidance; background refresh callers handle the already logged rejection. Locale changes do not trigger account refreshes.
- [x] Automated checks pass: `yarn check:messages`, `yarn typecheck`, `yarn test` (66 reported entries), focused lint for all changed/new runtime and story files, and `yarn build-storybook`. Three directly run auth unit cases pass for account-code rendering/fallbacks, required fields and ASCII/accent/emoji password limits. Maven focused checks pass **27 tests**, including 11 new service/advice/HTTP contract cases plus existing password/controller checks. These use mocks and do not require or modify a live database.
- [x] Standalone Chromium checks pass under `/filipevm`: home/reload; login failures and approval/password notices; ordinary/invited registration; all six invitation statuses, missing-token recovery, decline and signed-in acceptance; required password/profile and requested/denied/revoked access gates. In both language directions, forms, organization search/selection, invitation tokens, visible errors, route/query and document identity survive without extra API calls. Gates need no protected application data. Password-change logout and the next login retain the locale cookie; failed access checks offer translated retry guidance. No page, hydration or catalog errors occurred. The existing shared-settings checkpoint also passes against final output, covering unsaved editor/assessment/file/password/chat state, autosave, shared leases, pending/failure/focus and mobile behavior with controlled API fixtures.
- [x] `yarn next build --no-lint` passes and the standalone build runs with the Docker public/static asset layout. Standard `yarn lint` and `yarn build` still stop on the same eight unchanged baseline violations documented under L02. No lint rules were disabled. Live backend authentication/collaboration and whole-interface release checks remain L12 work.

The repeatable account checkpoint is [frontend/scripts/check-language-auth.cjs](../../frontend/scripts/check-language-auth.cjs), using the same existing Playwright installation and server configuration as the L03 checkpoint:

```sh
PLAYWRIGHT_MODULE=/absolute/path/to/playwright LANGUAGE_SETTINGS_BASE_URL=http://127.0.0.1:3108/filipevm node scripts/check-language-auth.cjs
```

It uses isolated browser storage and intercepted backend responses with the real locale Server Action; it creates no backend accounts or data. `LANGUAGE_AUTH_SCREENSHOT` optionally saves the narrow Portuguese required-password view. The existing shared checkpoint now waits for DOM readiness and bounds action waits so unrelated external resources cannot hold navigation open. Both-language password/profile previews are in `components/auth/AuthForms.stories.tsx`.

The L05 handoff is now implemented; see its completion evidence below. Organization-management error contracts remain L08 work.

## L05 completion evidence and L06 handoff

Completed on 2 December 2026. Reuses the existing catalogs, provider, cookie action and Settings controls. Authored content, canonical IDs/statuses, scoring, answer parsing and workbook/report content remain unchanged.

- [x] Translated dashboard headings, draft/history lists, filters, sorting controls, shared-work/campaign invitations, profiling wrappers, evidence-freshness warnings, submission notices and help/tour copy. Filter values and tour IDs/version/targets are independent of their translated labels; an active tour keeps its step across a locale update. Domain filtering uses a stable domain key, including the localized general-domain fallback.
- [x] Translated domain lists/counts/search, create/delete/appearance dialogs, icon/color names and accessible selectors, required-name validation, successes and request failures. Names/descriptions and icon/color payload identifiers remain authored/canonical. Persistent errors retain keys and successes retain a key plus the authored name; they translate when rendered. Domain conflicts retain specific correction guidance. Missing-domain reads, appearance updates and deletions now use the existing `ResourceNotFoundException` contract: HTTP 404 with `DOMAIN_NOT_FOUND`, preserving diagnostic wording, instead of an uncoded server error. Seven focused `DomainServiceTest` checks pass, including the new three-operation service/advice contract case; no live database is used.
- [x] Translated model discovery tables, cards/rows, toolbar/empty/error states, repository/version history, version settings, lifecycle confirmations/notices, overview, scale, structure hierarchy and question-type/range/weight labels. The shared current/earlier-draft picker now translates its resume/reset actions, progress-retention guidance, errors and saved timestamps. Model/domain/question/help/scale/changelog/profile content stays authored. Export controls/failures translate; fixture Excel download bytes and filename remain unchanged, and export implementations/templates are untouched.
- [x] Display helpers receive explicit translators/formatters; their queue, administrator and organization callers were adapted in the same increment. Those callers' remaining feature text still belongs to L07/L08/L11. Locale changes recompute display labels without refetching data, repeating actions or resetting input, selected filters, disclosure state, notices or draft choice. Timestamps retain the browser's existing timezone; date-only evidence checks retain their calendar day. Counts and percentages use locale formatting, and range/weight formatting preserves small decimal values without changing stored numbers or input parsing.
- [x] Fixed submission-notice URL cleanup under `/filipevm`: remove only the handled submission parameters through `router.replace`, preserving unrelated query/hash and router state. A subsequent language save no longer restores the handled parameters or loses the deployment base path.
- [x] Automated checks pass: `yarn check:messages`, `yarn typecheck`, `yarn test` (**67 reported entries**) and focused lint for changed runtime/story files. Added focused checks for Portuguese presentation fallbacks, plural dates, authored-data preservation, stable tour identity, version grouping/filtering and known domain/model error remedies. Existing model-settings and campaign workflow harnesses now supply localization fixtures.
- [x] `yarn build-storybook` passes. English/Portuguese model metrics and structure previews render in Chromium without page/catalog errors; explicit Portuguese variants are saved alongside the existing stories. `yarn next build --no-lint` passes, and its standalone output is verified with the Docker public/static asset layout. Standard `yarn lint` and `yarn build` still stop on the same eight unchanged baseline violations listed under L02; no repository lint rules were disabled.
- [x] The new standalone Chromium discovery checkpoint passes: both language directions, saved-language reload/fresh response, search/status/domain/sort retention, authored content, tour step retention, current/earlier drafts and successful earlier-draft resume, unsaved model/domain settings and visible errors, known domain conflicts/missing-domain remedy, model-catalog retry, version tabs/expansion, lifecycle failure notices and unchanged download bytes. Dashboard/domain/version views fit a 360px viewport. No page, hydration or catalog errors occurred. The existing L03 Settings and L04 account checkpoints also pass against the final production output, including unsaved editor/assessment/file/password/chat state, autosave and shared leases.

The repeatable discovery checkpoint is [frontend/scripts/check-language-discovery.cjs](../../frontend/scripts/check-language-discovery.cjs), using the same existing Playwright installation as the preceding checkpoints:

```sh
PLAYWRIGHT_MODULE=/absolute/path/to/playwright LANGUAGE_SETTINGS_BASE_URL=http://127.0.0.1:3114/filipevm node scripts/check-language-discovery.cjs
```

It uses isolated browser storage and intercepted backend responses with the real locale Server Action; it creates no backend accounts or data. To inspect retained feature-dialog and active-tour state while their background is inert, those specific checks invoke the existing account trigger programmatically. Ordinary Settings access, focus containment/restoration and dismissal remain covered by the shared checkpoint. `LANGUAGE_DISCOVERY_SCREENSHOT` optionally saves the narrow Portuguese model-version view. Live backend integration and whole-interface release verification remain L12 work.

Next is **L06**: assessment setup and individual/shared/campaign response flows, evidence, profiling/team controls, review/results UI, logs, notifications, tours and their helpers. Reuse the translated draft picker and explicit dashboard-helper arguments. Keep autosave, files, answers, scores, leases, submission and report output independent of locale; retain the actionable error-contract work identified in the inventory. The remaining queue/organization/campaign/editor/admin translations remain with L07–L11. Portuguese stays development-only until L12.

## Verification

Use the existing Node test runner for locale validation, fallback behavior, catalog structure, placeholder consistency, representative interpolation/pluralization, and error-code mapping. Parse ICU syntax with an existing library parser; do not approximate ICU grammar with regular expressions. Require matching keys, nonempty translations, and matching named arguments across the completed catalogs. Use TypeScript to reject invalid message-key references.

Add focused interaction coverage for opening Settings, cancel, Save, pending/failure behavior, persistence, and focus. Reuse an existing browser testing capability if available; keep a repeatable manual checklist if the repository has no browser test harness rather than introducing a broad testing platform for this feature.

Provide a Storybook localization decorator and both-language Settings examples so existing components using translation hooks remain renderable. Update tests that import newly localized presentation helpers to pass a translator or use representative locale fixtures. Avoid tests that only assert translation keys appear in source text.

Run the existing `yarn typecheck`, `yarn lint`, `yarn test`, `yarn build`, and `yarn build-storybook` scripts from `frontend`, addressing failures attributable to this feature and recording any unrelated baseline failures. If actionable error localization requires targeted backend code/parameter additions, add focused contract tests and the relevant Maven checks. No database migration or backend translation subsystem is planned.

For browser verification, include login/registration, account gates, the dashboard, model catalog/version pages, a live individual and shared assessment, evaluator controls, organization/campaign management, model editing with an unsaved draft, password changes, and administrator screens. Test desktop and a narrow mobile viewport, accents, long labels, and keyboard navigation. Capture the selected language on a fresh direct request, reload, logout/login, and after navigation/back/forward. Run focused checks with each task; L12 integrates their evidence and checks cross-feature behavior rather than being the first verification pass.

In particular, switch language with an unsaved model draft, pending assessment autosave, selected evidence file, visible validation error, and active shared practice session. Check that locale-only changes do not trigger duplicate fetches/saves, lose uploads, release or take over locks, restart chat, or reset tour progress.

## Acceptance criteria

1. English and European Portuguese render the entire application interface using the same components and routes.
2. Authenticated Settings includes Language between Account and Password; public/account-gate entry points provide the language-only control through an accessible dialog. Existing account details and password functionality remain usable.
3. Save applies and persists the chosen language; cancelling does not change it; persistence failure remains recoverable.
4. A valid saved preference determines the first server response and HTML language. Missing or invalid preferences use the agreed default without a hydration mismatch.
5. Language changes preserve the current route, unsaved input, pending uploads, editor draft, assessment editing session, and entered password fields in the open Settings dialog.
6. Dates and numbers follow the selected language without changing stored values, time zones, scores, identifiers, or permissions.
7. Completed catalogs have matching keys and arguments, valid messages, and no empty translations; runtime fallback remains usable for unexpected missing messages.
8. Validation, tours, role/status labels, accessibility text, notifications, and application-authored audit descriptions are covered throughout the interface.
9. Authored content and excluded outputs retain their existing content and meaning; no automatic content translation or model data migration occurs.
10. Relevant automated checks, browser workflows, and the standalone build pass, with any unrelated pre-existing failure documented precisely.

## Effort and footprint

Budget 10–18 working days for complete interface coverage, including implementation and verification, for one developer familiar with the app. This is a planning estimate from the repository review; refine it after the text/error inventory. The main uncertainties are terminology review, presentation-helper changes, and preserving actionable server validation messages.

Allow roughly 2–3 days for the foundation and Settings/authentication journey, 6–11 days for the remaining features and formatting, and 2–4 days for verification and terminology/layout corrections. The task split makes progress and review easier; it does not make the feature passes completely independent or materially reduce the translation workload. The state-preservation checkpoint follows L03.

The preference and Settings foundation should remain a small set of configuration/components plus two catalogs. Most changes will replace display text in existing files and adapt presentation helpers, not add business logic. Do not use line counts as acceptance criteria or require a fixed number of keys.

## References

- [Root layout](../../frontend/src/app/layout.tsx), [authentication provider](../../frontend/src/context/AuthContext.tsx), [user menu](../../frontend/src/components/navigation/UserMenu.tsx), [account Settings dialog](../../frontend/src/components/account/SettingsDialog.tsx), and [shared Modal](../../frontend/src/components/ui/modal.tsx).
- [Frontend scripts and dependencies](../../frontend/package.json), [deployment configuration](../../frontend/next.config.mjs), and [Storybook preview](../../frontend/.storybook/preview.ts).
- [next-intl App Router setup](https://next-intl.dev/docs/getting-started/app-router) and [request configuration](https://next-intl.dev/docs/usage/configuration).
- [next-intl message syntax](https://next-intl.dev/docs/usage/translations) and [TypeScript support](https://next-intl.dev/docs/workflows/typescript).
- [Next.js 14 caching and cookie changes](https://nextjs.org/docs/14/app/building-your-application/caching) and [Server Actions](https://nextjs.org/docs/14/app/building-your-application/data-fetching/server-actions-and-mutations).
