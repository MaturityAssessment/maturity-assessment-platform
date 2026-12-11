-- Plan 04 E1: reviewed deletion only. No account/content cleanup during migration.
ALTER TABLE campaigns ADD COLUMN management_revision bigint NOT NULL DEFAULT 0 CHECK(management_revision>=0);
CREATE FUNCTION advance_campaign_management_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.management_revision IS DISTINCT FROM OLD.management_revision OR (to_jsonb(NEW)-'management_revision'-'updated_at') IS DISTINCT FROM
       (to_jsonb(OLD)-'management_revision'-'updated_at') THEN
        NEW.management_revision := OLD.management_revision+1;
    ELSE NEW.management_revision := OLD.management_revision;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER campaign_management_revision BEFORE UPDATE ON campaigns FOR EACH ROW EXECUTE FUNCTION advance_campaign_management_revision();

CREATE TABLE account_deletion_operations (
    id uuid PRIMARY KEY, actor_user_id_snapshot bigint NOT NULL, actor_name_snapshot text,
    actor_email_snapshot text, target_user_id_snapshot bigint NOT NULL,
    organization_id_snapshot bigint NOT NULL, impact_digest varchar(64) NOT NULL,
    impact jsonb NOT NULL, status varchar(16) NOT NULL DEFAULT 'PREVIEW' CHECK(status IN ('PREVIEW','EXECUTING','COMPLETED')),
    created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
    operation_key uuid, request_digest varchar(64), executing_transaction bigint, completed_at timestamptz, result jsonb,
    UNIQUE(actor_user_id_snapshot,operation_key), CHECK(expires_at>created_at),
    CHECK((status='PREVIEW' AND operation_key IS NULL AND executing_transaction IS NULL AND completed_at IS NULL AND result IS NULL)
       OR (status='EXECUTING' AND operation_key IS NOT NULL AND request_digest IS NOT NULL AND executing_transaction IS NOT NULL AND completed_at IS NULL AND result IS NULL)
       OR (status='COMPLETED' AND operation_key IS NOT NULL AND request_digest IS NOT NULL AND executing_transaction IS NOT NULL AND completed_at IS NOT NULL AND result IS NOT NULL))
);
CREATE TABLE account_deletion_targets (
    operation_id uuid NOT NULL REFERENCES account_deletion_operations(id),
    user_id_snapshot bigint NOT NULL, PRIMARY KEY(operation_id,user_id_snapshot)
);
CREATE TABLE campaign_manager_changes (
    id uuid PRIMARY KEY, campaign_id_snapshot bigint NOT NULL, operation_id uuid NOT NULL REFERENCES account_deletion_operations(id),
    previous_manager_id_snapshot bigint NOT NULL, previous_manager_name_snapshot text,
    manager_id_snapshot bigint NOT NULL, manager_name_snapshot text,
    actor_user_id_snapshot bigint NOT NULL, actor_name_snapshot text, changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION protect_deletion_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP='DELETE' OR TG_TABLE_NAME<>'account_deletion_operations' THEN
        RAISE EXCEPTION 'Deletion history is immutable' USING ERRCODE='23514';
    END IF;
    IF OLD.status='COMPLETED' OR
       (to_jsonb(NEW)-ARRAY['status','operation_key','request_digest','executing_transaction','completed_at','result']) IS DISTINCT FROM
       (to_jsonb(OLD)-ARRAY['status','operation_key','request_digest','executing_transaction','completed_at','result']) OR
       NOT ((OLD.status='PREVIEW' AND NEW.status='EXECUTING') OR (OLD.status='EXECUTING' AND NEW.status='COMPLETED')) THEN
        RAISE EXCEPTION 'Deletion history is immutable' USING ERRCODE='23514';
    END IF;
    IF OLD.status='EXECUTING' AND (NEW.operation_key IS DISTINCT FROM OLD.operation_key OR NEW.request_digest IS DISTINCT FROM OLD.request_digest OR NEW.executing_transaction IS DISTINCT FROM OLD.executing_transaction) THEN
        RAISE EXCEPTION 'Executing deletion identity is immutable' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER deletion_operation_history BEFORE UPDATE OR DELETE ON account_deletion_operations FOR EACH ROW EXECUTE FUNCTION protect_deletion_history();
CREATE TRIGGER deletion_target_history BEFORE UPDATE OR DELETE ON account_deletion_targets FOR EACH ROW EXECUTE FUNCTION protect_deletion_history();
CREATE TRIGGER campaign_manager_history BEFORE UPDATE OR DELETE ON campaign_manager_changes FOR EACH ROW EXECUTE FUNCTION protect_deletion_history();

CREATE OR REPLACE FUNCTION protect_rejected_account_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.approval_status='REJECTED' THEN
        IF TG_OP='DELETE' THEN
            IF NOT EXISTS (SELECT 1 FROM account_deletion_operations op JOIN account_deletion_targets t ON t.operation_id=op.id
                WHERE op.id::text=current_setting('app.account_deletion_operation',true) AND op.status='EXECUTING'
                  AND op.executing_transaction=txid_current() AND t.user_id_snapshot=OLD.id) THEN
                RAISE EXCEPTION 'Rejected accounts require reviewed deletion' USING ERRCODE='23514';
            END IF;
        ELSIF NEW.email IS DISTINCT FROM OLD.email OR NEW.approval_status IS DISTINCT FROM OLD.approval_status
            OR NEW.rejected_at IS DISTINCT FROM OLD.rejected_at OR NEW.rejected_by_user_id IS DISTINCT FROM OLD.rejected_by_user_id THEN
            RAISE EXCEPTION 'Rejected account identity and decision are retained' USING ERRCODE='23514';
        END IF;
    END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END $$;

CREATE FUNCTION validate_deletion_target_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM account_deletion_operations WHERE id=NEW.operation_id AND status='PREVIEW') THEN
        RAISE EXCEPTION 'Reviewed deletion targets are immutable' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER deletion_target_insert BEFORE INSERT ON account_deletion_targets FOR EACH ROW EXECUTE FUNCTION validate_deletion_target_insert();

-- Participation changes are management changes even when no campaign settings change.
CREATE FUNCTION advance_campaign_roster_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP='UPDATE' AND NEW IS NOT DISTINCT FROM OLD THEN RETURN NEW; END IF;
    UPDATE campaigns SET management_revision=management_revision+1 WHERE id=CASE WHEN TG_OP='DELETE' THEN OLD.campaign_id ELSE NEW.campaign_id END;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER campaign_roster_revision AFTER INSERT OR UPDATE OR DELETE ON campaign_participants FOR EACH ROW EXECUTE FUNCTION advance_campaign_roster_revision();
