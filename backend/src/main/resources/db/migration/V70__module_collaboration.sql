-- Plan 03 E1/C1. Apply with matching application during coordinated cutover.
-- Historical actor IDs are attribution, never live account FKs or authority.
CREATE TABLE assessment_module_contributors (
    assessment_id bigint NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
    module_id bigint NOT NULL REFERENCES modules(id),
    actor_user_id_snapshot bigint NOT NULL,
    actor_name_snapshot varchar(255) NOT NULL,
    actor_organization_name_snapshot varchar(255) NOT NULL,
    first_contributed_at timestamptz NOT NULL,
    last_contributed_at timestamptz NOT NULL,
    source varchar(32) NOT NULL CHECK(source IN ('LIVE','AUDIT_BACKFILL')),
    PRIMARY KEY(assessment_id,module_id,actor_user_id_snapshot),
    CHECK(first_contributed_at<=last_contributed_at)
);
-- The PK supplies the assessment/module lookup index.
CREATE TABLE assessment_module_contribution_gaps (
    assessment_id bigint NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
    module_id bigint NOT NULL REFERENCES modules(id),
    PRIMARY KEY(assessment_id,module_id)
);

-- Include consumed records: every original event contributes its original time.
-- Resolve removed evidence from its retained before/after practice snapshot.
CREATE TEMP TABLE module_contribution_events ON COMMIT DROP AS
SELECT l.*,CASE WHEN d.maturity_model_id=a.maturity_model_id THEN p.module_id END AS module_id,
    coalesce(l.actor_name,u.name,'') AS contributor_name,
    coalesce(o.name,'') AS contributor_organization
FROM assessment_logs l
JOIN assessments a ON a.id=l.assessment_id
LEFT JOIN questions q ON l.target_type='QUESTION' AND q.id=l.target_id
LEFT JOIN evidence e ON l.target_type='EVIDENCE' AND e.id=l.target_id AND e.assessment_id=l.assessment_id
LEFT JOIN practices p ON p.id=CASE WHEN l.target_type='QUESTION' THEN q.practice_id
    ELSE coalesce(CASE WHEN coalesce(l.after_value->>'practiceId',l.before_value->>'practiceId') ~ '^[0-9]{1,18}$'
        THEN coalesce(l.after_value->>'practiceId',l.before_value->>'practiceId')::bigint END,e.practice_id) END
LEFT JOIN modules m ON m.id=p.module_id
LEFT JOIN dimensions d ON d.id=m.dimension_id
LEFT JOIN users u ON u.id=l.actor_user_id
LEFT JOIN organizations o ON o.id=coalesce(l.actor_organization_id,u.organization_id)
WHERE l.actor_role='RESPONDENT'
    AND ((l.target_type='QUESTION' AND l.action IN ('ANSWER_ADDED','ANSWER_CHANGED','ANSWER_REMOVED','JUSTIFICATION_CHANGED'))
      OR (l.target_type='EVIDENCE' AND l.action IN ('EVIDENCE_ADDED','EVIDENCE_CHANGED','EVIDENCE_REMOVED')));

INSERT INTO assessment_module_contributors
SELECT assessment_id,module_id,actor_user_id,
    (array_agg(contributor_name ORDER BY occurred_at DESC,id DESC))[1],
    (array_agg(contributor_organization ORDER BY occurred_at DESC,id DESC))[1],
    min(occurred_at),max(occurred_at),'AUDIT_BACKFILL'
FROM module_contribution_events WHERE module_id IS NOT NULL AND actor_user_id IS NOT NULL
GROUP BY assessment_id,module_id,actor_user_id;

-- A saved answer/evidence with no matching reliable event cannot be attributed
-- to a current assignee, creator, uploader or matching email.
INSERT INTO assessment_module_contribution_gaps
SELECT DISTINCT a.id,p.module_id FROM assessments a
JOIN question_evaluations qe ON qe.assessment_id=a.id
JOIN questions q ON q.id=qe.question_id JOIN practices p ON p.id=q.practice_id
JOIN modules m ON m.id=p.module_id JOIN dimensions d ON d.id=m.dimension_id
WHERE d.maturity_model_id=a.maturity_model_id AND qe.response IS NOT NULL AND qe.response<>'null'::jsonb
    AND NOT EXISTS(SELECT 1 FROM module_contribution_events l WHERE l.assessment_id=a.id AND l.target_type='QUESTION'
        AND l.target_id=q.id AND l.module_id=p.module_id AND l.actor_user_id IS NOT NULL)
UNION
SELECT DISTINCT a.id,e.practice_module FROM assessments a
JOIN (SELECT e.*,p.module_id AS practice_module,d.maturity_model_id AS practice_model FROM evidence e
    JOIN practices p ON p.id=e.practice_id JOIN modules m ON m.id=p.module_id JOIN dimensions d ON d.id=m.dimension_id) e
    ON e.assessment_id=a.id AND e.practice_model=a.maturity_model_id
WHERE NOT EXISTS(SELECT 1 FROM module_contribution_events l WHERE l.assessment_id=a.id AND l.target_type='EVIDENCE'
    AND l.target_id=e.id AND l.module_id=e.practice_module AND l.actor_user_id IS NOT NULL)
UNION
-- An unmappable removed item signals incomplete history across that assessment.
SELECT a.id,m.id FROM module_contribution_events l JOIN assessments a ON a.id=l.assessment_id
JOIN dimensions d ON d.maturity_model_id=a.maturity_model_id JOIN modules m ON m.dimension_id=d.id
WHERE l.module_id IS NULL OR l.actor_user_id IS NULL;

-- Preserve configured shared work; previously unassigned work becomes open.
-- V68 marked pre-existing shared work strict; V69 left converted personal work
-- open. Keep that provenance even if obsolete personal assignment rows exist.
UPDATE assessments a SET module_assignments_enabled=a.module_assignments_enabled AND a.shared AND EXISTS(
    SELECT 1 FROM assessment_module_assignments ma WHERE ma.assessment_id=a.id),
    collaboration_revision=collaboration_revision+1;
-- Random tokens are never revived by subsequent activation/deactivation.
UPDATE assessment_practice_sessions SET editor_id=NULL,token=NULL,expires_at=NULL;
