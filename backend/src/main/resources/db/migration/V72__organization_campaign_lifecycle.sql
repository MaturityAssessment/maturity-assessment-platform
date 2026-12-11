-- Plan 05 E2/C1. Coordinated V71 upgrade; never replay the historical V43 reset.
ALTER TABLE campaigns ADD COLUMN kind varchar(24) NOT NULL DEFAULT 'ORGANIZATION' CHECK(kind IN ('ORGANIZATION','LEGACY_ARCHIVE'));
ALTER TABLE campaigns ADD COLUMN finalized_at timestamptz, ADD COLUMN finalizer_user_id_snapshot bigint,
    ADD COLUMN finalizer_name_snapshot text, ADD COLUMN frozen_summary jsonb;
ALTER TABLE campaign_participants ADD COLUMN included boolean NOT NULL DEFAULT true,
    ADD COLUMN invitation_round integer NOT NULL DEFAULT 1 CHECK(invitation_round>0), ADD COLUMN accepted_round integer,
    ADD COLUMN removed_at timestamptz, ADD COLUMN removed_by_user_id_snapshot bigint, ADD COLUMN removed_by_name_snapshot text,
    ADD COLUMN historical_organization_id bigint, ADD COLUMN historical_organization_name text,
    ADD COLUMN historical_target_unresolved boolean NOT NULL DEFAULT false, ADD COLUMN cleaned_at timestamptz;
ALTER TABLE campaign_participants ADD CONSTRAINT accepted_campaign_round CHECK(accepted_round IS NULL OR accepted_round BETWEEN 1 AND invitation_round);
UPDATE campaign_participants SET accepted_round=1 WHERE invitation_status='ACCEPTED';
UPDATE campaign_participants SET included=false,removed_at=revoked_at WHERE revoked_at IS NOT NULL OR invitation_status='REVOKED';
-- Immutable assessed organization wins. Never resolve an unclaimed email against today's accounts.
UPDATE campaigns SET kind='LEGACY_ARCHIVE' WHERE mode='INDIVIDUAL';
UPDATE campaign_participants p SET historical_organization_id=coalesce(a.assessed_organization_id,p.acceptor_organization_id_snapshot),
    historical_organization_name=coalesce(o.name,p.acceptor_organization_name_snapshot),
    historical_target_unresolved=coalesce(a.assessed_organization_id,p.acceptor_organization_id_snapshot) IS NULL
FROM campaigns c LEFT JOIN assessments a ON a.campaign_id=c.id
    LEFT JOIN organizations o ON o.id=a.assessed_organization_id
WHERE p.campaign_id=c.id AND c.kind='LEGACY_ARCHIVE' AND (a.id IS NULL OR a.campaign_participant_id=p.id);
-- Campaigns with started and unstarted entries need a separate unstarted attribution pass.
UPDATE campaign_participants p SET historical_organization_id=p.acceptor_organization_id_snapshot,
    historical_organization_name=p.acceptor_organization_name_snapshot,
    historical_target_unresolved=p.acceptor_organization_id_snapshot IS NULL
FROM campaigns c WHERE p.campaign_id=c.id AND c.kind='LEGACY_ARCHIVE'
    AND NOT EXISTS(SELECT 1 FROM assessments a WHERE a.campaign_participant_id=p.id);

-- Snapshot adapter v1: only administrative summaries, no answers, files, invitation emails or live-user dependencies.
CREATE FUNCTION capture_legacy_campaign_summary(cid bigint) RETURNS jsonb LANGUAGE sql AS $$
WITH c AS (SELECT c.*,to_jsonb(m) AS model FROM campaigns c JOIN maturity_models m ON m.id=c.maturity_model_id WHERE c.id=cid),
roster AS (SELECT p.*,a.id AS aid,a.status,coalesce(to_jsonb(a),'{}') AS assessment FROM campaign_participants p LEFT JOIN assessments a ON a.campaign_participant_id=p.id WHERE p.campaign_id=cid),
evaluated AS (SELECT *, CASE WHEN assessment->>'score_state'='withheld' THEN 'withheld'
    WHEN (assessment->>'score_state' IS NULL OR assessment->>'score_state'='computed') AND assessment->>'overall_average' IS NOT NULL AND (assessment->>'overall_average')::double precision NOT IN ('NaN'::double precision,'Infinity'::double precision,'-Infinity'::double precision) THEN 'computed' ELSE 'unavailable' END AS result_state FROM roster WHERE status='COMPLETED'),
dimension_targets AS (SELECT lower(r->>'dimensionCode') AS code,(r->>'minimumScore')::double precision AS target
    FROM c CROSS JOIN LATERAL jsonb_array_elements(coalesce(to_jsonb(c)->'target_profile'->'requirements','[]'::jsonb)) r WHERE r->>'elementType'='dimension'),
dims AS (SELECT d.*,to_jsonb(d) AS source,e.assessment,
    (d.average_score IS NOT NULL AND d.average_score NOT IN ('NaN'::double precision,'Infinity'::double precision,'-Infinity'::double precision)
        AND coalesce(to_jsonb(d)->>'score_state','computed')='computed') AS usable,
    CASE WHEN d.average_score IS NOT NULL AND d.average_score NOT IN ('NaN'::double precision,'Infinity'::double precision,'-Infinity'::double precision)
        AND coalesce(to_jsonb(d)->>'score_state','computed')='computed' THEN
        CASE WHEN element.value IS NOT NULL THEN CASE WHEN element.value->>'state'='computed' AND (element.value->>'normalizedScore')::double precision BETWEEN 0 AND 1 THEN (element.value->>'normalizedScore')::double precision END
        WHEN (to_jsonb(d)->>'percentage_score')::double precision BETWEEN 0 AND 100 THEN (to_jsonb(d)->>'percentage_score')::double precision/100 END END AS normalized
    FROM dimension_results d JOIN evaluated e ON e.aid=d.assessment_id
    LEFT JOIN LATERAL (SELECT value FROM jsonb_array_elements(coalesce(e.assessment->'element_results','[]'::jsonb))
        WHERE value->>'elementType'='dimension' AND lower(value->>'dimensionId')=lower(d.dimension_id) LIMIT 1) element ON true),
dimension_groups AS (SELECT dimension_id,max(source->>'dimension_name') AS name,
    avg(average_score) FILTER(WHERE usable) AS average,min(average_score) FILTER(WHERE usable) AS minimum,max(average_score) FILTER(WHERE usable) AS maximum,
    count(*) FILTER(WHERE usable) AS included,count(*) FILTER(WHERE source->>'score_state'='withheld') AS withheld,
    count(*) FILTER(WHERE NOT usable AND coalesce(source->>'score_state','')<>'withheld') AS unavailable,
    CASE WHEN count(normalized)=count(*) FILTER(WHERE usable) THEN avg(normalized) END AS normalized_average,
    CASE WHEN count(normalized)=count(*) FILTER(WHERE usable) THEN min(normalized) END AS normalized_minimum,
    CASE WHEN count(normalized)=count(*) FILTER(WHERE usable) THEN max(normalized) END AS normalized_maximum
    FROM dims GROUP BY dimension_id),
levels AS (SELECT CASE WHEN result_state='computed' THEN coalesce(assessment->>'overall_maturity_level','Not available') WHEN result_state='withheld' THEN 'Withheld' ELSE 'Not available' END AS label,count(*) AS n FROM evaluated GROUP BY 1),
stages AS (SELECT CASE WHEN recipient_rejected OR revoked_at IS NOT NULL OR invitation_status IN ('DECLINED','REVOKED','ACCOUNT_REJECTED') THEN 'closed'
    WHEN aid IS NULL THEN 'waiting' WHEN status='COMPLETED' THEN 'completed' WHEN status='PENDING_REVIEW' THEN 'review' WHEN status='CHANGES_REQUESTED' THEN 'returned' ELSE 'answering' END AS stage FROM roster),
counts AS (SELECT (SELECT count(*) FROM roster) AS requested,(SELECT count(*) FROM evaluated) AS completed,
    (SELECT count(*) FROM roster WHERE status IN ('COMPLETED','PENDING_REVIEW')) AS submitted,
    (SELECT count(*) FROM roster WHERE status='CHANGES_REQUESTED') AS returned),
base AS (SELECT jsonb_build_object('id',id,'kind','LEGACY_ARCHIVE','mode',mode,'name',name,'endsAt',ends_at,
    'maturityModelId',maturity_model_id,'maturityModelName',model->>'name','maturityModelVersion',model->'version',
    'createdAt',created_at,'frozenMetrics',true) AS j FROM c)
SELECT jsonb_build_object('schemaVersion',1,'recordedAt',now(),
 'summary',(SELECT j FROM base)||jsonb_build_object('participantCount',requested,'completedParticipantCount',completed,
    'stageCounts',(SELECT jsonb_object_agg(stage,n) FROM (SELECT stage,count(*) AS n FROM stages GROUP BY stage) s)),
 'detail',(SELECT j FROM base)||jsonb_build_object('profileLocked',true,'targetProfile',(SELECT to_jsonb(c)->'target_profile' FROM c),
    'participants',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'campaignId',campaign_id,'campaignName',(SELECT name FROM c),
        'mode','INDIVIDUAL','included',true,'invitationRound',1,'acceptedRound',accepted_round,
        'organizationId',historical_organization_id,'organizationName',historical_organization_name,
        'historicalTargetUnresolved',historical_target_unresolved,'displayName',coalesce(historical_organization_name,'Unresolved historical organization'),
        'invitationStatus',invitation_status,'assessmentId',aid,'assessmentStatus',status,'retainedWork',aid IS NOT NULL,
        'completed',status='COMPLETED','createdAt',created_at,'endsAt',(SELECT ends_at FROM c)) ORDER BY id) FROM roster),'[]'::jsonb)),
 'results',jsonb_build_object('campaignId',cid,'frozenMetrics',true,'participantCount',requested,'requestedAssignmentCount',requested,
    'submittedParticipantCount',submitted,'submittedAssessmentCount',submitted,'evaluatedParticipantCount',completed,'completedAssessmentCount',completed,
    'returnedAssessmentCount',returned,'participatingOrganizationCount',(SELECT count(DISTINCT historical_organization_id) FROM roster WHERE aid IS NOT NULL),
    'invitedPeopleCount',requested,'activeCollaboratorCount',(SELECT count(DISTINCT x.actor_user_id_snapshot) FROM assessment_module_contributors x JOIN roster r ON r.aid=x.assessment_id
        JOIN users u ON u.id=x.actor_user_id_snapshot JOIN organizations own ON own.id=u.organization_id
        WHERE u.approval_status='APPROVED' AND to_jsonb(u)->>'organization_access'='ACTIVE' AND own.closed_at IS NULL
          AND (u.organization_id=(r.assessment->>'assessed_organization_id')::bigint OR EXISTS(SELECT 1 FROM assessment_collaboration_grants g WHERE (to_jsonb(g)->>'assessment_id')::bigint=x.assessment_id
            AND to_jsonb(g)->>'status'='ACCEPTED' AND ((to_jsonb(g)->>'organization_id' IS NULL AND g.accepted_by=u.id) OR (to_jsonb(g)->>'organization_id')::bigint=u.organization_id)))),
    'historicalContributorCount',(SELECT count(DISTINCT actor_user_id_snapshot) FROM assessment_module_contributors x JOIN roster r ON r.aid=x.assessment_id),
    'includedResultCount',(SELECT count(*) FROM evaluated WHERE result_state='computed'),'withheldResultCount',(SELECT count(*) FROM evaluated WHERE result_state='withheld'),
    'unavailableResultCount',(SELECT count(*) FROM evaluated WHERE result_state='unavailable'),
    'completionRate',CASE WHEN requested=0 THEN 0 ELSE completed::double precision/requested END,
    'overallAverage',(SELECT avg((assessment->>'overall_average')::double precision) FROM evaluated WHERE result_state='computed'),
    'maturityLevels',coalesce((SELECT jsonb_agg(jsonb_build_object('maturityLevel',label,'participantCount',n,'percentage',CASE WHEN completed=0 THEN 0 ELSE 100.0*n/completed END) ORDER BY label) FROM levels),'[]'::jsonb),
    'dimensions',coalesce((SELECT jsonb_agg(jsonb_build_object('dimensionId',dimension_id,'dimensionName',coalesce(name,dimension_id),'averageScore',average,'minScore',minimum,'maxScore',maximum,'averageNormalizedScore',normalized_average,'minNormalizedScore',normalized_minimum,'maxNormalizedScore',normalized_maximum,'targetNormalizedScore',(SELECT target FROM dimension_targets WHERE code=lower(dimension_groups.dimension_id)),'responseCount',included,'withheldResultCount',withheld,'unavailableResultCount',unavailable) ORDER BY name) FROM dimension_groups),'[]'::jsonb),
    'participants',coalesce((SELECT jsonb_agg(jsonb_build_object('participantId',id,'organizationId',historical_organization_id,'organizationName',historical_organization_name,
        'displayName',coalesce(historical_organization_name,'Unresolved historical organization'),'assessmentId',aid,'scoreState',result_state,
        'overallScore',CASE WHEN result_state='computed' THEN assessment->'overall_average' END,
        'overallMaturityLevel',CASE WHEN result_state='computed' THEN assessment->>'overall_maturity_level' WHEN result_state='withheld' THEN 'Withheld' ELSE 'Not available' END,
        'evaluatedAt',assessment->'updated_at','targetStatus',assessment#>>'{target_profile_comparison,status}',
        'dimensions',coalesce((SELECT jsonb_agg(jsonb_build_object('dimensionId',d.dimension_id,'score',CASE WHEN d.usable THEN d.average_score END,
            'normalizedScore',d.normalized,'targetStatus',CASE WHEN EXISTS(SELECT 1 FROM dimension_targets WHERE code=lower(d.dimension_id)) THEN
                coalesce((SELECT value->>'status' FROM jsonb_array_elements(coalesce(d.assessment#>'{target_profile_comparison,requirements}','[]'::jsonb))
                    WHERE value->>'elementType'='dimension' AND lower(value->>'dimensionCode')=lower(d.dimension_id) LIMIT 1),'NOT_EVALUATED') END)) FROM dims d WHERE d.assessment_id=e.aid),'[]'::jsonb)) ORDER BY id) FROM evaluated e),'[]'::jsonb))) FROM counts;
$$;
UPDATE campaigns SET frozen_summary=capture_legacy_campaign_summary(id) WHERE kind='LEGACY_ARCHIVE';
DROP FUNCTION capture_legacy_campaign_summary(bigint);

-- Archive identity is established before switching all assessment engine flags.
CREATE OR REPLACE FUNCTION validate_campaign_assessment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target_org bigint; campaign_kind text;
BEGIN
 IF TG_OP='UPDATE' AND (NEW.campaign_id IS DISTINCT FROM OLD.campaign_id OR NEW.campaign_participant_id IS DISTINCT FROM OLD.campaign_participant_id) THEN
    RAISE EXCEPTION 'Existing work cannot be reassigned to a campaign' USING ERRCODE='23514'; END IF;
 IF NEW.campaign_id IS NOT NULL THEN
    SELECT c.kind,p.organization_id INTO campaign_kind,target_org FROM campaigns c JOIN campaign_participants p ON p.campaign_id=c.id WHERE c.id=NEW.campaign_id AND p.id=NEW.campaign_participant_id;
    IF campaign_kind IS NULL OR (campaign_kind='ORGANIZATION' AND (NOT NEW.shared OR target_org IS NULL OR NEW.assessed_organization_id IS DISTINCT FROM target_org)) THEN
        RAISE EXCEPTION 'Assessment must match organization assignment' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
UPDATE assessments SET shared=true WHERE campaign_id IS NOT NULL AND NOT shared;
UPDATE assessment_practice_sessions s SET editor_id=NULL,token=NULL,expires_at=NULL FROM assessments a WHERE a.id=s.assessment_id AND a.campaign_id IS NOT NULL;
-- One stable organization assignment, but no unique acceptor: an administrator accepts many organizations' historical rounds.
ALTER TABLE campaign_participants DROP CONSTRAINT IF EXISTS uk_campaign_user;

-- STORAGE: also used by Hibernate-created disposable integration fixtures.
CREATE TABLE campaign_participation_history (
 id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, assignment_id_snapshot bigint NOT NULL, campaign_id_snapshot bigint NOT NULL,
 invitation_round integer NOT NULL, event varchar(24) NOT NULL CHECK(event IN ('ACCEPTED','DECLINED','REMOVED','REINVITED')),
 actor_user_id_snapshot bigint, actor_name_snapshot text, recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX campaign_one_terminal_decision ON campaign_participation_history(assignment_id_snapshot,invitation_round) WHERE event IN ('ACCEPTED','DECLINED');
INSERT INTO campaign_participation_history(assignment_id_snapshot,campaign_id_snapshot,invitation_round,event,actor_user_id_snapshot,actor_name_snapshot,recorded_at)
 SELECT id,campaign_id,1,invitation_status,acceptor_user_id_snapshot,acceptor_name_snapshot,coalesce(resolved_at,updated_at) FROM campaign_participants WHERE invitation_status IN ('ACCEPTED','DECLINED');
CREATE TABLE campaign_review_operations (
 id uuid PRIMARY KEY,campaign_id_snapshot bigint NOT NULL,actor_user_id_snapshot bigint NOT NULL,action varchar(16) NOT NULL CHECK(action IN ('FINALIZE','CLEANUP')),
 impact_digest varchar(64) NOT NULL,impact jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL,
 operation_key uuid,request_digest varchar(64),completed_at timestamptz,result jsonb,UNIQUE(actor_user_id_snapshot,operation_key)
);
CREATE TABLE campaign_file_cleanup (
 id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,operation_id uuid NOT NULL REFERENCES campaign_review_operations(id),
 file_path text NOT NULL,status varchar(16) NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','COMPLETED','BLOCKED','FAILED')),
 attempts integer NOT NULL DEFAULT 0,last_error text,UNIQUE(operation_id,file_path)
);
CREATE TRIGGER campaign_decision_history BEFORE UPDATE OR DELETE ON campaign_participation_history FOR EACH ROW EXECUTE FUNCTION protect_deletion_history();
CREATE OR REPLACE FUNCTION validate_campaign_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE campaign_kind text; frozen boolean;
BEGIN
 SELECT kind,finalized_at IS NOT NULL INTO campaign_kind,frozen FROM campaigns WHERE id=NEW.campaign_id;
 IF TG_OP='INSERT' AND (campaign_kind<>'ORGANIZATION' OR NEW.organization_id IS NULL OR NEW.email IS NOT NULL OR frozen) THEN
    RAISE EXCEPTION 'Only active organization targets can be added' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' AND (NEW.campaign_id IS DISTINCT FROM OLD.campaign_id OR NEW.organization_id IS DISTINCT FROM OLD.organization_id OR NEW.email IS DISTINCT FROM OLD.email) THEN
    RAISE EXCEPTION 'Campaign target identity is fixed' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' AND (campaign_kind='LEGACY_ARCHIVE' OR frozen) AND NEW.user_id IS DISTINCT FROM OLD.user_id AND NEW.user_id IS NOT NULL THEN
    RAISE EXCEPTION 'Frozen campaign identities cannot be rebound' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' AND NEW.cleaned_at IS DISTINCT FROM OLD.cleaned_at AND (OLD.included OR campaign_kind='LEGACY_ARCHIVE') THEN
    RAISE EXCEPTION 'Included and archived work cannot be cleaned' USING ERRCODE='23514'; END IF;
 -- User attribution may change to a fresh accepting admin; original acceptor snapshots never do.
 IF TG_OP='UPDATE' AND (campaign_kind='LEGACY_ARCHIVE' OR frozen) AND
    (to_jsonb(NEW)-'user_id'-'updated_at'-'cleaned_at') IS DISTINCT FROM (to_jsonb(OLD)-'user_id'-'updated_at'-'cleaned_at') THEN
    RAISE EXCEPTION 'Frozen campaign roster is immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION protect_campaign_configuration() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.mode IS DISTINCT FROM OLD.mode OR NEW.kind IS DISTINCT FROM OLD.kind OR NEW.maturity_model_id IS DISTINCT FROM OLD.maturity_model_id OR NEW.ends_at<OLD.ends_at THEN
    RAISE EXCEPTION 'Campaign configuration is fixed' USING ERRCODE='23514'; END IF;
 IF OLD.frozen_summary IS NOT NULL AND (to_jsonb(NEW)-'created_by_user_id'-'updated_at'-'management_revision') IS DISTINCT FROM (to_jsonb(OLD)-'created_by_user_id'-'updated_at'-'management_revision') THEN
    RAISE EXCEPTION 'Frozen campaign summary is immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
ALTER TABLE campaigns ADD CONSTRAINT campaign_frozen_summary_version CHECK(frozen_summary IS NULL OR frozen_summary->>'schemaVersion'='1');
ALTER TABLE campaigns ADD CONSTRAINT campaign_finalization_complete CHECK((finalized_at IS NULL AND finalizer_user_id_snapshot IS NULL AND finalizer_name_snapshot IS NULL) OR
 (kind='ORGANIZATION' AND finalized_at IS NOT NULL AND finalizer_user_id_snapshot IS NOT NULL AND finalizer_name_snapshot IS NOT NULL AND frozen_summary IS NOT NULL));
ALTER TABLE campaigns ADD CONSTRAINT campaign_live_kind_mode CHECK(kind<>'ORGANIZATION' OR mode='SHARED_ORGANIZATION');
ALTER TABLE campaigns ALTER COLUMN mode SET DEFAULT 'SHARED_ORGANIZATION';
CREATE FUNCTION protect_campaign_review_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' OR OLD.completed_at IS NOT NULL OR (to_jsonb(NEW)-'operation_key'-'request_digest'-'completed_at'-'result') IS DISTINCT FROM (to_jsonb(OLD)-'operation_key'-'request_digest'-'completed_at'-'result') THEN
    RAISE EXCEPTION 'Campaign operation history is immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER campaign_review_history BEFORE UPDATE OR DELETE ON campaign_review_operations FOR EACH ROW EXECUTE FUNCTION protect_campaign_review_history();
-- Validate frozen identities before attribution capture can bind a previously unknown live user.
DROP TRIGGER IF EXISTS campaign_assignment_identity ON campaign_participants;
CREATE TRIGGER campaign_00_assignment_identity BEFORE INSERT OR UPDATE ON campaign_participants FOR EACH ROW EXECUTE FUNCTION validate_campaign_assignment();
