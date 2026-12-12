# Organization, shared assessment and campaign consistency review and fix plan

Initial review: 25 November 2026. Revalidated and policy agreed with the user on 28 November 2026 against source commit `37502a8`.

Status: implemented in the workspace on 28 November 2026, with verification and
release limits recorded below. The user accepted retained rejection, email
reservation, concealed campaign identity and administrator-only reconsideration,
then authorized implementation. The findings/reproduction and ordered steps below
retain the original review baseline; the delivered implementation section records
the resulting changes. No application-database migration or deployment is claimed.

## Scope and baseline

The reviewed update consists of:

- [Organizations and membership](organizations-and-membership.md), with its [execution record](organizations-and-membership-execution.md).
- [Shared assessments](shared-assessments.md), with its [execution record](shared-assessments-execution.md).
- [Campaign assignments and reporting](campaign-assignments-and-reporting.md), with its [execution record and profile follow-up](campaign-assignments-and-reporting-execution.md).

The implementation includes fixed organization affiliation, independent platform/organization access, shared module assignments and practice leases, individual/organization campaigns, summary-only creator reporting, and campaign-owned target profiles. V61–V65 contain the baseline migrations; V66 adds the retained-rejection correction. Missing profiles now permit submission after explicit confirmation, without profile evaluation.

The initial review was source-only. The 28 November follow-up reproduced the rejection behavior through authenticated API tests against a disposable PostgreSQL cluster, checked the profile contracts and migrations, and examined invitation/account identity. An additional token-identity issue was reproduced at the validation-method level. Verification and its limits are recorded below. This remains a focused review rather than an exhaustive security or concurrency audit. The older evaluation-engine/discussion and branching-redesign plans remain outside this follow-up.

## Baseline findings and implementation order

| Finding | Category | Priority | Proposed next step |
| --- | --- | --- | --- |
| 1a. Access-token validation does not distinguish account IDs sharing an email and credential version | Identity/security | First | Bind access tokens to the immutable account ID; reject email-only fallback. |
| 1b. Pending-account rejection deletes campaign assignments | Behavior and policy mismatch | Next, with invitation and identity safeguards | Implement retained rejection and closed historical requests under the accepted policy below. |
| 2. Profile documentation contradicts V65 | Documentation | Second | Reconcile existing sections with the confirmed profile rules. |
| 3. Onboarding documentation describes obsolete account behavior | Documentation | Second | Align request examples and lifecycle descriptions with fixed affiliation and deferred account creation. |
| 4. Cross-plan summaries still describe delivered work as pending | Documentation | Second | Update current-status summaries while preserving historical execution records. |

Findings 2 and 4 and the existing onboarding-documentation errors can be corrected independently. Publish the new rejection contract with its implementation, so current API documentation does not describe a planned behavior as already available.

## Finding 1 Pending account rejection deletes campaign assignments

### Context and observed behavior

Campaign reporting uses every issued assignment as its denominator, including unstarted and declined targets. The [campaign reporting contract](campaign-assignments-and-reporting.md#reporting-contract) requires an explicit policy before adding assignment withdrawal or denominator changes.

Campaign creation matches an existing account by normalized email. If that account is already platform-pending, the assignment can hold its `user_id` even though the person cannot start work yet. [Account provisioning](../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/services/AccountProvisioningService.java) does not approve or reassign that account.

At the baseline, `AdminController.rejectPendingUser` called `participants.deleteByUserId(id)` before deleting the pending account. See [AdminController](../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/controllers/AdminController.java), particularly the rejection method around line 190. Normal account deletion, in the same controller, already refuses deletion when campaign memberships exist.

Because [CampaignService](../../backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/services/CampaignService.java) derives requested totals from persisted assignment rows, rejection removes the requested target and changes campaign totals. The assignment identity and associated recipient history are also removed rather than retained as a historical request.

This is conditional: an invitation issued before an account exists can still have `user_id = null`, so rejecting a subsequently registered account may leave that request intact. The two onboarding orders can therefore produce different reporting history.

### Reproduction completed on 28 November

Temporary diagnostic tests used real registration/campaign services and bearer-authenticated admin endpoints. They asserted the current defect, not the desired fixed behavior, and were removed from the repository after verification.

| Order | Observed result after rejection |
| --- | --- |
| Register pending account, then issue its campaign request | Normal deletion first returned `400 USER_HAS_CAMPAIGN_MEMBERSHIPS`. Rejection then returned `200`, deleted the account and assignment, removed invitation recipients, and reduced requested assignments and invited people from 1 to 0. |
| Issue email-only request, then register pending account | The request remained unbound. Rejection deleted the account but retained the assignment; requested assignments and invited people stayed at 1. |

### Accepted policy: retained rejection and permanent request closure

The following decisions were accepted by the user on 28 November:

1. Platform administrators can reject a pending registration even when requests reference it. Campaign participation must not veto that decision.
2. Retain the rejected account with its original immutable `users.id`, normalized unique email, fixed affiliation and audit relationships. It is not a usable account, and historical contributions are not transferred to a shared ghost account.
3. Keep the email reserved across pending, approved and rejected accounts. Registration cannot replace or automatically reactivate an existing account, including one whose mailbox has changed hands.
4. Preserve campaign assignment IDs, recipient history and requested-assignment/completion denominators. Rejected recipients also remain included in the historical invited-person count; active participation is a separate measure.
5. Campaign-facing APIs, screens and exports show **Rejected account** and explain that the invitation cannot be accepted, without exposing the person's name or email. Internal retention is distinct from public display.
6. Permanently close the rejected person's pending individual requests. Old links, direct API calls, reissue and deadline extensions cannot make them actionable again. Later account reconsideration must not revive them implicitly.
7. Cover both already-bound requests and outstanding email-only requests addressed to the rejected registration. Review other personal collaboration/membership invitations for the same problem.
8. A request addressed to an organization remains available to its other eligible administrators; one person's rejection must not reject the organization.
9. Access tokens, ownership and accepted personal grants must distinguish immutable account IDs. Matching an email must not transfer another account's identity or privileges.
10. Any future reconsideration is an explicit administrator decision about the same person's original account. Mailbox access alone is insufficient evidence of identity continuity. No automatic reactivation flow was accepted.

Rejecting registration remains distinct from withdrawing an issued campaign request. The request stays in history with a clear unavailable-recipient explanation. Requests to unknown or pending recipients remain supported; no new approved-recipients-only campaign policy was selected.

### Additional identity finding: access tokens can cross account IDs

[User](../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/models/User.java) already has an immutable primary key and a unique generated normalized email. [Registration](../../backend/src/main/java/com/master_thesis/maturity_assessment/organizations/OrganizationService.java) checks for the email before creation. Existing uniqueness prevents simultaneous duplicates, but account deletion releases the address. Claimed campaign assignments and accepted personal collaboration grants use account IDs; unclaimed campaign requests and pending personal collaboration invitations still use email matching.

[JwtUtils.generateAccessToken/validateToken](../../backend/src/main/java/com/master_thesis/maturity_assessment/config/JwtUtils.java) at the baseline used an email subject and password version without comparing account IDs. [JwtAuthFilter](../../backend/src/main/java/com/master_thesis/maturity_assessment/config/JwtAuthFilter.java) loads the account by that subject. A disposable Java diagnostic invoked those baseline compiled methods with account IDs `101` and `202`, the same fictional email and password version zero: the first account's token validated for both accounts. Changing the second account's password version to one made validation fail.

This confirms the missing account-ID check at method level. A full HTTP exploit involving deletion, recreation, approval and an unexpired session was not performed. It also does not establish that all historical records transfer to a replacement account: many existing content checks already use account IDs. The access-token issue is independently relevant to normal deletion or email changes, beyond pending-account rejection.

The active refresh flow uses [persisted opaque tokens](../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/services/RefreshTokenService.java) bound to a user and credential version. Preserve that binding and its approval checks; do not confuse it with the JWT refresh helper in `JwtUtils`.

### Source map for implementation

| Area | Primary files and methods |
| --- | --- |
| Account lifecycle and reservation | [AdminController](../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/controllers/AdminController.java): rejection, deletion and email edits; [UserApprovalStatus](../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/models/UserApprovalStatus.java); [AccountProvisioningService](../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/services/AccountProvisioningService.java): approval and invitee lookup; [AdminUserService](../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/services/AdminUserService.java): provisioning. |
| Authentication | [JwtUtils](../../backend/src/main/java/com/master_thesis/maturity_assessment/config/JwtUtils.java), [JwtAuthFilter](../../backend/src/main/java/com/master_thesis/maturity_assessment/config/JwtAuthFilter.java), [AuthenticationController](../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/controllers/AuthenticationController.java), refresh/password services. |
| Campaign requests and reporting | [CampaignService](../../backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/services/CampaignService.java): creation, target addition, reissue, summaries and counts; [CampaignAssignmentService](../../backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/services/CampaignAssignmentService.java): discovery/decisions/summary; [CampaignRespondentService](../../backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/services/CampaignRespondentService.java): claim/open/save/submit; [participant repository](../../backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/repository/CampaignParticipantRepository.java). |
| Other personal invitations | [SharedAssessmentService](../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/services/SharedAssessmentService.java): pending email discovery and acceptance; [CollaborationGrant](../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/shared/CollaborationGrant.java): accepted account identity; organization invitation registration/acceptance in `OrganizationService`. |
| Database invariants | [V61](../../backend/src/main/resources/db/migration/V61__organizations_and_membership.sql): normalized email and fixed affiliation; [V64](../../backend/src/main/resources/db/migration/V64__campaign_assignments.sql): assignment identity and recipient history; existing user/assessment composite foreign keys. |
| Presentation and types | [Admin users](../../frontend/src/app/admin/users/page.tsx), [API types](../../frontend/src/api/types.ts), [organization types](../../frontend/src/api/organizations.ts), [campaign participants](../../frontend/src/app/curator/campaigns/[id]/CampaignParticipantsTab.tsx), [dashboard requests](../../frontend/src/app/dashboard/components/CampaignAssignments.tsx), campaign summary/export mappers. |

### Ordered implementation steps

**1. Bind access tokens to account identity.** Add a permanent regression for the different-account-ID/same-email/same-version case before changing validation. Include a required immutable user-ID claim and compare it with the loaded account. Keeping the email subject for compatibility with current lookups is a possible small implementation; changing all usernames is unnecessary. Tokens without the ID must fail closed rather than fall back to email-only validation. Valid persisted refresh tokens may mint replacement access tokens only for their exact, still-enabled account. Retain credential-version, expiry, password/profile and organization gates. Document how clients renew sessions across deployment.

**2. Define transaction ordering and competing-operation tests.** Rejection currently locks organization then user; campaign decisions lock campaign, assignment then actor. Campaign creation/target addition and personal grant issuance must serialize their recipient checks with rejection. Retaining the user removes the old deletion/foreign-key conflict, so a recipient read before rejection must not be allowed to insert an actionable request afterward. Design one ordering/serialization protocol, recheck state under it and order multi-recipient locks consistently. Avoid adding inverse user-to-campaign or user-to-assessment locks without checking the existing writers.

Specify real competing transactions for rejection versus campaign creation, target addition, invitation acceptance, approval and personal collaboration invitation issuance, and run them against steps 3–4. Assert the outcome: a request issued before rejection is closed; one issued afterward recognizes rejection; no approval/access bypass, deadlock, partial deletion or post-commit actionable email occurs. Stages 3–5 form one release unit, even if their source changes are reviewed separately.

**3. Add retained rejection and audit state.** Introduce an explicit rejected approval state, retaining the account ID/email/affiliation and recording rejection time and administrator identity. Add a new versioned migration after V65, including affected enum/check constraints; do not edit applied V61/V64/V65 migrations. Use a transactional lifecycle service for rejection instead of deleting participants and users in the controller. Login, refresh, password reset, existing bearer tokens and data routes must deny rejected accounts. Increment credential version and revoke persisted refresh tokens in the rejection transaction. Add rejected-state API/types and an administrator listing/filter; a successful rejection moves the record out of pending rather than removing its identity.

Existing approval accepts only `PENDING`; do not accidentally make it approve a rejected account. A future reconsideration workflow needs explicit identity verification and a reviewed state transition. It is outside the first correction. Retain current self-removal and organization safeguards. General deletion and email editing must not purge a rejected row or release its reserved address through another endpoint; account-removal routes must not bypass the accepted registration-rejection policy.

**4. Preserve and close personal requests atomically.** For the rejected account, keep bound assignments and close pending/unstarted requests with a persisted account-rejected outcome or reason. Reconcile relevant unclaimed email-only requests using the same normalization as registration; an initial null-to-account binding is permitted by V64, while clearing/replacing an established binding is not. Preserve existing resolved invitation decisions, assessment lifecycle and contribution history; represent recipient unavailability separately where necessary. An organization target is not a personal request.

Apply the same closure rule to outstanding personal collaboration and registration invitations so no route can bypass it. Existing accepted personal grants retain their original account ID and become unusable through the rejected-account gate. Inventory email-based claim paths and known-account invitation targeting; ensure no accepted/bound grant is rediscovered as a fresh email invitation for another account. Do not retroactively infer a different historical owner from an email alone.

Campaign creation, preview, target addition and invitation delivery must recognize rejected recipients. Implementation default to review with the change: if a new campaign request includes a rejected account, preserve an immediately closed, visibly rejected target and send no actionable invitation. Unknown and pending recipients retain the existing invitation flow. Reissue and all claim/open/accept/save/submit paths must enforce closure server-side before binding or creating work. Account reconsideration never implicitly reopens a closed request.

**5. Deliver clear, identity-concealing campaign output.** Mask recipient identity in server DTOs, not only rendered cells. Use a stable assignment ID plus display label/reason so screens, JSON and exports can show **Rejected account — invitation cannot be accepted** without exposing its email, name or invited-recipient list. Retain internal recipient data needed for unique-person counting and audit; this is concealment in campaign output, not full data erasure. Keep requested, invited, completed and completion-rate values stable. Disable link-copy/reissue actions, including direct API attempts. The admin view retains the information needed to administer the rejected account and displays useful API errors.

**6. Publish the new contract with its implementation.** Update the [administration reference](../../backend/docs/api/reference/administration.md), [authentication/user reference](../../backend/docs/api/reference/authentication-and-users.md), [access rules](../../backend/docs/api/authentication.md), [campaign contract](../../backend/docs/api/reference/campaigns.md), [campaign identity map](../campaign-identity-map.md), schema and affected workflow/release notes. Explain reserved emails, permanent request closure, unchanged reporting denominators, concealed output and token renewal. Do not claim that historical deleted accounts or assignments have been recovered.

### Required regression coverage

| Scenario | Required result |
| --- | --- |
| Pending account exists before campaign issuance | Rejection succeeds; same account/assignment IDs and recipient counts survive; no access remains. |
| Email-only campaign request precedes registration | Rejection closes the retained request too; it cannot remain claimable by email. |
| Registration/admin provisioning repeats a rejected email with case/padding changes | Duplicate identity rejected; no replacement account or inherited permissions. |
| General delete or email edit targets the rejected account | Cannot bypass identity/email retention. |
| Different account ID has the same email and credential version | Original account's access token is rejected; original ID and current-version controls still pass. |
| Legacy access token lacks an account ID | No email-only fallback; session renewal uses the existing persisted refresh identity or requires sign-in. |
| Rejected account uses an old access/refresh token, password reset or old invitation URL | No authentication/data access or request revival. |
| Direct acceptance/opening, copy/reissue or deadline extension targets a rejected request | No new assessment, identity rebinding or actionable invitation. |
| Rejection races with invitation issuance/approval | Serializable permitted outcome; complete rollback on failure; stable history and no deadlock. |
| Personal collaboration/membership request predates rejection | Cannot be used to regain access or transfer the request to another account. |
| Organization request has multiple eligible administrators | Rejecting one person preserves the organization request and other administrators' authority. |
| Campaign detail, results, dashboard and JSON/XLSX output | Rejected recipient identity concealed; stable IDs/counts; closed reason visible; no recipient-email leak. |

Use [token security tests](../../backend/src/test/java/com/master_thesis/maturity_assessment/config/PasswordTokenSecurityTest.java), [organization integration](../../backend/src/test/java/com/master_thesis/maturity_assessment/organizations/OrganizationIntegrationTest.java), [password/account persistence](../../backend/src/test/java/com/master_thesis/maturity_assessment/auth/services/PasswordPersistenceIntegrationTest.java), [shared/campaign integration](../../backend/src/test/java/com/master_thesis/maturity_assessment/assessments/services/SharedAssessmentIntegrationTest.java), [campaign migration fixtures](../../backend/src/test/java/com/master_thesis/maturity_assessment/campaigns/CampaignAssignmentsMigrationTest.java) and relevant frontend workflow/export tests. Add permanent tests of the desired behavior; the temporary diagnostic tests of the current defect are not those regressions.

## Finding 2 Profile documentation contradicts the latest rules

### Context and conflicting statements

The confirmed follow-up allows a campaign creator to select an existing model profile or define a campaign-specific profile. Every campaign assessment inherits it. All assessment types can submit without a profile after explicit confirmation; normal maturity scoring proceeds without profile evaluation.

The [assessment API reference](../../backend/docs/api/reference/assessments.md#assessment-profiling-and-target-comparison), around lines 577–584, still states that incomplete profiling returns `PROFILING_INCOMPLETE` and that campaigns do not assign profiles. Its result-description section also describes a no-profile comparison result, whereas the current response omits profile evaluation when no actual profile applies. The later [optional-profile section](../../backend/docs/api/reference/assessments.md#optional-target-profiles-and-submission-confirmation) describes the current contract correctly.

The [schema document's older profiling section](../../DATABASE_SCHEMA.md), around line 747, still describes individual campaigns as unprofiled and shared campaigns as using shared assessment profiling. Its V65 section correctly describes campaign-owned snapshots.

### Impact

A client implementer can follow the older section and unnecessarily block submissions, omit the required acknowledgement, or build respondent-controlled campaign profiling. The document gives conflicting instructions depending on which section is read.

### Proposed action plan

1. Rewrite the existing assessment profiling section around the current contract instead of relying on an appended correction.
2. Describe `acknowledgeMissingProfile` for individual multipart submission and shared submission, including cancellation and resubmission.
3. Distinguish standalone profiling answers from inherited campaign profile definitions and the respective editing authorities.
4. State precisely that `targetProfileComparison` is `null` when no profile applies; do not promise that the JSON property is absent. Screens and exports omit the comparison section. Preserve the valid-profile rules for unavailable scores and unmet targets, including `NOT_EVALUATED` when an actual profile has unavailable required scores.
5. Reconcile the schema narrative with V65. Historical descriptions may remain only when explicitly identified as historical behavior.
6. Cross-check shared-submit and campaign-response examples for the acknowledgement field or a clear link to its contract.

### Acceptance checks

- No current-facing section says missing profiling unconditionally blocks submission or campaigns cannot assign profiles.
- Examples distinguish acknowledgement from bypassing required answers, evidence, deadlines or correction restrictions.
- Valid-profile comparisons, no-profile output and campaign profile locking are described consistently across assessment, campaign, shared and schema documentation.
- JSON examples parse and local links resolve. No runtime changes are needed for this finding.

## Finding 3 Onboarding documentation retains obsolete account rules

### Context and observed discrepancy

The [authentication and user API reference](../../backend/docs/api/reference/authentication-and-users.md#put-apiv1usermeprofile), around lines 173–175, presents `organizationName` as required profile input and describes campaign-created accounts receiving credentials on approval.

The implementation now differs:

- [CompleteProfileRequest](../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/dto/CompleteProfileRequest.java) requires `name`; `organizationName` is optional compatibility input.
- [AccountProvisioningService.completeProfile](../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/services/AccountProvisioningService.java) rejects a supplied nonblank organization name that differs from the account's derived organization name. Profile completion cannot reassign affiliation.
- Campaign invitations match existing accounts or remain email-only requests. Unknown recipients register with an organization before the independent platform and organization access gates apply.

At the review baseline, the reference correctly described destructive rejection. That paragraph now describes the retained-rejection implementation instead.

### Proposed action plan

1. Use a current profile-completion example such as `{"name":"Your name"}` and explain the optional compatibility field and affiliation-mismatch rejection.
2. Replace campaign-created-account wording with the current invitation and registration sequence. Keep admin-created account and password-reset credential behavior separate.
3. Explain that a campaign request is neither an organization membership invitation nor a platform approval.
4. Align the rejection/deletion paragraph with the final outcome of finding 1; describe current behavior accurately until then.
5. Cross-check the organization reference, authentication overview and campaign identity map for the same terminology.

### Acceptance checks

- A reader cannot mistake profile completion for organization reassignment or a campaign invitation for account provisioning/approval.
- Required/optional request fields and the mismatch response agree with the DTO and service.
- Credential delivery remains attributed to the account lifecycle that actually produces it.
- Rejection documentation matches implemented behavior, rather than an unresolved proposal. No onboarding behavior changes are needed solely to repair this documentation.

## Finding 4 Cross plan status summaries are stale

### Context and conflicting statements

The [combined planning overview](campaigns-shared-assessments.md), around lines 3–7, still calls campaign capabilities a specification draft. The [shared-assessment plan introduction](shared-assessments.md) still says new campaign capabilities are deferred. The [organization plan's temporary-UI section](organizations-and-membership.md#temporary-assessment-access-ui-and-required-replacement) describes the temporary assessment list/viewer as current and Dashboard integration as future work.

The later execution records describe delivery. The old [organization assessment route](../../frontend/src/app/organization/assessments/[id]/page.tsx) redirects an exact ID into the standard assessment flow; it is not the separate viewer described by the older summary.

Some deferred-scope wording in execution records is deliberately historical: it explains which plan originally owned a feature. That history should remain distinguishable from current project status.

### Proposed action plan

1. Update the combined overview to summarize delivery across all three plans and link their execution records.
2. Update the organization and shared plan introductions to state that their campaign dependencies were subsequently delivered by the campaign plan.
3. Describe Dashboard/standard-flow integration as current, with the old route retained only as an exact-ID redirect.
4. Preserve dated scope decisions and verification evidence in execution records. Add short completion cross-references where needed instead of rewriting the historical decisions as if they never occurred.
5. Keep implementation completion separate from application-database migration, production deployment, browser smoke testing and the recorded verification limits.

### Acceptance checks

- The three plan introductions and combined overview agree on what has shipped in source.
- No current-status section presents the retired viewer as the intended current experience.
- Historical deferrals point to the plan that subsequently delivered the work.
- Implementation status does not imply that live migrations, deployment or remaining release checks have occurred.

## Execution and handover boundaries

The rejection/identity policy is settled for planning. Implement token identity first; deliver retained rejection, invitation closure, concurrency safeguards and campaign presentation together. Correct documentation findings 2 and 4 and finding 3's current onboarding errors in independent documentation changes. Publish finding 3's new rejection wording with the behavioral release. Preserve historical execution records and label new implementation defaults separately from the user's accepted product rules.

Use focused regressions first, then the affected account, authentication, organization, shared/campaign and migration suites because this policy changes lifecycle and transaction contracts. Run relevant frontend handler/export tests and type checking; lint changed source and build when production UI/types change. Documentation-only corrections need source comparison, JSON parsing and local link/anchor checks. Follow the [API maintenance guide](../../backend/docs/api/maintaining.md). Keep implementation, application-database migration, deployment and multi-session browser smoke checks as distinct deliverables.

## Initial investigation verification on 28 November

| Check | Result and scope |
| --- | --- |
| Temporary authenticated account diagnostics | 3 passed: bound-request rejection/count loss versus normal-deletion refusal; invitation-before-registration retention; name-only profile completion, mismatch rollback and null comparison serialization. Diagnostic source removed after the run. |
| Existing assessment lifecycle/profile unit tests | 5 passed: missing-profile confirmation, incomplete-profile confirmed scoring, valid comparison, correction locking and unavailable-score comparison. |
| Existing target-profile engine tests | 16 passed. |
| Existing shared/campaign integration profile tests | 3 passed: inherited/custom profiles, creator management/locks, and confirmed missing-profile submission. |
| Actual V64/V65 migration fixtures | 4 passed in rolled-back isolated schemas, covering retained identity/content and configuration/composite constraints. |
| Frontend focused verification | 4 test files passed: campaign workflow/confirmation/exports, shared workflow/retired-viewer redirect, exact assessment routes and target profiles. |
| Token identity diagnostic | Reproduced method-level acceptance across different account IDs sharing email/password version; different-version control rejected. No HTTP recreation exploit attempted. |
| Documentation source comparison | Confirmed findings 2–4 against DTOs/services, the V65 profile snapshot rules, Dashboard integration and exact-ID redirect. |

The Maven checks ran offline against current source. The 31 backend tests comprise 27 focused account/profile checks plus 4 migration checks; none were conditionally skipped in these selections. Database tests used only newly initialized disposable databases on loopback port 55439, with schema create/drop or rolled-back fixture schemas. The temporary cluster was stopped. No application database, deployed service or real invitation delivery was used. These checks establish current behavior; they do not validate the proposed fix, future concurrency protocol or a full production migration.

The preceding checks record the investigation before implementation. The following section records delivery and its independent verification; existing release records retain their historical limits.


## Delivered implementation on 28 November

- Access tokens require the immutable user ID and credential version. Tokens lacking
  an account ID cannot authenticate; valid persisted refresh tokens renew sessions
  only for their original enabled account.
- V66 and `AccountRejectionService` retain rejected accounts, reserved emails, audit
  attribution and campaign history. Pending registration removal follows rejection;
  general deletion/email editing cannot purge or replace a rejected identity.
- Personal campaign requests retain their IDs/counts, close permanently, and conceal
  recipient identity in server DTOs, screens and a requested-assignments XLSX sheet.
  New targets for an already rejected account are immediately closed and generate
  no actionable invitation. Organization targets remain independently actionable.
- Personal collaboration/membership invitations retain a recipient account ID once
  known, separately from acceptance attribution. Registration binds outstanding
  email-only requests under the exclusive identity barrier. Email changes/removal
  close legacy unbound invitations instead of redirecting them to a replacement
  account. Database triggers forbid clearing/replacing established recipient IDs.
- Invitation writers/delivery use a shared transaction barrier. Registration,
  rejection and account removal take the exclusive barrier before row locks.
  Delayed email delivery checks current rejection in a new transaction.
- Administration includes a rejected-account listing and explains retained identity;
  login no longer describes every disabled account as awaiting approval. No automatic
  account reconsideration or request reopening was added.
- Profile, onboarding, schema, workflow and cross-plan summaries now describe the
  delivered contracts. Historical execution evidence remains explicitly historical.

### Implementation verification

| Check | Result |
| --- | --- |
| Clean broader backend regression | 579 passed, zero failures/errors, 24 conditional skips (603 total, 51 suites). |
| Account/organization integration within that run | 25 passed, including retained rejection, email reservation, both onboarding orders, organization-target independence, target/grant/membership issuance races, approval races and account-ID isolation after email reuse. |
| Shared/campaign integration within that run | 45 passed. |
| Password/account persistence within that run | 12 passed. |
| Token security within that run | 8 passed, including different-ID/same-email/version rejection and legacy-token renewal. |
| Actual V64–V66 migration fixtures within that run | 5 passed, including identity/history retention, enum upgrades, reserved-email/deletion safeguards and immutable personal recipients. |
| Frontend | All 54 test files, TypeScript, changed-source lint and production build passed. Build used `--no-lint`; changed source was linted separately because existing full-repository lint limitations are recorded in prior execution notes. |
| Documentation | Local links/heading anchors, JSON examples and whitespace checked. |

The backend run used only newly created disposable PostgreSQL databases on local
port 55439; migrations used isolated rolled-back schemas. The clean main command
excluded application startup and the two historical migrated-baseline suites
`CampaignPersistenceIntegrationTest` and `MaturityModelActivationPersistenceIntegrationTest`.
Conditional skips are not passing tests. New application contexts, actual V66 SQL
fixtures and affected API/concurrency paths were exercised independently of those
historical baseline limitations. Initial failed attempts involving missing MVC
mocks, an outdated locked-user fixture and an invitee-refresh transaction were
corrected; they are not included as passing verification.

No production migration, deployment, real invitation delivery or multi-session
browser smoke test was performed. The [V66 release procedure](../../backend/docs/operations/campaign-assignments-release.md#retained-rejection-and-token-identity-v66)
records the coordinated deployment, token renewal and remaining smoke/rehearsal
checks. Previously deleted identities/requests cannot be reconstructed by this
migration. Reconsideration remains a separate future workflow requiring explicit
administrator verification of the original person.
