# Campaign identity and legacy-code map

Updated against repository source on 2026-11-28. This is a source audit, not a
verification that any particular deployed database has applied its migrations.

## Organization platform update — 11 December 2026

V72 and [plan 05](plans/organization-platform-update/05-organization-campaigns.md) supersede the active personal-target/claim behavior described in the historical audit below. New campaigns target organizations only. Stable assignments retain inclusion, invitation rounds and the exact assessment through removal/reacceptance. Legacy individual rows become read-only organization-attributed archives; unclaimed recipients remain unresolved and never attach to later accounts. Managers can be replaced during reviewed deletion without changing original creator attribution or frozen summaries. See the [current API](../backend/docs/api/reference/campaigns.md) and [operations handoff](../backend/docs/operations/organization-campaigns.md).

The remaining sections preserve the earlier identity audit and are historical where they describe personal authoring/registration claims.

## Current account model

All authenticated people are organization-bound `User` accounts. `UserRole` contains
`USER`, `CURATOR`, and `ADMIN`; organization administrator privileges and access
are independent. A campaign invitation reuses an existing account by normalized
email, or remains an unclaimed email invitation until the recipient registers with
a fixed organization. No email-only account is created.

`CampaignParticipant` retains the stable assignment identity. Individual targets bind their invited account; organization targets bind the receiving administrator who accepts and creates the fresh shared assessment. `user_id` is nullable before registration/claim for individual targets and before acceptance for organization targets. Email and organization targets are mutually exclusive; one assessment belongs to each assignment.
Normal platform approval, organization access and password/profile setup gates
apply to all campaign data. Membership survives password changes and retains
campaign-specific revocation and associated assessment identity.

| Concern | Source | Current behavior |
| --- | --- | --- |
| Roles and account flags | `backend/src/main/java/com/master_thesis/maturity_assessment/auth/models/UserRole.java`, `User.java` | Three platform roles; `passwordChangeRequired`, `temporaryPasswordExpiresAt`, `profileCompletionRequired`, `initialCredentialsPending`, and approval state belong to the user. |
| Provisioning | `backend/src/main/java/com/master_thesis/maturity_assessment/auth/services/AccountProvisioningService.java` | Reuses existing accounts without changing credentials; unknown email addresses return no account. New invitees register with a fixed organization. Approval activates founders and issues initial credentials only when needed. |
| Temporary credentials | `backend/src/main/java/com/master_thesis/maturity_assessment/auth/services/PasswordService.java` | Temporary passwords expire after 24 hours. Password change clears the required-change flag and expiry. |
| Access gate | `backend/src/main/java/com/master_thesis/maturity_assessment/config/JwtAuthFilter.java`, `SecurityConfig.java` | Normal bearer authentication; setup restrictions enforced before application access, including campaign endpoints. |
| Membership | `backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/models/CampaignParticipant.java`, `repository/CampaignParticipantRepository.java` | Optional `User` before claim; registration binds outstanding email-only requests; writes/opening preserve that account ID and only claim a pending legacy unbound invitation by email. |
| Campaign creation/link recovery | `backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/services/CampaignService.java`, `email/CampaignInvitationEmailService.java` | Creates memberships; emails a campaign-ID link. `reissueInvitation` returns retained IDs without reviving declined/revoked requests; it does not rotate authentication tokens. |
| Campaign assessment access | `backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/controllers/CampaignRespondentController.java`, `services/CampaignRespondentService.java` | Signed-in user plus active membership; wrong account denied; expiry freezes drafts while authorized reading and returned corrections continue. Separate resource routes remain intentional. |
| Assessment ownership | `backend/src/main/java/com/master_thesis/maturity_assessment/assessments/models/Assessment.java`, `services/AssessmentService.java` | User owns the assessment; campaign assessments additionally reference a campaign and membership. Campaign overloads resolve membership scope, not another authentication type. |
| Evidence | `backend/src/main/java/com/master_thesis/maturity_assessment/assessments/services/EvidenceService.java`, `AssessmentEvidenceWorkflowService.java` | Campaign overloads check membership; uploader is the membership's normal user. |
| Frontend | `frontend/src/app/assessment/layout.tsx`, `AssessmentFlow.tsx`, `useAssessmentAutosave.ts`, `assessmentRoutes.ts` | Exact campaign, assignment and assessment IDs select the assessment context; normal authentication is still required. Campaign management uses membership/progress DTOs named `CampaignParticipant`. |
| New audit records | `backend/src/main/java/com/master_thesis/maturity_assessment/assessments/services/AssessmentAuditService.java`, `models/AssessmentLog.java` | `actorUserId` is always the person. `actorCampaignParticipantId` is optional membership context. `actorRole` identifies `RESPONDENT` or `EVALUATOR` for the action, not a platform account type. Evaluator records use the reviewer's user ID and do not inherit the respondent's membership ID. |

## Legacy artifacts and their disposition

| Artifact | Location | Classification / disposition |
| --- | --- | --- |
| Original accountless campaign schema and hashed invitation tokens | `backend/src/main/resources/db/migration/V21__add_campaign_persistence.sql` | Historical migration. Preserve it; V43 supersedes this identity model. |
| Removal of accountless access | `backend/src/main/resources/db/migration/V43__campaign_user_accounts.sql` | Historically added required membership `user_id` (V61 permits null only for unclaimed email invitations), removes invitation token hashes and participant-only evidence uploaders, requires assessment user ownership. Includes a pre-launch reset of old campaign data; do not rerun as a cleanup script. |
| Old `campaignToken` query parameter | `frontend/src/app/assessment/layout.tsx` | Intentional rejection of old links with a request for a new invitation; grants no access. |
| `X-Campaign-Token` in tests | `backend/src/test/java/com/master_thesis/maturity_assessment/campaigns/controllers/CampaignRespondentSecurityTest.java` | Negative regression test asserting old token-only requests are unauthorized. Keep it. |
| Old schema columns in fixtures | `backend/src/test/java/com/master_thesis/maturity_assessment/campaigns/CampaignAccountMigrationTest.java`, `assessments/services/PracticeEvidenceMigrationTest.java` | Historical migration inputs, not runtime authentication. Keep them to test upgrades. |
| Accountless participant described as a user type | `PROJECT_OVERVIEW.md` | Corrected to an invited member using a normal account. |
| Accountless participation and token replacement claims | `CORE_FEATURES.md` | Corrected to authenticated accounts, membership reactivation, and stable campaign links. |
| Token-link/hash email description | `backend/README.md` | Corrected to campaign-ID links and normal sign-in. |
| Unauthenticated membership and removed hash column | `DATABASE_SCHEMA.md` | Corrected to the current user-backed membership schema and required assessment user ownership. |
| `CampaignParticipant` naming | Backend entity/repository/DTOs and frontend campaign types | Active membership terminology, not dead authentication code. A rename to `CampaignMembership` could improve clarity, but would span API contracts, persistence mappings, and tests; no rename was performed in this mapping. |

No runtime token-only campaign authentication path was found in the inspected
backend or frontend source. Existing tests and current API documentation explicitly
require normal accounts. Older migrations and negative tests intentionally retain
references to the retired model.


V64 adds `CampaignAssignmentService` and `/api/v1/campaign-assignments` for discovery, administrator participation decisions and exact opening. Dashboard and the standard assessment flow serve both modes. Campaign ownership supplies summary progress/results only; independent organization/collaboration/reviewer grants control content. The [campaign API](../backend/docs/api/reference/campaigns.md) defines counts and compatible participant-named aliases; [release notes](../backend/docs/operations/campaign-assignments-release.md) describe the data-preserving upgrade.


V66 retains rejected accounts and their reserved normalized emails. Personal
campaign requests remain, with a persisted rejected-recipient marker and concealed
identity in campaign summaries/exports. Pending collaboration and membership
invitations also close. Account-ID-bound access tokens prevent a later account
from authenticating through an earlier account's email-only token. No automatic
reactivation, ghost-account reassignment or deletion of historical targets occurs.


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
