# Guided tours and contextual help

Decision recorded: 6 December 2026. Scope: the user-role Workspace menu, including
organization administrator views and the Model library tabs.

The platform uses a brief Home introduction followed by optional tours of individual
pages. Home adapts to the work actually displayed. This document explains the
research behind that decision, how it is implemented, and its limits.

## Research basis

Page Laubheimer's [Onboarding Tutorials vs. Contextual Help](https://www.nngroup.com/articles/onboarding-tutorials/)
(Nielsen Norman Group, 12 February 2023) explains why introductory walkthroughs
can interrupt work and be forgotten before their instructions become useful.
Its contextual-help guidelines emphasize dismissal and rediscovery, progressive
disclosure, guidance near the relevant task, avoiding obvious explanations, and
understanding the user's journey.

Kate Kaplan's [Designing Empty States in Complex Applications: 3 Guidelines](https://www.nngroup.com/articles/empty-state-interface-design/)
(Nielsen Norman Group, 19 September 2021) recommends communicating the actual
system state, explaining what belongs in an empty area, and providing a direct
way to get started.

## How the implementation applies the guidance

The principles below paraphrase Laubheimer's
[contextual-help guidelines](https://www.nngroup.com/articles/onboarding-tutorials/).
The implementation choices are specific to this platform.

| Principle | Application in the platform |
| --- | --- |
| Make help easy to dismiss and find again. | Invitations can be declined. Open tours have Skip, Close, and Escape controls. Completion and dismissal are stored separately per user, tour, and version. Guided tour remains available in the Workspace menu for explicit replay, including when help invitations are disabled. |
| Reveal detail when requested. | Eligible users receive a nonmodal recommendation card at the bottom of the screen; it does not move page content or take keyboard focus. Opening a page alone does not start the overlay. Accepting the recommendation or choosing Guided tour reveals the instructions one step at a time. |
| Keep guidance close to the relevant work. | On supported menu pages, replay stays on the current page and highlights its visible controls. Steps with missing or hidden targets are excluded at launch. Tours wait for page readiness and declared dialog blockers. |
| Concentrate on decisions that need explanation. | Copy addresses assessment stages and available actions, membership access versus administrator permissions and job titles, campaign prerequisites, and starting from an active model version. General menu orientation belongs to the Home introduction. |
| Account for the user's journey. | Page, organization permissions, available models, and empty or populated data determine the guidance. For example, members receive team-participation instructions while organization administrators also receive people-management guidance. These signals approximate relevance; they do not establish the user's actual goal. |

Page boundaries are our way of limiting the scope of each visit. A user opening
Campaigns can learn to coordinate requests without first visiting every other menu
page. The section tour is also available from detail views, but launching it there
returns to the section's menu page; this is an exception to staying on the current
screen.

Home finishes by highlighting Guided tour itself and explaining how to launch the
tour for another page. On mobile, a compass button in the top bar provides the
same action without opening the drawer. This makes rediscovery a demonstrated
action instead of relying solely on a note in the invitation.

Settings includes a **Recommend guided tours** switch. Its value is saved to the
account using the existing `helpBalloonsEnabled` field and applies to Workspace
and assessment recommendations, including signed-in campaign respondents.
Turning it off removes an already displayed recommendation and suppresses future
recommendations while preserving manual replay and tour history. Failed saves
restore the previous switch value and show an error. The bottom card provides a
start action, Not now, and a close control; it remains until acted on and yields
to modal dialogs. On mobile it sits above the assistant launcher.

The initial Home recommendation also offers **Turn off tour recommendations**.
It saves the same account preference as Settings and closes the recommendation
after a successful save, without changing completion or dismissal history. A
failed save leaves the card open with an error and allows retry. Its note explains
that manual tours remain available and recommendations can be re-enabled in Settings.

Campaign creation and settings forms ask before discarding unsaved changes for a
section tour, and defer that navigation while a save is in progress. Declining
keeps the form open with its current values. On Campaigns, Models, and Domains,
the tour controller remains mounted during loading so a replay click waits for
the page to become ready.

## Home and empty states

The following choices apply Kaplan's
[empty-state guidance](https://www.nngroup.com/articles/empty-state-interface-design/)
to the existing Home interface:

| Displayed state | Tour behavior |
| --- | --- |
| No work to show | Explain the existing New assessment action and available help. Do not describe imaginary assessment cards or activity. |
| One assessment card | Explain the card's next action and its relationship to the assessment stage and the user's access. |
| Multiple assessment cards | Explain the work cards and how to continue or review an assessment. |
| Latest-results shortcut visible | Explain the shortcut to the actual completed assessment. |
| Invitations or team activity visible | Include those sections after their data loads. Omit their steps when the sections are absent. |

Other empty lists likewise focus on getting started or obtaining access. Their
tours omit nonexistent row actions and filters. When filters hide all records,
the tour retains the filter explanation and skips unavailable row targets.

Home stores its introduction and activity guidance separately (`dashboard` and
`dashboard-activity`). The first populated view can therefore offer relevant help
after an empty-state introduction. Its navigation step is omitted when the
introduction was previously completed or dismissed. If the first activity tour
also teaches the introduction, its outcome is remembered for both. Explicitly
replaying the empty Home tour can show the introduction again.

Using real content is our implementation choice. NN/g's empty-state article also
describes demo-data exploration; it does not prohibit populated previews.

## Limits and validation

This is a contextual walkthrough, with some remaining tutorial tradeoffs:

- The invitation is offered automatically. Visiting a page is weaker evidence of
  needing help than interacting with a particular feature. Remembered dismissal
  limits repetition but does not prove that the timing is useful.
- After acceptance, the overlay is modal and blocks editing. Highlighting a
  control reduces the distance between explanation and interface, but users must
  still leave the tour before acting. Inline help during a task would address
  that gap more directly.
- Search and sorting instructions may be obvious to some users. Future copy
  reviews should keep these brief and prioritize the platform's harder decisions.

NN/g's [journey guideline](https://www.nngroup.com/articles/onboarding-tutorials/)
calls for user research and task analysis. The current implementation is a design
interpretation, not an NN/g assessment or evidence of improved task performance.
Automated and browser checks establish behavior, not usability outcomes. User
sessions should examine first-assessment setup, finding returned work,
understanding team access, and recalling help after declining it; observe task
success, errors, time, and whether the guidance helps at the moment it appears.

## Implementation and regression references

- [PageTour](../frontend/src/components/guided-tour/PageTour.tsx): invitation,
  readiness, visible-target selection, replay, and saved outcomes.
- [GuidedTour](../frontend/src/components/guided-tour/GuidedTour.tsx): spotlight,
  step controls, keyboard dismissal, and focus handling.
- [Workspace tour definitions](../frontend/src/components/guided-tour/workspaceTours.ts)
  and [Home tour definitions](../frontend/src/app/dashboard/dashboardTour.ts):
  task and state selection. Copy lives in the English and Portuguese message catalogs.
- [Tour routing](../frontend/src/components/guided-tour/platformTour.ts): supported
  pages and section destinations.
- [Controller tests](../frontend/tests/unit/components/guided-tour/PageTour.test.mts),
  [Workspace tests](../frontend/tests/unit/components/guided-tour/workspaceTours.test.mts),
  and [Home tests](../frontend/tests/unit/app/dashboard/dashboardTour.test.mts):
  replay, dismissal, readiness, identity, roles, translations, and data-state variants.

When extending a tour, describe the decision a step helps the user make, anchor it
to a rendered control, and review its relevance for empty states and permissions.
Keep this rationale and both language catalogs aligned with the resulting behavior.
