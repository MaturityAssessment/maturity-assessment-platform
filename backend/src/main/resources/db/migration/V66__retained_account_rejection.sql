-- Retain identity, email reservation, attribution and issued request denominators.
ALTER TABLE users ADD COLUMN rejected_at timestamptz;
ALTER TABLE users ADD COLUMN rejected_by_user_id bigint;
-- Hibernate versions have used different names for the enum check.
DO $$ DECLARE constraint_name text; BEGIN
    FOR constraint_name IN SELECT conname FROM pg_constraint
        WHERE conrelid='users'::regclass AND contype='c'
          AND pg_get_constraintdef(oid) LIKE '%approval_status%'
    LOOP EXECUTE format('ALTER TABLE users DROP CONSTRAINT %I',constraint_name); END LOOP;
END $$;
ALTER TABLE users ADD CONSTRAINT users_approval_status_check CHECK (approval_status IN ('PENDING','APPROVED','REJECTED'));
ALTER TABLE users ADD CONSTRAINT users_rejection_audit_check CHECK
    ((approval_status='REJECTED') = (rejected_at IS NOT NULL AND rejected_by_user_id IS NOT NULL));
ALTER TABLE assessment_collaboration_grants ADD COLUMN recipient_user_id bigint REFERENCES users(id);
ALTER TABLE organization_invitations ADD COLUMN recipient_user_id bigint REFERENCES users(id);
ALTER TABLE campaign_participants ADD COLUMN recipient_rejected boolean NOT NULL DEFAULT false;
ALTER TABLE campaign_participants DROP CONSTRAINT IF EXISTS campaign_participants_invitation_status_check;
ALTER TABLE campaign_participants ADD CONSTRAINT campaign_participants_invitation_status_check
    CHECK (invitation_status IN ('PENDING','ACCEPTED','DECLINED','REVOKED','EXPIRED','ACCOUNT_REJECTED'));
ALTER TABLE organization_invitations DROP CONSTRAINT IF EXISTS organization_invitations_status_check;
ALTER TABLE organization_invitations ADD CONSTRAINT organization_invitations_status_check
    CHECK (status IN ('PENDING','ACCEPTED','DECLINED','REVOKED','EXPIRED','ACCOUNT_REJECTED'));
ALTER TABLE assessment_collaboration_grants DROP CONSTRAINT IF EXISTS assessment_collaboration_grants_status_check;
ALTER TABLE assessment_collaboration_grants ADD CONSTRAINT assessment_collaboration_grants_status_check
    CHECK (status IN ('PENDING','ACCEPTED','DECLINED','REVOKED','EXPIRED','ACCOUNT_REJECTED'));

CREATE FUNCTION protect_rejected_account_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.approval_status='REJECTED' THEN
        IF TG_OP='DELETE' THEN
            RAISE EXCEPTION 'Rejected accounts retain their identity and reserved email' USING ERRCODE='23514';
        END IF;
        IF NEW.email IS DISTINCT FROM OLD.email OR NEW.approval_status IS DISTINCT FROM OLD.approval_status
            OR NEW.rejected_at IS DISTINCT FROM OLD.rejected_at OR NEW.rejected_by_user_id IS DISTINCT FROM OLD.rejected_by_user_id THEN
            RAISE EXCEPTION 'Rejected account identity and decision are retained' USING ERRCODE='23514';
        END IF;
    END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER users_retained_rejection BEFORE UPDATE OR DELETE ON users
    FOR EACH ROW EXECUTE FUNCTION protect_rejected_account_identity();


CREATE FUNCTION protect_invitation_recipient_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.recipient_user_id IS NOT NULL AND NEW.recipient_user_id IS DISTINCT FROM OLD.recipient_user_id THEN
        RAISE EXCEPTION 'Invitation recipient account identity is fixed' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER collaboration_recipient_identity BEFORE UPDATE OF recipient_user_id ON assessment_collaboration_grants
    FOR EACH ROW EXECUTE FUNCTION protect_invitation_recipient_identity();
CREATE TRIGGER organization_invitation_recipient_identity BEFORE UPDATE OF recipient_user_id ON organization_invitations
    FOR EACH ROW EXECUTE FUNCTION protect_invitation_recipient_identity();
