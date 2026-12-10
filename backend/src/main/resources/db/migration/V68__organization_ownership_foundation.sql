-- E1 (plan 01). Upgrade from V67 only; no historical migration is replayed.
-- Deployment and applying this migration to application data are separate operations.
ALTER TABLE organizations ADD COLUMN closed_at timestamptz;
ALTER TABLE organizations ADD COLUMN closed_by_user_id_snapshot bigint;
ALTER TABLE organizations ADD COLUMN closure_operation_id uuid;
ALTER TABLE organizations ADD CONSTRAINT organization_closure_complete CHECK (
    (closed_at IS NULL AND closed_by_user_id_snapshot IS NULL AND closure_operation_id IS NULL)
    OR (closed_at IS NOT NULL AND closed_by_user_id_snapshot IS NOT NULL AND closure_operation_id IS NOT NULL));
ALTER TABLE assessments ADD COLUMN module_assignments_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE assessments ADD COLUMN collaboration_revision bigint NOT NULL DEFAULT 0 CHECK (collaboration_revision >= 0);
-- Preserve existing strict shared behavior until plan 03's coordinated mode cutover.
-- C1 will enable only previously assigned work; unassigned work becomes open then.
UPDATE assessments SET module_assignments_enabled=true WHERE shared;
-- Mode activation and lease fencing are C1/plan 03 work, not an E1 side effect.

-- Snapshot first, then loosen live attribution. Names/emails are never authority.
DO $$
DECLARE item record;
BEGIN
    FOR item IN SELECT * FROM (VALUES
        ('assessments','creator','user_id'), ('evidence','uploader','uploaded_by_user_id'),
        ('campaigns','original_creator','created_by_user_id'), ('campaign_participants','acceptor','user_id'),
        ('maturity_models','creator','created_by_user_id')) AS t(tbl,prefix,live_column)
    LOOP
        EXECUTE format('ALTER TABLE %I ADD COLUMN %I bigint, ADD COLUMN %I varchar(255), ADD COLUMN %I varchar(255)',
            item.tbl,item.prefix||'_user_id_snapshot',item.prefix||'_name_snapshot',item.prefix||'_email_snapshot');
        EXECUTE format('UPDATE %I t SET %I=u.id,%I=u.name,%I=u.email FROM users u WHERE t.%I=u.id',
            item.tbl,item.prefix||'_user_id_snapshot',item.prefix||'_name_snapshot',item.prefix||'_email_snapshot',item.live_column);
        IF item.tbl <> 'evidence' THEN
            EXECUTE format('ALTER TABLE %I ADD COLUMN %I bigint, ADD COLUMN %I varchar(255)',
                item.tbl,item.prefix||'_organization_id_snapshot',item.prefix||'_organization_name_snapshot');
            EXECUTE format('UPDATE %I t SET %I=o.id,%I=o.name FROM users u JOIN organizations o ON o.id=u.organization_id WHERE t.%I=u.id',
                item.tbl,item.prefix||'_organization_id_snapshot',item.prefix||'_organization_name_snapshot',item.live_column);
        END IF;
    END LOOP;
END $$;

-- Capture SQL/JPA inserts and the first binding of a campaign acceptor. Reject any
-- subsequent rewrite of a known snapshot, including after live attribution is gone.
CREATE FUNCTION protect_user_attribution_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE prefix text := TG_ARGV[0]; live_column text := TG_ARGV[1]; current_json jsonb := to_jsonb(NEW);
    previous_json jsonb; source_json jsonb; field text; patch jsonb := '{}'::jsonb;
BEGIN
    IF TG_OP='UPDATE' THEN
        previous_json := to_jsonb(OLD);
        IF previous_json->>(prefix||'_user_id_snapshot') IS NOT NULL THEN
            FOR field IN SELECT key FROM jsonb_each(previous_json) WHERE key LIKE prefix||'\_%\_snapshot' ESCAPE '\'
            LOOP
                IF current_json->field IS DISTINCT FROM previous_json->field THEN
                    RAISE EXCEPTION 'Historical attribution is immutable' USING ERRCODE='23514';
                END IF;
            END LOOP;
            RETURN NEW;
        END IF;
    END IF;
    IF current_json->>live_column IS NOT NULL THEN
        SELECT jsonb_build_object(prefix||'_user_id_snapshot',u.id,prefix||'_name_snapshot',u.name,
            prefix||'_email_snapshot',u.email,prefix||'_organization_id_snapshot',o.id,
            prefix||'_organization_name_snapshot',o.name) INTO source_json
        FROM users u JOIN organizations o ON o.id=u.organization_id WHERE u.id=(current_json->>live_column)::bigint;
        -- Only fields present in the record (evidence has no organization snapshot).
        SELECT coalesce(jsonb_object_agg(key,value),'{}'::jsonb) INTO patch FROM jsonb_each(source_json) WHERE current_json ? key;
        NEW := jsonb_populate_record(NEW,patch);
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER assessment_creator_snapshot BEFORE INSERT OR UPDATE ON assessments FOR EACH ROW
    EXECUTE FUNCTION protect_user_attribution_snapshot('creator','user_id');
CREATE TRIGGER evidence_uploader_snapshot BEFORE INSERT OR UPDATE ON evidence FOR EACH ROW
    EXECUTE FUNCTION protect_user_attribution_snapshot('uploader','uploaded_by_user_id');
CREATE TRIGGER campaign_creator_snapshot BEFORE INSERT OR UPDATE ON campaigns FOR EACH ROW
    EXECUTE FUNCTION protect_user_attribution_snapshot('original_creator','created_by_user_id');
CREATE TRIGGER campaign_acceptor_snapshot BEFORE INSERT OR UPDATE ON campaign_participants FOR EACH ROW
    EXECUTE FUNCTION protect_user_attribution_snapshot('acceptor','user_id');
CREATE TRIGGER model_creator_snapshot BEFORE INSERT OR UPDATE ON maturity_models FOR EACH ROW
    EXECUTE FUNCTION protect_user_attribution_snapshot('creator','created_by_user_id');

ALTER TABLE assessments DROP CONSTRAINT fk_assessment_participant_user;
ALTER TABLE assessments DROP CONSTRAINT ck_assessments_respondent_owner;
ALTER TABLE assessments ADD CONSTRAINT ck_assessments_campaign_identity CHECK (
    (campaign_id IS NULL AND campaign_participant_id IS NULL) OR
    (campaign_id IS NOT NULL AND campaign_participant_id IS NOT NULL AND maturity_model_id IS NOT NULL));
ALTER TABLE assessments ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE evidence ALTER COLUMN uploaded_by_user_id DROP NOT NULL;
-- FK names differ on Hibernate-created baselines; discover by table/columns.
DO $$
DECLARE fk record;
BEGIN
    FOR fk IN SELECT c.conrelid::regclass AS tbl,c.conname FROM pg_constraint c
        WHERE c.contype='f' AND c.confrelid='users'::regclass AND c.conrelid IN
        ('assessments'::regclass,'evidence'::regclass,'campaign_participants'::regclass,
         'assessment_collaboration_grants'::regclass,'organization_invitations'::regclass,'assessment_module_assignments'::regclass)
    LOOP EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I',fk.tbl,fk.conname); END LOOP;
END $$;
ALTER TABLE assessments ADD CONSTRAINT assessment_live_creator FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE evidence ADD CONSTRAINT evidence_live_uploader FOREIGN KEY(uploaded_by_user_id) REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE campaign_participants ADD CONSTRAINT participant_live_acceptor FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE assessment_module_assignments ADD CONSTRAINT assignment_live_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE;
-- recipient_user_id and accepted_by intentionally retain their old numeric IDs,
-- including V66's immutable recipient triggers. Never null or email-rebind them.
-- Practice editor FK remains RESTRICT: plan 04 must explicitly close leases first.
-- Campaign manager FK remains required/RESTRICT: plan 04 must transfer it first.
-- Rejection protection stays unchanged until plan 04 supplies reviewed deletion.

CREATE OR REPLACE FUNCTION validate_campaign_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE campaign_mode text;
BEGIN
    SELECT mode INTO campaign_mode FROM campaigns WHERE id=NEW.campaign_id;
    IF (campaign_mode='INDIVIDUAL') <> (NEW.organization_id IS NULL) THEN
        RAISE EXCEPTION 'Assignment target must match campaign mode' USING ERRCODE='23514';
    END IF;
    IF TG_OP='UPDATE' AND (NEW.campaign_id IS DISTINCT FROM OLD.campaign_id OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
        OR NEW.email IS DISTINCT FROM OLD.email OR (OLD.user_id IS NOT NULL AND NEW.user_id IS DISTINCT FROM OLD.user_id
            AND NOT (NEW.user_id IS NULL AND NOT EXISTS (SELECT 1 FROM users WHERE id=OLD.user_id)))
        OR (OLD.acceptor_user_id_snapshot IS NOT NULL AND NEW.user_id IS NOT NULL AND NEW.user_id<>OLD.acceptor_user_id_snapshot)) THEN
        RAISE EXCEPTION 'Campaign assignment identity is fixed' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;

-- Durable retry/preview envelopes; feature services own request/response validation.
CREATE TABLE platform_operation_records (
    id uuid PRIMARY KEY, actor_user_id_snapshot bigint NOT NULL, route varchar(255) NOT NULL,
    target_type varchar(64) NOT NULL, target_id_snapshot bigint NOT NULL, operation_key uuid NOT NULL,
    request_digest varchar(64) NOT NULL, result_ids jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE(actor_user_id_snapshot,route,target_type,target_id_snapshot,operation_key));
CREATE TABLE platform_review_previews (
    id uuid PRIMARY KEY, actor_user_id_snapshot bigint NOT NULL, route varchar(255) NOT NULL,
    target_type varchar(64) NOT NULL, target_id_snapshot bigint NOT NULL,
    impact_digest varchar(64) NOT NULL, reviewed_ids jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
    consumed_at timestamptz, CHECK(expires_at>created_at));
