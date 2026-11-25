-- V61/V62/V63 are prerequisites. Retain historical participant IDs as assignment IDs.
ALTER TABLE campaigns ADD COLUMN mode varchar(24) NOT NULL DEFAULT 'INDIVIDUAL'
    CHECK (mode IN ('INDIVIDUAL', 'SHARED_ORGANIZATION'));
ALTER TABLE campaign_participants ALTER COLUMN email DROP NOT NULL;
ALTER TABLE campaign_participants ADD COLUMN organization_id bigint REFERENCES organizations(id);
ALTER TABLE campaign_participants ADD COLUMN invitation_status varchar(16) NOT NULL DEFAULT 'PENDING'
    CHECK (invitation_status IN ('PENDING','ACCEPTED','DECLINED','REVOKED','EXPIRED'));
ALTER TABLE campaign_participants ADD COLUMN resolved_at timestamptz;
UPDATE campaign_participants p SET invitation_status = CASE WHEN revoked_at IS NOT NULL THEN 'REVOKED'
    WHEN EXISTS (SELECT 1 FROM assessments a WHERE a.campaign_participant_id=p.id) THEN 'ACCEPTED' ELSE 'PENDING' END,
    resolved_at = CASE WHEN revoked_at IS NOT NULL THEN revoked_at
    WHEN EXISTS (SELECT 1 FROM assessments a WHERE a.campaign_participant_id=p.id) THEN updated_at ELSE NULL END;
ALTER TABLE campaign_participants ADD CONSTRAINT campaign_assignment_target CHECK
    ((organization_id IS NULL AND email IS NOT NULL) OR (organization_id IS NOT NULL AND email IS NULL));
CREATE UNIQUE INDEX campaign_assignment_organization ON campaign_participants(campaign_id, organization_id);
CREATE TABLE campaign_invitation_recipients (
    assignment_id bigint NOT NULL REFERENCES campaign_participants(id) ON DELETE CASCADE,
    email varchar(255) NOT NULL, PRIMARY KEY(assignment_id,email)
);
INSERT INTO campaign_invitation_recipients SELECT id, lower(btrim(email)) FROM campaign_participants;

CREATE FUNCTION protect_campaign_configuration() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.mode IS DISTINCT FROM OLD.mode OR NEW.maturity_model_id IS DISTINCT FROM OLD.maturity_model_id THEN
        RAISE EXCEPTION 'Campaign mode and model version are fixed' USING ERRCODE='23514';
    END IF;
    IF NEW.ends_at < OLD.ends_at THEN
        RAISE EXCEPTION 'Campaign deadlines may only be extended' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER campaign_fixed_configuration BEFORE UPDATE ON campaigns FOR EACH ROW EXECUTE FUNCTION protect_campaign_configuration();

CREATE FUNCTION validate_campaign_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE campaign_mode text;
BEGIN
    SELECT mode INTO campaign_mode FROM campaigns WHERE id=NEW.campaign_id;
    IF (campaign_mode='INDIVIDUAL') <> (NEW.organization_id IS NULL) THEN
        RAISE EXCEPTION 'Assignment target must match campaign mode' USING ERRCODE='23514';
    END IF;
    IF TG_OP='UPDATE' AND (NEW.campaign_id IS DISTINCT FROM OLD.campaign_id OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
        OR NEW.email IS DISTINCT FROM OLD.email OR (OLD.user_id IS NOT NULL AND NEW.user_id IS DISTINCT FROM OLD.user_id)) THEN
        RAISE EXCEPTION 'Campaign assignment identity is fixed' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER campaign_assignment_identity BEFORE INSERT OR UPDATE ON campaign_participants FOR EACH ROW EXECUTE FUNCTION validate_campaign_assignment();

-- Shared assignments bind user_id to the accepting host administrator, retaining
-- the existing participant/user composite FK and actual creator attribution.
CREATE FUNCTION validate_campaign_assessment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target_org bigint; campaign_mode text;
BEGIN
    IF TG_OP='UPDATE' AND (NEW.campaign_id IS DISTINCT FROM OLD.campaign_id OR NEW.campaign_participant_id IS DISTINCT FROM OLD.campaign_participant_id) THEN
        RAISE EXCEPTION 'Existing work cannot be attached or reassigned to a campaign' USING ERRCODE='23514';
    END IF;
    IF NEW.campaign_id IS NOT NULL THEN
        SELECT c.mode,p.organization_id INTO campaign_mode,target_org FROM campaigns c JOIN campaign_participants p
            ON p.campaign_id=c.id WHERE c.id=NEW.campaign_id AND p.id=NEW.campaign_participant_id;
        IF campaign_mode IS NULL OR NEW.shared <> (campaign_mode='SHARED_ORGANIZATION')
            OR (target_org IS NOT NULL AND NEW.assessed_organization_id IS DISTINCT FROM target_org) THEN
            RAISE EXCEPTION 'Assessment must match its campaign assignment mode and organization' USING ERRCODE='23514';
        END IF;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER campaign_assessment_identity BEFORE INSERT OR UPDATE ON assessments FOR EACH ROW EXECUTE FUNCTION validate_campaign_assessment();
