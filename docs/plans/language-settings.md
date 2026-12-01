# Language settings and Portuguese interface implementation plan

Status: implementation plan ready for review, organized into incremental tasks. Release scope confirmed through the product interview on 1 December 2026. The completed Settings work has been reviewed and integrated into this branch. Language implementation has not started.

Introduce English and European Portuguese interface messages with a small Settings dialog. Keep translations in version-controlled JSON, use the same components for both languages, and preserve current workflows and unsaved work when the language changes.

## Branch and integration

- Development branch: `feat/language-settings`.
- Isolated worktree: `/tmp/maturity-assessment-language-settings`.
- Original base: `aebbf4b` on `main`. Completed navigation/account Settings changes from `c0a43a7` have now been merged from `main` into this branch.
- Reuse the completed account Settings dialog and accessible shared Modal. Leave the original `main` worktree untouched while implementing this feature in its dedicated worktree.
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

The frontend uses Next.js 14.2.5 with the App Router, React 18, TypeScript, Tailwind, and a standalone deployment under `/filipevm`. There is no existing translation dependency or language provider. The root layout sets `lang="en"` and wraps the app in `AuthProvider`.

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

All tasks are currently not started. Track completion in this table and record substantive evidence alongside the task when it is finished. Keep the architecture and product rules in this plan instead of duplicating them in separate task documents.

| Task | Deliverable | Dependencies | Completion evidence |
| --- | --- | --- | --- |
| L01 | Inventory and conventions: list all screens and text-bearing helpers; agree a short terminology list, namespaces, formatting rules, and error-code mapping needs. | None. | Coverage checklist includes every app area, assistant UI, tours, chart/audit text, accessibility, and error states; excluded content is explicit. |
| L02 | Localization foundation: compatible pinned dependency, JSON catalogs, request configuration, cookie action, root provider, HTML language/metadata, fallback, typed keys, catalog checks, and Storybook provider. | L01. | Correct first response for both supported locales; invalid/missing preference falls back; interpolation/plurals and catalog checks work; existing framework and production build remain usable. |
| L03 | Settings and shared shell: language section in the completed account dialog; reusable public dialog/trigger; translated navigation, common controls, role/status labels, feedback controls, and fixed assistant UI/welcome/suggestions. | L02. | Both directions apply and persist; Cancel/failure/focus work; password fields and assistant threads survive language Save; first state-preservation checkpoint below passes. |
| L04 | Authentication and account gates: home, login, registration/invitations, password changes, profile completion, organization access screens, and their language triggers. | L03. | Every account state can select a language without data access; messages and validation translate; logout/login preserves preference and entered forms survive switching. |
| L05 | Dashboard, domains, and model catalog: lists, filters, cards, model/version detail, empty states, dashboard help/tours, and associated display helpers. | L03. | A complete discovery/resume journey works in both languages; authored model content stays intact; locale-dependent labels and dates update. |
| L06 | Assessment and shared work: setup, module/practice/question flow, evidence, profiling, team controls, review, results UI, logs, notifications, tours, and associated helpers. | L03. | Individual/shared/campaign assessment flows translate; autosave, files, answers, scores, leases, and submission behave as before; report contents remain unchanged. |
| L07 | Evaluation: queue, evaluation controls, feedback/review states, and evaluation display helpers, reusing the translated assistant shell. | L06. | Evaluator journeys translate and language changes preserve unsaved review input and assistant conversation/thread identity. |
| L08 | Organization management: overview, people, invitations, access decisions, details/history, and management dialogs. | L03. | Member/admin views, roles, invitations, validation, and history descriptions translate without changing permissions or organization data. |
| L09 | Campaign management: creation, invitations, settings, participants, progress/results charts, and related formatting. | L06, L08. | Creator and participant UI translates; deadlines/data retain their meaning; SVG/chart text is readable; exported content is unchanged. |
| L10 | Model editor: all steps, structure/rule editors, import/review/validation, target profiles, and associated presentation helpers. | L05. | Editor controls and validation translate; unsaved drafts, undo/revert behavior, canonical codes, import/export schema, and authored content remain intact. |
| L11 | Administration: user provisioning, approvals, administrative assessment lists/actions, and their dialogs, validation, notifications, and accessibility text. | L04. | Admin journeys translate; provisioning errors remain actionable; account/organization permissions and temporary-password behavior remain unchanged. |
| L12 | Release verification and maintenance notes: complete the coverage sweep, terminology/layout review, both-language workflow checks, production/Storybook builds, and documented conventions. | L01–L11. | All acceptance criteria below pass; known baseline failures and excluded outputs are recorded precisely; full interface coverage is ready for release. |

Each task includes its English and Portuguese messages, relevant presentation-helper and formatting changes, and focused verification. Do not create a later cleanup task to translate missed validation or accessibility text. Catalog parity applies to all keys introduced so far; it does not require inventing unused placeholder messages for screens scheduled later.

Complete L01–L03 first. Before the broad translation pass, switch language with an unsaved assessment answer, a selected evidence file, an unsaved model draft, entered password fields in Settings, and an existing assistant conversation. Verify that the root/provider update itself preserves them and the active shared editing session. This early checkpoint catches architectural problems before they spread. Repeat relevant checks when each feature is localized, since new translation hooks can affect effect dependencies and memoization.

After the shared foundation and Settings are stable, feature tasks can be reordered within their dependencies. L04/L05/L06/L08 are separate feature passes, not fully isolated implementations: they still share catalogs and common components. Work sequentially on `feat/language-settings` with small coherent commits; do not introduce a branch per screen or task. If a necessary shared helper changes, include its dependent call sites in the same commit or explicitly finish that dependency before the feature task.

Keep shared conventions stable after L02. Do not build a generic translation abstraction merely to make tasks appear independent, split the two JSON catalogs solely by task ownership, or refactor unrelated business logic during translation. Use this plan and the task IDs as the handoff contract.

The feature branch can contain a partially translated interface during development. Do not expose a production Portuguese choice until L12 confirms full interface coverage; a partial release would require an explicit scope change. No feature-flag framework is needed while this work remains on its dedicated branch.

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
