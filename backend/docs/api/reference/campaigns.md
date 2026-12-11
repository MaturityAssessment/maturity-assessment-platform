# Organization campaigns

[API index](../README.md#endpoint-index) · [Workflow](../workflows/campaigns.md) · [Operations](../../operations/organization-campaigns.md)

All routes use `/api/v1`, bearer authentication and `Cache-Control: no-store`. Accounts need platform approval, active access in their fixed organization and completed setup. Any eligible account can create a campaign. The current campaign manager alone manages it; platform/organization administration supplies no bypass. Plan 04's reviewed deletion can transfer management, preserving original creator attribution, including for finalized campaigns and archives. Inaccessible management IDs return `404`.

## Creation, discovery and settings

`POST /campaigns` returns `201` and accepts:

```json
{"name":"Organization maturity review","endsAt":"2027-01-15T18:00:00Z","maturityModelId":1,"organizationIds":[10,20]}
```

Names have 1–150 characters, the initial deadline is future, the exact model version must be active, and 1–1,000 organization IDs must be positive and unique. Closed organizations cannot be invited. Omit `mode` and `participantEmails`; supplied targeting modes/email lists are rejected with `400 INVALID_CAMPAIGN_TARGETS`. No campaign route provisions accounts.

Optional `profile` accepts `{existingProfileId}` from the pinned model or `{customProfile}` with name, description, expected level and dimension/module minimum scores in `[0,1]`. It copies the profile; the model is unchanged. Null means no profile.

`GET /campaigns`, `GET /campaigns/{id}` and `GET /campaigns/{id}/results` retain their existing resource IDs. Summary/detail add `kind` (`ORGANIZATION` or `LEGACY_ARCHIVE`), `managementRevision`, `finalizedAt` and `frozenMetrics`. The old `mode` field is output compatibility provenance only. `participants` remains the stable assignment-summary array, adding `included`, `invitationRound`, `acceptedRound`, `retainedWork`, `removedAt`, `cleanedAt`, `organizationClosed` and historical-target metadata. Administrative summaries contain progress/status, never answers, evidence or response audit payloads.

Mutations require the latest management revision; stale requests change nothing and return `409 CAMPAIGN_STALE`:

| Route | Request / behavior |
| --- | --- |
| `POST /campaigns/{id}/assignments/preview` | `{organizationIds,revision}` validates targets without issuing invitations. |
| `POST /campaigns/{id}/assignments` | Same body; add new organizations or restore excluded stable rows into the next pending round. Already included targets conflict. |
| `POST /campaigns/{id}/assignments/{assignmentId}/remove` | `{revision}` excludes the target, records attribution/history and closes leases. Retains the exact assessment. |
| `PATCH /campaigns/{id}/deadline` | `{endsAt,revision}` extends to a later future instant and fences expired leases. |
| `PUT /campaigns/{id}/profile` | `{revision:profileRevision,managementRevision,selection}` copies the profile into currently accepted included drafts and future launches. Removed/reacceptance-pending retained work preserves its original profile. Locked after any first submission. |
| `DELETE /campaigns/{id}?revision=…` | Only an unused live campaign with no assessments or participation history. Otherwise `CAMPAIGN_HAS_ASSESSMENTS`; retained work uses reviewed exclusion/cleanup. |

Roster changes remain possible after the deadline until finalization. Newly invited work cannot start until extension; retained work can be reaccepted and read. Drafts remain frozen after deadline, while returned corrections retain their established behavior. Extension never revives old lease tokens. Model version and historical mode cannot be changed.

## Organization decisions

`GET /campaign-assignments` discovers included pending requests for current receiving organization administrators. A readded request includes its new round and retained-work context, even when it already has an assessment ID. Finalized/archive requests have no active participation actions.

`POST /campaign-assignments/{id}/accept` and `/decline` require `{invitationRound}`. Only current receiving organization administrators decide. First acceptance creates exactly one organization-owned assessment using the pinned model/profile. Concurrent/repeated acceptance of that round returns the same ID. Reacceptance restores the original ID, lifecycle, content, assignments and profile. An old round returns `409 CAMPAIGN_INVITATION_STALE`; it cannot accept or decline a later invitation. Accepted/declined decisions and removal/reinvitation events are journaled separately.

`POST /campaign-assignments/{id}/open` reads the existing exact assessment through independent content authority. Removed and reacceptance-pending work returns `403 CAMPAIGN_PARTICIPATION_INACTIVE` through every content route, including external grants, reviewer routes, evidence and logs. A manager without a separate grant receives campaign summaries only.

The retained invitation-link endpoint does not issue personal invitations; use Dashboard links containing the stable assignment ID. Organization work uses the canonical [assessment collaboration API](shared-assessments.md).

## Reporting and immutable summaries

One cohort governs list counters, detail stages, results, dimension queries, charts and export:

- Requested denominator: included targets, including pending, declined and closed organizations.
- Assessment cohort: included targets accepted for the current round, with their retained assessment.
- Aggregates: completed assessments in that cohort, using existing computed/withheld/unavailable rules. Dimension scoring keeps its own usability and normalized/profile comparisons within that same assessment-ID set.
- `activeCollaboratorCount`: distinct currently authorized saved contributors. Assignees, invitation recipients and `historicalContributorCount` are separate measures.

Closed organizations lose ordinary content access; their accepted included results remain in summaries. Removed targets contribute no included metrics. Readded pending targets count as requested invitations but their old results remain excluded until fresh acceptance.

Finalized/archive results read the versioned `frozen_summary` (`schemaVersion:1`), preserving stored counts, per-target results, levels, dimensions/profile comparisons and roster/source IDs without live-user joins. Frozen contributor metrics are labeled as recorded at freeze time. Cleanup tombstones can update administrative detail without changing stored results.

## Finalization

1. `POST /campaigns/{id}/finalization-preview` returns `{previewId,impactDigest,revision,targets,expiresAt}`. Each included target lists its saved assessment/status and whether a reviewed disposition is required.
2. `POST /campaigns/{id}/finalize` accepts `{revision,impactDigest,incompleteDispositions,operationKey}`. The dispositions map uses assignment IDs and exactly `INCOMPLETE` or `UNAVAILABLE` for every unfinished currently accepted assessment. Pending requests without work retain their roster state without fabricating a result.

Reviews belong to the actor/campaign/action, expire after ten minutes, and bind source/result content digests as well as management revision. Under organization → campaign → assignment → assessment → actor locks, finalization revalidates the review, closes leases and stores the immutable summary/finalizer snapshot atomically. No respondent/reviewer write, roster/profile/deadline change or automatic reopening is allowed afterwards (`409 CAMPAIGN_FINALIZED`). Assessment lifecycle values and completed scores are preserved.

## Separate reviewed cleanup

`POST /campaigns/{id}/cleanup-preview` is available only after finalization. It lists excluded retained assessments, file counts and blockers: unresolved review/corrections, shared file paths or other retained database references. Included work, unrelated organization work and legacy archives cannot be cleanup candidates.

`POST /campaigns/{id}/cleanup` accepts `{previewId,impactDigest,operationKey}`. It rechecks the actor's current reviewed candidates, deletes safe dependent content in one transaction, preserves target/history tombstones and records physical file work. Blocked candidates stay retained. A durable worker removes files only after commit, checks remaining references and confines deletion to evidence storage. Failures are recorded and retried; they do not restore purged content or change final results. Cleanup is never triggered by passing a deadline or finalizing.

Finalization/cleanup use client UUID operation keys. Committed retries return the recorded outcome; reuse for a different action/target/body returns `409 OPERATION_KEY_CONFLICT`. Outcomes contain the operation ID, action and assessment/file counts.

## Legacy archives

V72 captures individual campaigns before converting their assessments to the unified engine. Each historical participant/assessment remains separate, including multiple entries attributed to one assessed organization. Unstarted entries use only immutable bound-account organization attribution; unknown emails remain unresolved. Later registrations never claim them. Public snapshots contain organization labels/historical-entry IDs and no invitation emails. Archive writes return `409 LEGACY_CAMPAIGN_READ_ONLY`; exact granted content reads remain subject to current access and removal/closure precedence. Manager succession preserves archive access and original creator snapshots.
