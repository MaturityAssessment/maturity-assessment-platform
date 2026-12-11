# Campaign workflow

[API documentation](../README.md) · [Management and assignments](../reference/campaigns.md) · [Individual responses](../reference/campaign-responses.md) · [Shared assessments](../reference/shared-assessments.md)

1. For live organization work, select organization campaign targets and an exact model/version. Campaign management remains creator-scoped under the current API; plan 05 supplies the remaining organization-only roster/finalization flow.
2. A receiving organization administrator explicitly accepts participation. Concurrent acceptance creates one assessment; pending/declined invitations grant no content access. Campaign acceptance pins the campaign's version rather than choosing an unrelated direct draft.
3. Open that exact assessment in the standard organization flow. New assessments start with open module editing; existing strict assessments require assignment. All contributors need current account/grant access and a practice lease.
4. Host administrators submit saved practice content using canonical JSON acknowledgements. Existing required-answer/evidence/prerequisite/correction checks remain. The campaign manager controls live campaign profiling and gains no respondent or evaluator authority from managing the campaign.
5. The deadline freezes live draft work; returned live organization corrections retain established behavior. Extension never revives expired tokens. Legacy individual campaign assessments are read-only regardless of lifecycle/deadline. Historical GET links read existing work only and never bind recipients or create drafts.
6. Authorized campaign summaries retain existing reporting boundaries. Plan 05 owns the archive/report snapshots, removed/reinvitation/finalization states, roster restoration and final organization-only controls.

Legacy management/UI code still exposes individual targets until 05 is integrated. Its respondent save/submit routes now return `410 INDIVIDUAL_ASSESSMENTS_REMOVED`; do not build a new individual execution flow against them. Feature source readiness does not authorize an independent application rollout.

Campaign ownership gives no access to another organization's answers, evidence, profiling, response history or staffing. Full content requires a separate organization, accepted collaboration or platform-review grant. Revoking a person's own organization access blocks campaign and external assessment data through retained bearer tokens as well.

Invitation email is asynchronous after commit. Copy-link recovery preserves resource identity and requires the addressed account; it neither changes credentials nor revives declined/revoked requests. Deleting a campaign with any assessment remains prohibited. The temporary organization assessment viewer is not used or recreated.

See the [V64 release procedure](../../operations/campaign-assignments-release.md) for migration compatibility and smoke checks.


Rejected registrations retain their identity and reserved email. Their individual
requests remain as unidentified, closed historical targets and still count toward
requested/invited totals. Old links cannot accept or reopen them; organization
requests remain available to other administrators. See [rejected recipients](../reference/campaigns.md#rejected-recipients).
