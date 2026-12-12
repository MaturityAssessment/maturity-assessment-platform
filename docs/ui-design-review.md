# Platform UI design review

Reviewed: 28 November 2026.

This review maps the three foundational feature plans to the current UI and lists design decisions requiring attention. It is based on the plans and frontend source. Visual appearance, responsive behavior, and interaction quality still require browser validation. No UI implementation changes are included.

## Quick-access checklist

Check an item when its design review and improvement decisions are complete. Implementation and browser validation can be tracked separately. Priorities reflect likely user confusion and task importance.

### High priority

- [ ] [01 — Dashboard hierarchy](#01-dashboard-hierarchy)
- [ ] [02 — Assessment identity and permissions](#02-assessment-identity-and-permissions)
- [ ] [03 — Starting an assessment](#03-starting-an-assessment)
- [ ] [04 — Collaboration management](#04-collaboration-management)
- [ ] [05 — Module assignments](#05-module-assignments)
- [ ] [06 — Practice editing and recovery](#06-practice-editing-and-recovery)
- [ ] [07 — Submission and resubmission](#07-submission-and-resubmission)
- [ ] [08 — Organization member administration](#08-organization-member-administration)
- [ ] [09 — Registration and access gating](#09-registration-and-access-gating)
- [ ] [10 — Campaign creation](#10-campaign-creation)
- [ ] [11 — Target profiles](#11-target-profiles)
- [ ] [12 — Assignment inbox](#12-assignment-inbox)
- [ ] [15 — Deadline states](#15-deadline-states)
- [ ] [18 — Shared visual language](#18-shared-visual-language)
- [ ] [19 — Responsive navigation and layouts](#19-responsive-navigation-and-layouts)
- [ ] [20 — Status vocabulary](#20-status-vocabulary)

### Medium priority

- [ ] [13 — Campaign management](#13-campaign-management)
- [ ] [14 — Participant tracking](#14-participant-tracking)
- [ ] [16 — Reporting and exports](#16-reporting-and-exports)
- [ ] [17 — Rejected recipients](#17-rejected-recipients)
- [ ] [21 — Loading, empty, error, and success states](#21-loading-empty-error-and-success-states)
- [ ] [22 — Help and onboarding](#22-help-and-onboarding)
- [ ] [23 — Accessibility](#23-accessibility)

### Remaining platform coverage

These areas need a detailed review to complete platform-wide coverage; they were not inspected to the same depth in this pass.

- [ ] Model repository and model editor
- [ ] Assessment questions and evidence interface
- [ ] Evaluator workspace
- [ ] Assessment results
- [ ] Domains
- [ ] Remaining Admin screens

## The three plans and their UI footprint

The [planning overview](plans/campaigns-shared-assessments.md) explicitly groups these plans together.

| Plan | What it introduced | UI affected |
| --- | --- | --- |
| [Organizations and membership](plans/organizations-and-membership.md) | Fixed organization affiliation, separate platform approval and organization access, organization administrators, membership invitations | Registration, login/access messages, profile completion, Organization page, user administration, navigation |
| [Shared assessments](plans/shared-assessments.md) | Shared responses, collaborators, module assignments, exclusive practice editing, organization submission | Dashboard, assessment creation/conversion, editor header, collaboration management, module navigation, save/recovery states, submission |
| [Campaign assignments and reporting](plans/campaign-assignments-and-reporting.md) | Individual/organization campaigns, acceptance, deadlines, creator reporting, campaign target profiles | Campaign list, creation modal, management, assignment inbox, assessment deadline banners, participant tables, results and exports |

The [retained-account-rejection follow-up](plans/major-update-consistency-review-handover.md) also affects user administration and campaign recipient states. It belongs within this review, although it is not a fourth foundational plan.

The main design challenge is that users now work across personal, organization, collaborative, and campaign contexts. Much of that context is currently communicated through small text labels, banners, and expandable management panels.

## Dashboard, organization, and shared-work review

### 01 Dashboard hierarchy

**Priority:** High. **Plans:** All three.

Campaign requests, shared creation/invitations, recent drafts, and all assessments appear as successive sections. Establish the order of attention: requests needing a decision, work to continue, and browsing/history.

Source: [Dashboard](../frontend/src/app/dashboard/page.tsx).

### 02 Assessment identity and permissions

**Priority:** High. **Plans:** All three.

Organization, campaign, mode, and permission are packed into a small metadata line in assessment rows. Recent-draft cards expose less context. Define a consistent identity block showing whose assessment this is, its campaign, and what the current user can do.

Sources: [assessment rows](../frontend/src/app/dashboard/components/AllAssessmentsPanel.tsx), [recent drafts](../frontend/src/app/dashboard/components/ContinueDraftsPanel.tsx).

### 03 Starting an assessment

**Priority:** High. **Plans:** Shared assessments; campaigns.

Personal creation uses the standard setup flow; shared creation is tucked inside a Dashboard disclosure; campaign acceptance starts another path. Establish a coherent creation experience with clear explanations of personal versus organization work.

Sources: [assessment setup](../frontend/src/app/assessment/setup/page.tsx), [shared creation](../frontend/src/app/dashboard/components/SharedAssessmentActions.tsx), [campaign assignments](../frontend/src/app/dashboard/components/CampaignAssignments.tsx).

### 04 Collaboration management

**Priority:** High. **Plan:** Shared assessments.

Details, invitations, grants, and module assignments share one expandable panel with an internally scrolling area. Decide whether management needs its own tab, drawer, or dedicated workspace.

Source: [shared assessment panel](../frontend/src/app/assessment/SharedAssessmentPanel.tsx).

### 05 Module assignments

**Priority:** High. **Plan:** Shared assessments.

Every module repeats a checkbox list of eligible people; changes save immediately. Choose an assignment interface that scales across many modules and collaborators and makes unassigned work obvious.

Source: [shared assessment panel](../frontend/src/app/assessment/SharedAssessmentPanel.tsx).

### 06 Practice editing and recovery

**Priority:** High. **Plan:** Shared assessments.

Editing requires an explicit practice session. Occupancy, save/release, retained work, and recovery are communicated through buttons and messages. Define recognizable states for reading, editing, occupied, saving, session lost, and recovery needed.

Sources: [shared assessment panel](../frontend/src/app/assessment/SharedAssessmentPanel.tsx), [shared editing state](../frontend/src/app/assessment/useSharedAssessment.ts).

### 07 Submission and resubmission

**Priority:** High. **Plans:** Shared assessments; campaigns.

Shared submission and missing-profile acknowledgements use browser confirmation dialogs; active editors add another warning. Design an application review dialog showing readiness, saved-content scope, active editors, and submission consequences.

Source: [assessment flow](../frontend/src/app/assessment/AssessmentFlow.tsx).

### 08 Organization member administration

**Priority:** High. **Plan:** Organizations and membership.

Members appear as individual edit forms combining access status, administrator checkbox, and descriptive role. Separate access requests from existing members; distinguish permissions from job titles and make consequential changes clear.

Source: [Organization page](../frontend/src/app/organization/page.tsx).

### 09 Registration and access gating

**Priority:** High. **Plan:** Organizations and membership.

Create/join choices establish permanent affiliation. The blocked-access screen exposes raw access values and a membership invitation token field. Make affiliation and the two approval gates understandable, with a clear next step for each state.

Sources: [registration](../frontend/src/app/register/RegisterForm.tsx), [organization choice](../frontend/src/components/auth/OrganizationChoice.tsx), [access status](../frontend/src/components/auth/OrganizationAccessStatus.tsx).

## Campaign review

### 10 Campaign creation

**Priority:** High. **Plan:** Campaigns.

One modal contains model, deadline, mode, recipients, profile configuration, and assignment preview. Consider staged setup with a clear final review, especially for organization campaigns.

**Browser validation, 1 December 2026:** with a long recipient list the modal grows past the viewport and its submit button can no longer be reached. Replaced by a full-page form with a Summary card that follows the scroll and holds the submit action (below the form on phones).

Source: [campaign creation](../frontend/src/app/curator/campaigns/CreateCampaignModal.tsx).

### 11 Target profiles

**Priority:** High. **Plans:** Campaigns; shared assessment submission.

Existing/custom/no-profile choices can expand into many dimension and module thresholds. Make profile selection, configuration, inheritance, and locking easier to understand. Distinguish profiling questions from target profiles.

Sources: [campaign profile editor](../frontend/src/app/curator/campaigns/CampaignProfileEditor.tsx), [assessment profiling](../frontend/src/app/assessment/AssessmentProfilingDialog.tsx).

### 12 Assignment inbox

**Priority:** High. **Plans:** Campaigns; shared assessments.

Campaign assignments and collaboration invitations occupy separate Dashboard sections with different presentation. Establish a consistent invitation pattern while preserving the distinction between joining work and starting a fresh response.

Sources: [campaign assignments](../frontend/src/app/dashboard/components/CampaignAssignments.tsx), [collaboration invitations](../frontend/src/app/dashboard/components/SharedAssessmentActions.tsx).

### 13 Campaign management

**Priority:** Medium. **Plan:** Campaigns.

Deadline extension, new requests, and profile editing sit in one disclosure. Group these tasks by purpose and explain when an action is unavailable.

Source: [campaign management](../frontend/src/app/curator/campaigns/[id]/CampaignManagement.tsx).

### 14 Participant tracking

**Priority:** Medium. **Plan:** Campaigns.

Invitation and assessment states appear as raw text; there is no search/filter control in the participant component. Add a readable status system and decide how large recipient lists should be navigated.

Source: [campaign participants](../frontend/src/app/curator/campaigns/[id]/CampaignParticipantsTab.tsx).

### 15 Deadline states

**Priority:** High. **Plans:** Campaigns; shared editing.

Draft expiry blocks editing, while returned work remains correctable. Both are explained in text banners. Define distinct visual states for active, expired/read-only, and corrections allowed.

Sources: [assessment flow](../frontend/src/app/assessment/AssessmentFlow.tsx), [campaign management](../frontend/src/app/curator/campaigns/[id]/CampaignManagement.tsx).

### 16 Reporting and exports

**Priority:** Medium. **Plan:** Campaigns.

Reports expose several populations: requested, submitted, completed, included, withheld, and unavailable. Clarify metric definitions and denominators; make missing scores visually distinct from zero. Explain export scope.

Sources: [campaign overview](../frontend/src/app/curator/campaigns/[id]/CampaignOverviewTab.tsx), [campaign results](../frontend/src/app/curator/campaigns/[id]/CampaignResultsTab.tsx), [export client](../frontend/src/app/curator/campaigns/[id]/campaignResultsExportClient.ts).

### 17 Rejected recipients

**Priority:** Medium. **Plans:** Organizations; campaigns; consistency follow-up.

Rejected accounts remain in assignment history with concealed identity and disabled invitation actions. Provide a consistent unavailable-recipient treatment and explain why historical totals retain them.

Sources: [campaign participants](../frontend/src/app/curator/campaigns/[id]/CampaignParticipantsTab.tsx), [user administration](../frontend/src/app/admin/users/page.tsx).

## Platform-wide review

### 18 Shared visual language

**Priority:** High. **Scope:** All screens.

Standardize typography, spacing, buttons, inputs, cards, status badges, and feedback. Shared UI components exist, but newer organization/shared screens frequently define their own controls and styling.

Sources: [global styles](../frontend/src/app/globals.css), [UI components](../frontend/src/components/ui), [shared assessment panel](../frontend/src/app/assessment/SharedAssessmentPanel.tsx), [Organization page](../frontend/src/app/organization/page.tsx).

### 19 Responsive navigation and layouts

**Priority:** High. **Scope:** All screens.

The sidebar has a fixed width of 256px; assessment tables have minimum widths. Validate narrow-screen navigation, forms, tables, and the editor's available working space.

**Browser validation, 1 December 2026:** confirmed at 390px. The side menu does not collapse on phones: it stays expanded above or beside the page and leaves roughly 80px for content, so headings break word by word and pages scroll sideways (42px on the Campaigns pages). The Organization and Campaign pages are both affected. With the menu hidden, the redesigned Organization and Campaign content fits 390px without horizontal scrolling, so the fix belongs in the shared side menu: a compact top bar with a menu button below a breakpoint, instead of changes per page. Screenshots: `.playwright-mcp/campaigns/list-390.png`, `overview-390.png` and the `-nomenu` variants (local, Git-excluded).

Sources: [sidebar](../frontend/src/components/navigation/SideNavbar.tsx), [assessment table](../frontend/src/app/dashboard/components/AllAssessmentsPanel.tsx), [assessment flow](../frontend/src/app/assessment/AssessmentFlow.tsx).

### 20 Status vocabulary

**Priority:** High. **Plans:** All three.

Replace exposed values such as `REQUESTED` and `CHANGES_REQUESTED` with consistent user-facing labels. Keep account approval, organization access, invitations, and assessment lifecycle visually distinct.

Sources: [Organization page](../frontend/src/app/organization/page.tsx), [campaign participants](../frontend/src/app/curator/campaigns/[id]/CampaignParticipantsTab.tsx), [campaign assignments](../frontend/src/app/dashboard/components/CampaignAssignments.tsx).

### 21 Loading, empty, error, and success states

**Priority:** Medium. **Scope:** All screens, especially newly added panels.

Bring recently added panels up to the same standard as the existing Dashboard states, including clear action progress and recovery.

Sources: [Dashboard states](../frontend/src/components/dashboard/DashboardStates.tsx), [shared creation/invitations](../frontend/src/app/dashboard/components/SharedAssessmentActions.tsx), [Organization page](../frontend/src/app/organization/page.tsx).

### 22 Help and onboarding

**Priority:** Medium. **Scope:** Navigation and task guidance.

The Dashboard tour does not explain shared assignments or campaign requests. Sidebar Settings and Help buttons currently have no action handlers. Review guidance and navigation destinations alongside the redesigned flows.

Sources: [Dashboard tour](../frontend/src/app/dashboard/dashboardTour.ts), [sidebar](../frontend/src/components/navigation/SideNavbar.tsx).

### 23 Accessibility

**Priority:** Medium. **Scope:** All screens.

Validate keyboard navigation, focus visibility, dialog behavior, status announcements, touch targets, and contrast across the new flows. These are validation targets; this source review does not establish browser-level accessibility compliance.

## Recommended review order

1. Dashboard structure and assessment identity.
2. Shared-work management, assignments, and editing states.
3. Organization onboarding, access, and member administration.
4. Campaign setup, deadlines, and reporting.
5. Apply the resulting visual and interaction patterns to the remaining platform screens.

Shared visual language, responsive layouts, status vocabulary, and accessibility should inform each stage.
