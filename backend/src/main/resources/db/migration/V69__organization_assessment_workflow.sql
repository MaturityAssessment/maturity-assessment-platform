-- Plan 02's direct-assessment C1 portion. Coordinated deployment only (07).
-- Campaign engine/archive conversion belongs to 05; no campaign row is changed here.
CREATE TABLE assessment_name_migration_map (
    assessment_id_snapshot bigint PRIMARY KEY,
    organization_id_snapshot bigint NOT NULL,
    previous_name varchar(255),
    assigned_name varchar(255) NOT NULL,
    migrated_at timestamptz NOT NULL DEFAULT now()
);
-- Reserve valid existing names before generating names, including later IDs.
CREATE TEMP TABLE assessment_reserved_names (organization_id bigint, normalized_name text,
    PRIMARY KEY (organization_id, normalized_name)) ON COMMIT DROP;
INSERT INTO assessment_reserved_names
SELECT DISTINCT assessed_organization_id, lower(btrim(name)) FROM assessments
WHERE campaign_id IS NULL AND name IS NOT NULL AND name ~ '[^[:space:]]';
DO $$
DECLARE item record; candidate text; base text; suffix text; attempt integer;
BEGIN
    FOR item IN SELECT a.id, a.assessed_organization_id AS org, a.name, m.name AS model_name,
        row_number() OVER (PARTITION BY a.assessed_organization_id, lower(btrim(a.name)) ORDER BY a.id) AS occurrence
        FROM assessments a LEFT JOIN maturity_models m ON m.id=a.maturity_model_id
        WHERE a.campaign_id IS NULL ORDER BY a.id
    LOOP
        candidate := btrim(item.name);
        IF candidate IS NULL OR candidate !~ '[^[:space:]]' OR item.occurrence > 1 THEN
            base := CASE WHEN candidate IS NULL OR candidate !~ '[^[:space:]]'
                THEN coalesce(nullif(btrim(item.model_name),''),'Assessment') ELSE candidate END;
            attempt := 0;
            LOOP
                suffix := ' (assessment #' || item.id || CASE WHEN attempt=0 THEN '' ELSE '-' || attempt END || ')';
                candidate := left(base,255-char_length(suffix)) || suffix;
                EXIT WHEN NOT EXISTS (SELECT 1 FROM assessment_reserved_names WHERE organization_id=item.org AND normalized_name=lower(btrim(candidate)));
                attempt := attempt+1;
            END LOOP;
            INSERT INTO assessment_reserved_names VALUES(item.org,lower(btrim(candidate)));
        END IF;
        INSERT INTO assessment_name_migration_map(assessment_id_snapshot,organization_id_snapshot,previous_name,assigned_name)
            VALUES(item.id,item.org,item.name,candidate);
        -- No JPA callback: lifecycle, dates, scores, profiles, content and audit actors stay intact.
        UPDATE assessments SET name=candidate WHERE id=item.id;
    END LOOP;
END $$;
DROP INDEX IF EXISTS ux_assessments_user_model_draft;
ALTER TABLE assessments ADD CONSTRAINT assessments_direct_name_required CHECK
    (campaign_id IS NOT NULL OR (name IS NOT NULL AND char_length(name)<=255 AND name ~ '[^[:space:]]'));
CREATE UNIQUE INDEX assessments_direct_org_name
    ON assessments(assessed_organization_id,lower(btrim(name))) WHERE campaign_id IS NULL;
-- Preserve existing strict shared work for 03's explicit assignment-mode cutover.
UPDATE assessments SET shared=true,module_assignments_enabled=false WHERE campaign_id IS NULL AND NOT shared;
-- Fence old edit tokens; saved content and practice revisions survive.
UPDATE assessment_practice_sessions SET editor_id=NULL,token=NULL,expires_at=NULL;
