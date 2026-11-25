# Campaign workflow

[API documentation](../README.md) · [Management](../reference/campaigns.md) · [Responses](../reference/campaign-responses.md)

1. An approved user creates a campaign using an active model, deadline, and unique email addresses. Management remains restricted to its creator.
2. Existing accounts are matched by trimmed, case-insensitive email without changing credentials, approval or organization. Missing accounts remain email invitations; no organization-free account is created.
3. Invitation notices are sent after commit. New recipients are told to register and choose an organization; existing pending users are told platform approval is required. SMTP invitation failures are logged; the creator can copy the campaign link again.
4. A new recipient registers with the invited email using create/join/membership-invitation registration. Platform approval and organization access are independent. Founder approval activates founder privileges; an existing-organization join needs an organization administrator grant.
5. The invitee opens `/assessment?campaignId=...` under the configured frontend base URL and signs in. The campaign destination survives login, registration and required account setup. Opening the campaign attaches an unclaimed invitation to the authenticated invited account, retaining its organization and credentials.
6. The frontend opens `GET /api/v1/campaign-response/{campaignId}`, creating one draft per membership if necessary. Save with `PUT` at the same path and submit with `POST .../submit`, using bearer authentication and the existing assessment/evidence multipart format.
7. Download files through `GET /api/v1/campaign-response/{campaignId}/evidence/{evidenceId}/download`.

Campaign discovery remains email-based. No invited-campaign list is added. The creator's copy-link action returns a stable campaign link, which still requires the invited account. Old anonymous links no longer work.

Wrong-account access returns `403`; revoked memberships and expired campaigns return `410` for reads, writes, and downloads. Submitted assessments reject edits with `409`. Returned assessments can be corrected before the deadline. Standalone writes do not grant campaign respondent authority. Active members can
read their own organization’s assessment instances through organization discovery
and normal assessment/evidence read routes, without receiving another account’s
write authority. Organization access revocation blocks both paths.

Creators monitor participant progress and campaign results as before. Curators/admins retain review access to submitted assessments. Campaign deletion remains restricted to campaigns without assessments; user deletion is blocked when campaign memberships exist.
