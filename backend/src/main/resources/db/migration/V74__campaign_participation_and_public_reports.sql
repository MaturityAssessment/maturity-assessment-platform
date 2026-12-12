ALTER TABLE campaigns ADD COLUMN description varchar(4000);

CREATE INDEX campaign_participation_by_organization
    ON campaign_participants(organization_id, created_at DESC, id DESC) WHERE organization_id IS NOT NULL;
CREATE INDEX campaign_participation_by_historical_organization
    ON campaign_participants(historical_organization_id, created_at DESC, id DESC) WHERE historical_organization_id IS NOT NULL;

-- Publication is independent of the immutable finalized campaign summary.
-- This table stores only the explicit public projection, never a management DTO.
CREATE TABLE campaign_publications (
    campaign_id bigint PRIMARY KEY REFERENCES campaigns(id) ON DELETE CASCADE,
    published_at timestamptz NOT NULL,
    report jsonb NOT NULL,
    CONSTRAINT campaign_public_report_version CHECK (report->>'schemaVersion' = '1')
);

-- Descriptions are frozen with the rest of the campaign configuration by V72.
