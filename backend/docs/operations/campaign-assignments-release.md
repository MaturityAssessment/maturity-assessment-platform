# Campaign assignments release procedure

V64 requires the organization foundation (V61), shared assessments (V62) and retained audit consolidation (V63). Apply the backend and frontend together: reporting names, invitation states, deadline behavior and summary-only exports change together. This implementation does not deploy or migrate application data.

## Before migration

Back up the database and retain its restore procedure. Run [the read-only preflight](campaign-assignments-preflight.sql) against the existing V63 database. Resolve inconsistent identity/model links and duplicate targets; do not discard or merge assessments belonging to users in the same organization. Retain before/after ID inventories for campaigns, participants, assessments, evidence and audit history, including unstarted invitations.

V64 adds campaign mode, organization targets, invitation state and historical delivery-recipient sets in place. Existing campaigns become individual; existing participant IDs become assignment IDs. Started requests become accepted, revoked requests remain revoked and unstarted requests remain pending. Existing campaign/user/assessment composite keys remain valid. Organization acceptance records the receiving administrator as creator and the organization as assessed subject. SQL triggers reject mixed targets, configuration changes, deadline shortening, moving existing work into campaigns and inconsistent shared subjects/modes.

Only new versioned SQL is applied; historical V43's destructive prelaunch reset is not replayed. This repository still lacks a complete empty-database Flyway baseline. Verify an upgrade on a disposable copy of the intended historical baseline before production rollout.

## After migration

Compare identity sets/counts and retained content/history. Every existing campaign must be `INDIVIDUAL`, with separate assessment instances preserved. Check retained campaign-only invitation links, exact assignment links, and registration/setup return destinations. Deploy frontend exports with the new summary contract; legacy participant PDF/XLSX actions that loaded full assessments are removed from the campaign workspace.

Practice leases on unsubmitted campaign drafts expire no later than their campaign deadline. A cleanup job closes expired draft sessions every 30 seconds (`app.campaigns.deadline-cleanup-ms` controls the interval); server checks deny writes at the deadline independently of cleanup. Extension closes retained expired sessions before reopening work. Returned assessments use the editable exception, existing correction rules and newly acquired sessions.

## Smoke checks

Use separate signed-in browser sessions for a creator, two organization administrators and contributors. Create both modes and inspect assignment previews; decline one request and verify the denominator remains unchanged. Race two receiving administrators accepting the same organization request and verify one assessment. Open multiple assessments of the same model and retain exact assignment/assessment identity through navigation and setup.

Confirm the creator sees progress/final summaries without another organization's answers, evidence, audit payloads or staffing authority. Test an independent external collaboration grant and overlapping organization grants. Revoke the contributor's own organization access and retry retained-token reads/downloads and writes.

Exercise competing practice entry, independent saves, active-editor submission, expiry during editing, stale retries after extension, evaluator return after expiry and correction/resubmission in both modes. Verify six contributors in two accepted organization assignments report six active collaborators and at most two assessment results. Export XLSX with computed, withheld and unavailable final results and compare every count/denominator with the UI and API.

Browser smoke testing and production upgrade rehearsal remain release operations even when automated API, concurrency, SQL and frontend checks pass.


## Campaign profiles V65

Apply V65 before running the profile follow-up backend. It adds nullable JSON profile snapshots to campaigns/assessments and a campaign profile revision, without rewriting IDs, content or stored final results. Deploy frontend/backend together because every missing-profile submission now requires explicit acknowledgement. Historical stored no-profile comparisons remain intact; responses omit evaluation when no actual profile is selected.

Smoke-test selecting an existing model profile and creating a custom profile in both campaign modes. Confirm all existing drafts and later assignments inherit it, respondents have read-only profile context and model definitions stay unchanged. Submit one assessment and verify subsequent campaign profile edits are refused. For standalone and campaign work with no profile, test both cancelling and accepting the confirmation: cancellation must retain editable work, acceptance must produce normal maturity results with no profile evaluation. Evidence, deadline and required-answer failures must still block submission independently.


## Retained rejection and token identity V66

Apply the new V66 migration after V65; do not edit previous migrations. It adds
rejection audit columns and recipient markers, extends status checks and prevents
rejected identities/emails from being purged or implicitly reactivated. Existing
account/assignment/content IDs and result denominators remain intact. Historical
records deleted before this release are not reconstructed.

Deploy the matching backend and frontend together. Legacy access tokens without
an account ID become invalid; valid persisted refresh tokens can renew them for
their original enabled account, otherwise users sign in again. Rejection increments
credential version, removes refresh tokens, closes pending personal invitations
and suppresses delayed invitation delivery. Rejected account administration has
its own listing; campaign JSON/XLSX output conceals recipient identity.

Rehearse V66 against a disposable migrated copy and verify reserved-email duplicate
rejection, retained counts/IDs, old token and direct-link denial, delayed mail
suppression, concurrent issuance/rejection and another administrator's continued
access to organization requests. Run a browser smoke check of admin rejection,
rejected listings and campaign exports before rollout. The local automated checks
do not apply migrations to an application database or establish production rollout.


Personal invitation recipient identity is fixed once known. V66 adds nullable
`recipient_user_id` to collaboration and organization invitations, separately from
the account that accepted a grant. Known recipients bind at issuance; registration
binds outstanding email-only personal requests atomically before other invitation
writers resume. First binding is allowed; database triggers reject detachment or
replacement. Accepted grants retain their existing acceptance identity.

Registration uses the exclusive identity barrier so it cannot miss concurrently
issued email-only requests. An email edit/removal closes legacy unbound pending
invitations addressed to the old email; a replacement account cannot rediscover
those closed invitations by email. No historical owner is inferred by migration
from an email alone. Invitations to genuinely unknown recipients remain supported.
