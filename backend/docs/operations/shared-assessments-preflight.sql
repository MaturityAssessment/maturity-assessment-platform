-- Read-only V62 preflight. Run only after completing the V61 organization release.
-- This query must return no rows before adding the required assessed organization.
SELECT a.id AS assessment_id, a.user_id, u.organization_id, a.campaign_id, a.status
FROM assessments a LEFT JOIN users u ON u.id = a.user_id
WHERE a.user_id IS NULL OR u.id IS NULL OR u.organization_id IS NULL
ORDER BY a.id;

-- Record counts/identity inventory before upgrade; V62 must preserve these.
SELECT count(*) AS assessment_count, count(DISTINCT id) AS distinct_assessment_ids,
       count(*) FILTER (WHERE campaign_id IS NOT NULL) AS campaign_assessment_count
FROM assessments;
SELECT count(*) AS evidence_count FROM evidence;
SELECT count(*) AS answer_count FROM question_evaluations;
SELECT count(*) AS audit_count FROM assessment_logs;
