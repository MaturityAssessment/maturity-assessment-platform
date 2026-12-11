-- E3: normalized review history and durable setup delivery; no staging side effects.
CREATE TABLE member_import_batches (
 id uuid PRIMARY KEY,
 previous_batch_id uuid REFERENCES member_import_batches(id),
 origin varchar(24) NOT NULL CHECK (origin IN ('PLATFORM_ADMIN','ORGANIZATION_ADMIN')),
 organization_id bigint REFERENCES organizations(id),
 proposed_organization_name varchar(255),
 initiator_id bigint NOT NULL, initiator_name varchar(255) NOT NULL,
 revision bigint NOT NULL CHECK (revision > 0),
 status varchar(16) NOT NULL CHECK (status IN ('DRAFT','SUBMITTED','REJECTED','CANCELLED','APPLIED')),
 consent_actor_id bigint, consent_at timestamptz,
 decision_actor_id bigint, decision_at timestamptz, decision_reason varchar(1000),
 source_digest varchar(64) NOT NULL, errors jsonb NOT NULL DEFAULT '[]',
 operation_key uuid UNIQUE, applied_revision bigint,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (organization_id IS NOT NULL OR proposed_organization_name IS NOT NULL),
 CHECK (status <> 'APPLIED' OR (operation_key IS NOT NULL AND decision_actor_id IS NOT NULL AND applied_revision IS NOT NULL))
);
CREATE INDEX member_import_queue ON member_import_batches(status,created_at);
CREATE INDEX member_import_organization ON member_import_batches(organization_id,created_at);
CREATE TABLE member_import_rows (
 batch_id uuid NOT NULL REFERENCES member_import_batches(id), row_number integer NOT NULL CHECK (row_number >= 2),
 name varchar(255) NOT NULL, email varchar(255) NOT NULL, requested_admin boolean NOT NULL,
 action varchar(20) NOT NULL CHECK (action IN ('CREATE','SKIP_EXISTING','ERROR')),
 syntax_errors jsonb NOT NULL, errors jsonb NOT NULL,
 expected_account_id bigint, expected_state text, result_account_id bigint,
 PRIMARY KEY(batch_id,row_number)
);
CREATE TABLE member_import_deliveries (
 id uuid PRIMARY KEY, batch_id uuid NOT NULL REFERENCES member_import_batches(id), row_number integer NOT NULL,
 account_id bigint NOT NULL, organization_id bigint NOT NULL REFERENCES organizations(id),
 credential_version bigint NOT NULL, expires_at timestamptz NOT NULL,
 encrypted_payload text, key_id varchar(64) NOT NULL,
 status varchar(16) NOT NULL CHECK (status IN ('QUEUED','SENDING','SENT','FAILED','CANCELLED','EXPIRED')),
 attempts integer NOT NULL DEFAULT 0, claim_token uuid, claimed_at timestamptz,
 last_error varchar(64), sent_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(batch_id,row_number) REFERENCES member_import_rows(batch_id,row_number),
 UNIQUE(batch_id,row_number),
 CHECK (status NOT IN ('SENT','CANCELLED','EXPIRED') OR encrypted_payload IS NULL)
);
CREATE INDEX member_import_delivery_queue ON member_import_deliveries(status,claimed_at);
-- Provenance is intentionally an immutable snapshot, never a permission grant or live-user FK.
ALTER TABLE users ADD COLUMN member_import_batch_id uuid REFERENCES member_import_batches(id),
 ADD COLUMN import_administrator_requested boolean NOT NULL DEFAULT false;

CREATE FUNCTION protect_member_import_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Member import history is retained' USING ERRCODE='23514'; END IF;
 IF TG_TABLE_NAME='member_import_rows' THEN
   IF (to_jsonb(NEW)-'result_account_id') IS DISTINCT FROM (to_jsonb(OLD)-'result_account_id')
       OR OLD.result_account_id IS NOT NULL OR NEW.result_account_id IS NULL
       OR NOT EXISTS(SELECT 1 FROM member_import_batches WHERE id=NEW.batch_id AND status IN ('DRAFT','SUBMITTED')) THEN
     RAISE EXCEPTION 'Reviewed member rows are immutable' USING ERRCODE='23514';
   END IF;
 ELSE
   IF OLD.status IN ('APPLIED','REJECTED','CANCELLED')
       OR NEW.revision<>OLD.revision+1
       OR NOT ((OLD.status='DRAFT' AND NEW.status IN ('SUBMITTED','APPLIED','CANCELLED'))
             OR (OLD.status='SUBMITTED' AND NEW.status IN ('APPLIED','REJECTED','CANCELLED')))
       OR (to_jsonb(NEW)-ARRAY['organization_id','revision','status','consent_actor_id','consent_at','decision_actor_id','decision_at','decision_reason','operation_key','applied_revision','updated_at'])
          IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['organization_id','revision','status','consent_actor_id','consent_at','decision_actor_id','decision_at','decision_reason','operation_key','applied_revision','updated_at'])
       OR (NEW.organization_id IS DISTINCT FROM OLD.organization_id AND NOT (OLD.organization_id IS NULL AND NEW.status='APPLIED')) THEN
     RAISE EXCEPTION 'Member import decisions are immutable' USING ERRCODE='23514';
   END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER member_import_batch_history BEFORE UPDATE OR DELETE ON member_import_batches FOR EACH ROW EXECUTE FUNCTION protect_member_import_history();
CREATE TRIGGER member_import_row_history BEFORE UPDATE OR DELETE ON member_import_rows FOR EACH ROW EXECUTE FUNCTION protect_member_import_history();

-- Consent cannot revive if an administrator is removed and subsequently restored.
-- Preserve the reviewed list/consent snapshots and require a linked fresh submission.
CREATE OR REPLACE FUNCTION invalidate_member_import_consent() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.approval_status='APPROVED' AND OLD.organization_access='ACTIVE' AND OLD.organization_administrator
    AND (NEW.approval_status<>'APPROVED' OR NEW.organization_access<>'ACTIVE' OR NOT NEW.organization_administrator) THEN
   UPDATE member_import_batches SET status='CANCELLED',revision=revision+1,decision_at=now(),
       decision_reason='CONSENT_REVOKED',updated_at=now()
   WHERE status='SUBMITTED' AND origin='ORGANIZATION_ADMIN' AND consent_actor_id=OLD.id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER member_import_consent_revocation AFTER UPDATE OF approval_status,organization_access,organization_administrator
 ON users FOR EACH ROW EXECUTE FUNCTION invalidate_member_import_consent();
