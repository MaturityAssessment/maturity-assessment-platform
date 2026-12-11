# Legacy campaign response compatibility

All routes require an approved, active account with completed setup and current content access. Campaign IDs identify resources; they are never credentials.

`GET /api/v1/campaign-response/{campaignId}` reads the account-bound **existing** historical assessment, returning `{campaignName, participantEmail, endsAt, assessment}`. It never binds an unclaimed invitation or creates work. A participant without retained work receives 404 (or the established inactive/deadline error).

`PUT /api/v1/campaign-response/{campaignId}` and `POST /api/v1/campaign-response/{campaignId}/submit` return `410 INDIVIDUAL_ASSESSMENTS_REMOVED` without processing a snapshot or files. Legacy individual campaign assessments expose `LEGACY_ARCHIVE` availability and deny respondent/evaluator writes while preserving lifecycle and historical data. V72 supplies persistent organization-attributed archive/result snapshots. Unknown archived recipients never bind to later registrations, and archive mutations remain closed.

`GET /api/v1/campaign-response/{campaignId}/evidence/{evidenceId}/download` and existing logs remain read-only compatibility paths, subject to current identity, assessment association and content access. Accepted organization campaigns open their exact assessment through the [canonical organization workflow](../workflows/assessments.md), including practice leases/saves and host-admin submission.
