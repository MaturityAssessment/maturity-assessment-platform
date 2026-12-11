# Organization campaign workflow

[Management API](../reference/campaigns.md) · [Assessment collaboration](../reference/shared-assessments.md) · [Operations and release](../../operations/organization-campaigns.md)

1. Create a campaign for an active exact model version and select organizations. Configure an optional copied target profile and deadline. Campaign managers receive summaries; management grants no access to assessment content.
2. A receiving organization administrator accepts the current invitation round from Home. Acceptance creates one organization-owned assessment; concurrent acceptance returns the same ID. People with current organization/grant access contribute through canonical leased practice saves. Host administrators submit; evaluators retain their separate authority.
3. Remove an organization to suspend all assessment access and exclude its results while preserving saved work. Reinvite the stable target; it remains pending and its old results stay excluded until a fresh decision restores the same assessment. Old decisions and old leases cannot regain access.
4. After the deadline, draft editing stops. Returned corrections remain possible before finalization. Managers can still change the roster. Reaccepting retained work permits reading its preserved state; starting new work or editing drafts needs an extension.
5. Review the included roster and unfinished work. Resolve it or explicitly classify each unfinished accepted assessment as incomplete/unavailable. Confirming finalization stores immutable results and permanently closes all writes/settings/roster changes. Closed organizations' included results remain retained.
6. Separately review excluded work for cleanup. Unresolved issues, retained references, included work and archives remain preserved. Confirmation records transactional content deletion and durable file cleanup work; file failures retry without changing final aggregates.

Legacy individual campaigns are read-only organization-attributed archives. Separate historical entries are never merged. Unknown historical recipients stay unresolved and cannot be claimed by later accounts. Respondent personal mutation aliases return `410 INDIVIDUAL_ASSESSMENTS_REMOVED`; historical reads never create work.

Use the latest management revision for mutations and the current invitation round for decisions. Refresh and review after a conflict. Permanent account deletion uses plan 04's reviewed manager replacement, including finalized/archive campaigns. Source readiness does not authorize applying migrations or deploying an application independently of the coordinated release.
