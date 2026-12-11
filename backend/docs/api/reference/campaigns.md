# Campaign management and assignments

[API index](../README.md#endpoint-index) · [Campaign workflow](../workflows/campaigns.md)

Every route requires bearer authentication, platform approval, active access in the account's fixed organization, and completed account setup. Any such account may create campaigns. Campaign management is creator-only; platform or organization administration supplies no campaign ownership bypass. Missing or inaccessible campaigns return `404`. Responses use `Cache-Control: no-store`.

Plan 02 integration: new organization assessments use the canonical practice engine and open editing defaults. Individual respondent writes are retired; legacy individual assessment content is read-only, including inherited profile rewrites. Existing management/UI target-mode controls remain until plan 05. See [current campaign workflow](../workflows/campaigns.md) before using those compatibility fields.

## GET /api/v1/campaigns

Return the current creator's campaigns, newest first. Summaries include exact model/version, mode, deadline, requested assignment count (`participantCount`) and completed assessment count (`completedParticipantCount`). Completion now means `COMPLETED`; it excludes pending review.

## POST /api/v1/campaigns

Create a campaign with a fixed mode and exact active model version. `name` is nonblank, at most 150 characters; `endsAt` is a future ISO instant. Select 1–1,000 unique targets. Mixed targets are rejected.

```json
{
  "name": "Organization maturity review",
  "mode": "SHARED_ORGANIZATION",
  "endsAt": "2027-01-15T18:00:00Z",
  "maturityModelId": 1,
  "organizationIds": [10, 20]
}
```

For individual mode, use `"mode": "INDIVIDUAL"` and `"participantEmails": ["person@example.com"]`, omitting organization targets. Omitted mode defaults to individual for compatibility. Emails are normalized and validated; an existing email retains its account and affiliation. An unknown email remains an invitation and never provisions an account.

Return `201` campaign detail. Creation queues invitation email after commit when email is enabled. Organization requests go to current authorized receiving administrators and link to Dashboard. Delivery is asynchronous, with no delivery-status or retry guarantee. Missing model/organization returns `404`/`400`; invalid targets or inactive model returns `400`.

## GET /api/v1/campaigns/{id}

Return campaign detail: ID, name, mode, exact model/version, deadline, timestamps and `participants`. The historical `participants` array now contains **assignment summaries**, each with:

- `id` (stable assignment ID), `campaignId`, `campaignName`, `mode`, `endsAt`;
- individual `email` or `organizationId`/`organizationName`;
- `invitationStatus`, `resolvedAt`, historical `revokedAt`, `createdAt`;
- optional `assessmentId`, `assessmentStatus`, and `completed` (`COMPLETED` only).

A pending invitation displays `EXPIRED` after its campaign deadline. Extension makes the retained pending request actionable again. Accepted, declined and revoked decisions persist independently of assessment state. No answers, profiling, evidence or response-bearing audit history appear in this contract.

## POST /api/v1/campaigns/{id}/assignments/preview

Validate proposed new targets and return their assignment summaries without issuing requests. Send `participantEmails` for individual mode or `organizationIds` for shared mode. Existing targets, mixed targets and a total over 1,000 are rejected. Preview IDs are null until issuance.

## POST /api/v1/campaigns/{id}/assignments

Issue the same target payload atomically, queue invitation emails and return updated campaign detail. Duplicate targets are rejected, including unstarted/declined targets. Preview and issuance require an unexpired campaign (`410` otherwise). Existing requests cannot be withdrawn or reassigned through this flow.

## PATCH /api/v1/campaigns/{id}/deadline

Send `{"endsAt":"2027-02-15T18:00:00Z"}`. The deadline must be future and later than its current value. Extension reopens existing unsubmitted drafts and pending requests. It preserves assessment IDs, content and assignments. Expired practice sessions are closed; contributors acquire fresh tokens. Shortening, model changes and mode conversion are unsupported.

## GET /api/v1/campaigns/{id}/results

Return only progress and final-result summaries. Campaign ownership supplies no assessment content or staffing authority; broader reading requires independent organization, collaboration or platform-review authority.

| Field | Definition |
| --- | --- |
| `requestedAssignmentCount` | Every issued target, including pending, declined and unstarted targets. |
| `participatingOrganizationCount` | Accepted shared organization targets. |
| `invitedPeopleCount` | Unique recorded campaign email recipients plus direct personal collaboration invitation recipients; organization collaboration grants do not imply a person count. |
| `activeCollaboratorCount` | Unique currently authorized module assignees across shared assessments, or started individual respondents. Multiple modules/assessments never duplicate a person. |
| `submittedAssessmentCount` | Current `PENDING_REVIEW` plus `COMPLETED`. |
| `returnedAssessmentCount` | Current `CHANGES_REQUESTED`, counted separately. |
| `completedAssessmentCount` | Current `COMPLETED`. |
| `completionRate` | Completed/requested, expressed as a fraction from 0 to 1; denominator is supplied explicitly. |
| `includedResultCount` | Completed assessments with usable finite scores, once each. |
| `withheldResultCount`, `unavailableResultCount` | Completed assessments excluded from the numerical average, preserving the reason. |
| `overallAverage` | Unweighted mean of usable final scores; null when none are included. |
| `dimensions` | Dimension ID/name, nullable mean, included `responseCount`, withheld/unavailable counts. |
| `maturityLevels` | Final level or explicit Withheld/Not available category, assessment count and percentage of completed assessments. |
| `participants` | Completed assignment results: assignment/assessment ID, target email or organization, `scoreState`, nullable score/level and `evaluatedAt`. |

Compatibility aliases `participantCount`, `submittedParticipantCount`, `evaluatedParticipantCount` mean requested, submitted and completed assessments respectively. Shared results never multiply by employee/contributor count. Null/withheld scores never become zero. `evaluatedAt` remains the assessment's local `updatedAt`, rather than a new evaluation audit timestamp. XLSX exports consume this summary contract exclusively.

## DELETE /api/v1/campaigns/{id}

Delete an unused campaign and its requests; return `204`. Any linked assessment, including an empty draft, blocks deletion with `400 CAMPAIGN_HAS_ASSESSMENTS`. Deletion serializes against acceptance/target changes.

## POST /api/v1/campaigns/{campaignId}/participants/{participantId}/invitation

Return `{"participantId":12,"campaignId":3}` for the existing request. Individual links use `/assessment?campaignId=3&assignmentId=12`; shared organization links use `/dashboard?campaignAssignmentId=12`. Legacy `/assessment?campaignId=3` links remain supported for individual recipients. This endpoint does not send email, change credentials or reactivate declined/revoked requests. Ended campaigns reject link reissue with `400 CAMPAIGN_ENDED`.

## GET /api/v1/campaign-assignments

Discover the signed-in person's unstarted individual requests and, for organization administrators, their organization's unstarted requests. Approved members cannot accept for their organization unless they are its administrators. Started work appears in the standard assessment Dashboard, once per exact assessment.

## POST /api/v1/campaign-assignments/{id}/accept

The addressed person or receiving organization administrator accepts. Atomically create one fresh assessment against the campaign's exact version; return the assignment summary with its assessment ID. Shared acceptance binds creator attribution to the accepting administrator and assessed subject to the receiving organization. Concurrent/replayed acceptance returns the same assessment. Existing standalone work is never attached. Pending/declined requests grant no assessment content access.

## POST /api/v1/campaign-assignments/{id}/decline

The same recipient authority declines an unstarted pending request. Replays are idempotent. A conflicting final decision returns `409`; new acceptance after expiry returns `410`.

## POST /api/v1/campaign-assignments/{id}/open

Return the exact assessment under independent assessment-read authorization. An unstarted individual assignment may start here; shared requests require explicit administrator acceptance first. This route never creates a replacement for an existing assessment. The frontend validates campaign and assignment IDs together and preserves them through account setup and practice navigation.

Shared campaign editing, profiling, staffing, evidence and submission use the existing [shared assessment API](shared-assessments.md). The creator's campaign summary endpoints are never an alternative content API.


## Campaign target profiles

V65 adds an optional `profile` to campaign creation. Send `{"existingProfileId":"small"}` to copy a profile from the exact model version, or `{"customProfile":{"id":"ignored","name":"Campaign target","description":null,"expectedLevel":2,"requirements":[{"elementType":"dimension","dimensionCode":"D","moduleCode":null,"minimumScore":0.75}]}}` to create a campaign-specific profile. The server assigns the custom identity and validates targets, visibility, normalized score limits, duplicate references and maturity levels against the pinned version. Omit/null the selection for no profile. Model definitions are never modified.

Detail includes `targetProfile`, `profileRevision` and `profileLocked`. `PUT /api/v1/campaigns/{id}/profile` accepts `{"revision":0,"selection":{"existingProfileId":"small"}}`, or a custom/null selection. Creator-only updates atomically copy the profile into all existing drafts, increment revisions and supply it to future launches. Updates are blocked after any assessment has been submitted, including while returned. Respondents cannot set or replace campaign profiles through assessment metadata or save payloads.

Both campaign modes support inherited target comparisons on final results. Missing campaign profiles do not prevent submission after confirmation; they produce maturity results without profile evaluation. Creator progress/results grants remain summary-only and supply no new access to responses.


## Rejected recipients

An individual assignment adds `recipientRejected` and `displayName`. When the
registration is rejected, campaign-facing DTOs retain assignment IDs/counts and
return `email: null`, `displayName: "Rejected account"` and `recipientRejected: true`.
Pending invitations become `ACCOUNT_REJECTED`; prior resolved decisions remain
historical, with the rejection marker taking precedence over all actions. Screens
and exports explain that the invitation cannot be accepted. Internal delivery
recipients remain for the historical unique-person count.

The creator can include an already rejected account as an immediately closed target;
no actionable invitation is sent. Reissue returns the existing closed-request error.
Acceptance/opening cannot create work or bind another account. Organization targets
remain available to their other eligible administrators. Rejected accounts retain
their unique email; no automatic registration, reactivation or request revival is
provided. Requested assignment and invited-person counts do not shrink.
