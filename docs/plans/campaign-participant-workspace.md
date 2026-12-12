# Campaign participation within Organization

Implemented 12 December 2026. Source implementation and local verification; no deployment or application database migration performed.

## Product changes

- Organization has a member-visible Campaigns tab with ongoing/completed/all filters, search, invitation decisions for administrators, campaign detail, exact assessment links and published reports.
- Participant details retain the Organization shell and selected Campaigns tab. Campaign, assessment, participation and publication status remain distinct. Deadline expiry does not finalize a campaign.
- Home, My assessments, Organization overview/history and the assessment workspace show campaign context linked to its exact assignment. Full listings support campaign search and filtering.
- Curator Studio owns campaign management. Server role checks and existing resource ownership apply; organization administrator status alone supplies no management authority. Old campaign bookmarks redirect by role.
- Finalized/archived reports require explicit preview and publication. A separate allowlist snapshot contains public aggregate results only. Public pages require no account and remain accessible when saved credentials have expired or account setup is incomplete.
- English and Portuguese cover the new views. Mobile organization tabs bring the selected tab into view.

## API and storage

See [campaign API](../../backend/docs/api/reference/campaigns.md#organization-participation-and-public-reports-v74). V74 adds optional campaign purpose/description and `campaign_publications`; immutable finalized/archive snapshots are preserved. No existing campaign is automatically published.

Participation queries include historical organization attribution without merging legacy assignments. Assessment links and progress are returned only through existing content authority. Removal/reacceptance restrictions and module editing permissions remain enforced by the canonical assessment services.

## Rollout

Apply V74 through the normal application migration process. Before enabling curator-only management, review current campaign managers whose platform role is `USER`; an administrator must deliberately assign the appropriate curator role or arrange a supported manager transfer. This change never promotes accounts automatically. Reviewed deletion replacement searches and validation now require a current eligible curator/admin so a successor can manage the retained campaign.

Read-only preflight:

```sql
SELECT c.id AS campaign_id, c.name, u.id AS manager_user_id, u.role
FROM campaigns c JOIN users u ON u.id = c.created_by_user_id
WHERE u.role NOT IN ('CURATOR', 'ADMIN')
ORDER BY c.id;
```

## Verification

Frontend typecheck, complete frontend unit suite and translation validation. Browser checks cover desktop/mobile and English/Portuguese participation, exact assessment context/filtering, curator-only navigation, explicit publication and anonymous report access. Backend service and bearer HTTP tests cover role and organization isolation, several campaigns per organization, finalization/publication separation, public projection privacy and stable publication. Disposable PostgreSQL tests rehearse V74 over frozen archives with rollback/retry and exercise the real participation/publication repositories and lifecycle locks.


Final local results: production frontend build, lint (no warnings), typecheck and catalog validation passed; all **89 frontend test files**, **80 selected backend tests** (including real database and migration cases), and **17 browser checks** passed. Browser checks used the installed Chromium executable through `PLAYWRIGHT_CHROMIUM_EXECUTABLE`. The disposable database used loopback port 55478 and was stopped after verification.
