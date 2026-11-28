# Campaign workflow

[API documentation](../README.md) · [Management and assignments](../reference/campaigns.md) · [Individual responses](../reference/campaign-responses.md) · [Shared assessments](../reference/shared-assessments.md)

1. An approved account with active organization access selects the exact active model version, deadline and campaign mode. Individual targets are email invitees; shared targets are organizations. Preview the targets before sending invitations. Only the creator manages the campaign.
2. Existing account emails retain credentials, approval and fixed affiliation. Unknown emails remain invitations until registration binds them to the new account with a fixed organization; a campaign invitation never supplies organization membership or platform approval. Exact assignment/campaign destinations survive login and required setup.
3. Organization request emails go to receiving administrators and open the usual Dashboard. One of those administrators accepts before the organization's fresh shared assessment starts. Concurrent acceptance returns one assessment. Pending/declined requests grant no content access.
4. Individual recipients accept from Dashboard or open their invitation through standard `/assessment?campaignId=...&assignmentId=...`. Legacy campaign-only links remain compatible. Every assignment starts fresh; existing drafts/completed assessments cannot attach or move between campaigns.
5. Dashboard discovers each exact readable assessment once. Shared organization work uses the same host-administrator staffing and context, module assignments, exclusive practice sessions and scoped saves as standalone shared work. Administrators must assign themselves before editing. Explicit external collaborations do not change affiliation or campaign target identity.
6. Organization administrators submit/resubmit saved shared content using existing completeness/evidence checks and active-editor acknowledgement. Individual respondents use the existing multipart workflow. The creator owns campaign profile selection; missing profiles require explicit `acknowledgeMissingProfile` confirmation for both submission modes, including resubmission. Submission closes editing sessions and rejects delayed saves. Evaluators retain their independent platform workflow; campaign/organization management supplies no reviewer authority.
7. Expiry freezes unsubmitted drafts and blocks first submission and new assignment starts. Reading, logs, evidence downloads and review continue. Returned work may be corrected and resubmitted after expiry, including returns after expiry. Existing accepted-answer and profiling locks remain in force.
8. The creator may extend the deadline. The same drafts and pending requests reopen. Expired practice tokens never revive; contributors acquire new sessions. New target requests require an active deadline. Mode/model changes, deadline shortening and post-start withdrawal/reassignment are excluded.
9. Creator progress/final-result summaries and XLSX exports count requested assignments separately from unique people. One shared assessment contributes one result, without employee weighting. Completion uses completed/requested and shows its denominator. Usable, withheld and unavailable final results retain their separate counts.

Campaign ownership gives no access to another organization's answers, evidence, profiling, response history or staffing. Full content requires a separate organization, accepted collaboration or platform-review grant. Revoking a person's own organization access blocks campaign and external assessment data through retained bearer tokens as well.

Invitation email is asynchronous after commit. Copy-link recovery preserves resource identity and requires the addressed account; it neither changes credentials nor revives declined/revoked requests. Deleting a campaign with any assessment remains prohibited. The temporary organization assessment viewer is not used or recreated.

See the [V64 release procedure](../../operations/campaign-assignments-release.md) for migration compatibility and smoke checks.


Rejected registrations retain their identity and reserved email. Their individual
requests remain as unidentified, closed historical targets and still count toward
requested/invited totals. Old links cannot accept or reopen them; organization
requests remain available to other administrators. See [rejected recipients](../reference/campaigns.md#rejected-recipients).
