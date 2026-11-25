-- Read-only inventory on the V63 schema before applying V64.
-- Every query returning an inconsistency needs reconciliation before release.
SELECT p.id AS assignment_id, p.campaign_id, p.user_id
FROM campaign_participants p
WHERE p.email IS NULL OR btrim(p.email)='' OR p.email<>btrim(p.email);
SELECT campaign_id, lower(btrim(email)) AS normalized_email, count(*)
FROM campaign_participants GROUP BY campaign_id,lower(btrim(email)) HAVING count(*)>1;
SELECT campaign_id,user_id,count(*) FROM campaign_participants
WHERE user_id IS NOT NULL GROUP BY campaign_id,user_id HAVING count(*)>1;
SELECT a.id AS assessment_id,a.campaign_id,a.campaign_participant_id
FROM assessments a LEFT JOIN campaign_participants p ON p.id=a.campaign_participant_id
LEFT JOIN campaigns c ON c.id=a.campaign_id
WHERE a.campaign_id IS NOT NULL AND (p.id IS NULL OR c.id IS NULL OR p.campaign_id<>a.campaign_id
    OR p.user_id IS DISTINCT FROM a.user_id OR a.shared OR a.maturity_model_id IS DISTINCT FROM c.maturity_model_id);
SELECT campaign_participant_id,count(*) FROM assessments WHERE campaign_participant_id IS NOT NULL
GROUP BY campaign_participant_id HAVING count(*)>1;
-- Record counts and identity sets outside this script for comparison after migration.
SELECT (SELECT count(*) FROM campaigns) AS campaigns,
       (SELECT count(*) FROM campaign_participants) AS assignments,
       (SELECT count(*) FROM assessments WHERE campaign_id IS NOT NULL) AS campaign_assessments,
       (SELECT count(*) FROM evidence) AS evidence,
       (SELECT count(*) FROM assessment_logs) AS audit_records;
