# Language settings and Portuguese interface implementation plan

Status: draft implementation plan. Release scope confirmed through the product interview on 1 December 2026. Settings placement is deferred at the user's request while concurrent navigation/settings work is changing. Application implementation on this branch has not started.

Introduce English and European Portuguese interface messages with a small Settings dialog. Keep translations in version-controlled JSON, use the same components for both languages, and preserve current workflows and unsaved work when the language changes.

## Branch and integration

- Development branch: `feat/language-settings`.
- Isolated worktree: `/tmp/maturity-assessment-language-settings`.
- Initial base: `aebbf4b` on `main`.
- The original worktree contains uncommitted navigation, account Settings, and modal changes. Leave those changes untouched. Reconcile this branch with the accepted changes before integrating language settings into navigation or an account dialog.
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
| Applying a change | Select a language, then Save. Cancel, Escape, and close discard the pending selection. | Retained from the preceding design discussion. |
| Authenticated Settings layout | Decide whether to add Language to the account Settings dialog or use a language-only dialog once the concurrent Settings work is settled. Preserve password access in either case. | Deferred at the user's explicit request; do not reopen this question during planning. |
| Authored content | Model names, questions, answer options, descriptions, organization names, evidence, and user-entered feedback remain in their authored language. | Retained from the preceding design discussion. |

The full interface is the release boundary. Implementation can proceed feature by feature, but an intentionally partial Portuguese release would require a change to that scope.

The deferred placement decision affects the authenticated dialog's composition and Save/close behavior. It does not prevent message inventory, terminology review, or implementation of the language configuration, provider, cookie, and reusable language control. Resolve it before authenticated Settings integration, after the current Settings work is ready.

## Existing application constraints

The frontend uses Next.js 14.2.5 with the App Router, React 18, TypeScript, Tailwind, and a standalone deployment under `/filipevm`. There is no existing translation dependency or language provider. The root layout sets `lang="en"` and wraps the app in `AuthProvider`.

Text exists in components and also in presentation helpers, validation, audit descriptions, tour builders, chart labels, and notification state. Server error messages are exposed directly in several flows. Translating only JSX labels would leave parts of the interface in English.

At the initial feature-branch base, the existing modal provides styling, close controls, Escape, and scroll locking but lacks dialog semantics and focus containment. Concurrent work in the original worktree now introduces an account Settings dialog and adds modal semantics. Reassess the accepted result at integration. Settings needs a correctly labelled dialog, keyboard focus containment, focus restoration, and background interaction prevention. Reuse the final accepted foundation; if focus handling remains incomplete, use the already-installed Headless UI dialog implementation for Settings rather than creating new focus management or broadly replacing unrelated modals.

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

`LanguageSettings.tsx` owns the language selector, draft selection, and preference save interaction. Reuse it inside a small public dialog and the authenticated Settings container selected later. `SettingsButton.tsx` supplies the minimal public trigger. Reuse the accepted dialog container rather than creating a second competing account Settings component. Exact component filenames can follow the final Settings structure.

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

Keep Save disabled when unchanged or pending, prevent duplicate submissions, and expose an accessible pending state. The public language-only dialog closes on successful application. Whether the authenticated Settings dialog closes or applies the language section in place belongs to the deferred placement decision; any existing unsaved account/password fields must be preserved. If persisting fails, keep the current language and pending selection, and show a localized retryable error. A locale write does not submit, save, reset, or navigate away from an assessment.

Other tabs may keep their currently rendered language until a reload or navigation obtains the updated preference. Do not add cross-tab synchronization unless the interview requests it.

## Settings interaction

Keep the language control small: a labelled native select with `English` and `Português (Portugal)`, plus Cancel/Save behavior. The public dialog contains only that language control and its title. Authenticated placement is intentionally deferred. Do not introduce a settings page, tabs, flags, theme controls, or a generic preference schema.

Concurrent navigation/account work now makes Settings open an account dialog containing details and password controls. Do not decide its final layout or move password controls as part of this plan. After that work is accepted, resolve the deferred language placement and preserve its password functionality. Any dialog launched from the user menu must live outside the popover that closes when its trigger is clicked.

Reuse one Settings trigger on the home/login/registration screens and on password/profile/access gates. Access to language settings must not require platform approval or active organization membership. Avoid an additional toolbar or navigation redesign.

On opening, initialize the draft selection from the applied language and move focus into the dialog. Trap keyboard focus, associate its title, close with Escape, and restore focus to a stable trigger or user-menu button. Cancelling leaves the applied language and cookie unchanged.

## Translation coverage and data boundaries

Create an inventory of application-authored display text across the entire interface. Include loading and empty states, buttons, headings, placeholders, tooltips, validation, accessibility labels, fixed role/status labels, confirmation dialogs, chart legends, guided tours, audit descriptions, and notifications. Include application error/not-found states; ensure any boundary rendered outside the usual provider has access to a minimal supported fallback. Translate the assistant's interface controls, fixed welcome text, and starter suggestions separately from generated conversation content. Preserve conversation history and thread identity when language changes.

Use hooks inside React components and explicit translator/formatter arguments in pure presentation helpers that need them. Keep language state out of API services, authorization, scoring, identifiers, and persistence. Preserve tour IDs/versioning, DOM targets, and existing completion preferences.

Avoid storing rendered translated text as durable application state. Validation and persistent on-screen errors should retain a stable code/key plus parameters and translate at rendering time, so they update after a language switch. Update locale-dependent memoization and effects carefully; translation changes must not restart data fetching, autosave, tour completion, or assistant sessions.

Map existing backend error codes to localized client messages. For broad codes such as `REQUEST_REJECTED`, use an appropriate operation-specific message instead of matching English server strings. Inventory any case where a generic message would hide necessary corrective instructions; agree a targeted stable error code/parameter addition if needed. Do not claim complete validation coverage while silently discarding actionable information. Do not translate logs or internal API diagnostics.

Format displayed dates, numbers, counts, scores, and percentages using the selected locale. Preserve existing timestamp/time-zone meaning and machine-readable values. Date-only values must not move to a different day. Do not change numeric input parsing or serialized answers implicitly while localizing their labels and displayed summaries. Verify Portuguese decimal formatting against score and percentage helpers.

Stored model titles, descriptions, questions, options, evidence requirements, changelogs, author-defined profile names, and free text remain as authored. Application-authored wrapper phrases around them translate. Built-in boolean UI labels translate while the stored boolean values remain unchanged. Do not rewrite audit records or historical answers into another language.

Report/export labels, outgoing email content, and generated assistant responses are excluded. Export controls translate, but downloaded report content keeps its existing language and machine-readable structure. Avoid accidentally changing exports through shared display helpers; pass an explicit report locale or keep existing export formatting independent of the selected UI language. Backend diagnostic wording and console logs also remain unchanged.

## Implementation sequence

| Phase | Deliverable | Completion evidence |
| --- | --- | --- |
| 1. Prepare coverage | Inventory all screens and non-component messages, establish an English/Portuguese terminology list, and record the concurrent Settings work as an integration dependency. | Scope matches the interview; coverage checklist includes all application areas. |
| 2. Establish the language foundation | Add the compatible pinned dependency, messages, configuration, cookie action, provider, HTML language, metadata, fallback, and typed keys. | Production build under the existing framework; correct language on a direct request; valid/invalid cookie behavior. |
| 3. Deliver Settings and the first complete journey | After concurrent Settings work is ready, reconcile its accepted changes and resolve the deferred language placement. Connect the language control, retain password access, and translate settings/navigation plus authentication and account gates. | Working change in both directions, persistence, keyboard access, error recovery, and preserved unsaved values. |
| 4. Translate remaining features | Work feature by feature through dashboard, assessment/shared work, evaluation, organization/campaigns, model catalog/editor, and administration. Include helpers, tours, notifications, and formatting in each feature pass. | No unexplained application-authored English in completed Portuguese journeys; functional behavior remains stable. |
| 5. Verify the release | Run catalog validation and required frontend checks; exercise both languages, roles, edge states, and deployment. Document maintenance conventions and any remaining excluded content. | Acceptance criteria satisfied; bounded exceptions documented explicitly. |

Implement phases on this feature branch in small coherent commits. Each feature pass should include both languages and verification. Do not expose a production Portuguese choice until full interface coverage is complete; merging a partial rollout requires an explicit scope adjustment.

## Verification

Use the existing Node test runner for locale validation, fallback behavior, catalog structure, placeholder consistency, representative interpolation/pluralization, and error-code mapping. Parse ICU syntax with an existing library parser; do not approximate ICU grammar with regular expressions. Require matching keys, nonempty translations, and matching named arguments across the completed catalogs. Use TypeScript to reject invalid message-key references.

Add focused interaction coverage for opening Settings, cancel, Save, pending/failure behavior, persistence, and focus. Reuse an existing browser testing capability if available; keep a repeatable manual checklist if the repository has no browser test harness rather than introducing a broad testing platform for this feature.

Provide a Storybook localization decorator and both-language Settings examples so existing components using translation hooks remain renderable. Update tests that import newly localized presentation helpers to pass a translator or use representative locale fixtures. Avoid tests that only assert translation keys appear in source text.

Run the existing `yarn typecheck`, `yarn lint`, `yarn test`, `yarn build`, and `yarn build-storybook` scripts from `frontend`, addressing failures attributable to this feature and recording any unrelated baseline failures. If actionable error localization requires targeted backend code/parameter additions, add focused contract tests and the relevant Maven checks. No database migration or backend translation subsystem is planned.

For browser verification, include login/registration, account gates, the dashboard, model catalog/version pages, a live individual and shared assessment, evaluator controls, organization/campaign management, model editing with an unsaved draft, password changes, and administrator screens. Test desktop and a narrow mobile viewport, accents, long labels, and keyboard navigation. Capture the selected language on a fresh direct request, reload, logout/login, and after navigation/back/forward.

In particular, switch language with an unsaved model draft, pending assessment autosave, selected evidence file, visible validation error, and active shared practice session. Check that locale-only changes do not trigger duplicate fetches/saves, lose uploads, release or take over locks, restart chat, or reset tour progress.

## Acceptance criteria

1. English and European Portuguese render the entire application interface using the same components and routes.
2. Settings opens a small accessible dialog from every agreed entry point; password changes remain reachable.
3. Save applies and persists the chosen language; cancelling does not change it; persistence failure remains recoverable.
4. A valid saved preference determines the first server response and HTML language. Missing or invalid preferences use the agreed default without a hydration mismatch.
5. Language changes preserve the current route, unsaved input, pending uploads, editor draft, and assessment editing session.
6. Dates and numbers follow the selected language without changing stored values, time zones, scores, identifiers, or permissions.
7. Completed catalogs have matching keys and arguments, valid messages, and no empty translations; runtime fallback remains usable for unexpected missing messages.
8. Validation, tours, role/status labels, accessibility text, notifications, and application-authored audit descriptions are covered throughout the interface.
9. Authored content and excluded outputs retain their existing content and meaning; no automatic content translation or model data migration occurs.
10. Relevant automated checks, browser workflows, and the standalone build pass, with any unrelated pre-existing failure documented precisely.

## Effort and footprint

Budget 10–18 working days for complete interface coverage, including implementation and verification, for one developer familiar with the app. This is a planning estimate from the repository review; refine it after the text/error inventory. The main uncertainties are terminology review, presentation-helper changes, and preserving actionable server validation messages.

Allow roughly 2–3 days for the foundation and Settings/authentication journey, 6–11 days for the remaining features and formatting, and 2–4 days for verification and terminology/layout corrections. Waiting for the concurrent Settings work is outside this effort estimate. An early checkpoint after the first complete journey should confirm that switching does not disturb editing state before the broader extraction begins.

The preference and Settings foundation should remain a small set of configuration/components plus two catalogs. Most changes will replace display text in existing files and adapt presentation helpers, not add business logic. Do not use line counts as acceptance criteria or require a fixed number of keys.

## References

- [Root layout](../../frontend/src/app/layout.tsx), [authentication provider](../../frontend/src/context/AuthContext.tsx), [user menu](../../frontend/src/components/navigation/UserMenu.tsx), and [existing modal](../../frontend/src/components/ui/modal.tsx).
- [Frontend scripts and dependencies](../../frontend/package.json), [deployment configuration](../../frontend/next.config.mjs), and [Storybook preview](../../frontend/.storybook/preview.ts).
- [next-intl App Router setup](https://next-intl.dev/docs/getting-started/app-router) and [request configuration](https://next-intl.dev/docs/usage/configuration).
- [next-intl message syntax](https://next-intl.dev/docs/usage/translations) and [TypeScript support](https://next-intl.dev/docs/workflows/typescript).
- [Next.js 14 caching and cookie changes](https://nextjs.org/docs/14/app/building-your-application/caching) and [Server Actions](https://nextjs.org/docs/14/app/building-your-application/data-fetching/server-actions-and-mutations).
