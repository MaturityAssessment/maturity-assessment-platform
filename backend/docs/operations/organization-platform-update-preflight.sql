-- Read-only V67+ foundation inventory. Run with psql and retain output externally.
-- This script does not create schema, infer affiliations, mutate accounts, or read files.
BEGIN READ ONLY;
-- Plan 02: UTF8 is required for Unicode names to have the same 255-character
-- semantics in the API and PostgreSQL varchar/index expressions. Non-UTF8 blocks release.
SELECT datname,pg_encoding_to_char(encoding) AS encoding,datcollate,datctype,
       encoding=pg_char_to_encoding('UTF8') AS workflow_encoding_supported
FROM pg_database WHERE datname=current_database();
SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank;
SELECT conrelid::regclass AS table_name, conname, pg_get_constraintdef(oid) AS definition
FROM pg_constraint WHERE confrelid='users'::regclass OR conrelid IN
 ('users'::regclass,'assessments'::regclass,'campaign_participants'::regclass)
ORDER BY 1,2;
SELECT tgrelid::regclass AS table_name,tgname,pg_get_triggerdef(oid) AS definition
FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN
 ('users'::regclass,'assessments'::regclass,'campaign_participants'::regclass,
  'assessment_collaboration_grants'::regclass,'organization_invitations'::regclass,'campaigns'::regclass)
ORDER BY 1,2;
SELECT approval_status,organization_access,organization_administrator,count(*) FROM users GROUP BY 1,2,3 ORDER BY 1,2,3;
SELECT o.id,o.name FROM organizations o WHERE NOT EXISTS
 (SELECT 1 FROM users u WHERE u.organization_id=o.id AND u.approval_status='APPROVED'
  AND u.organization_access='ACTIVE' AND u.organization_administrator) ORDER BY o.id;
SELECT lower(btrim(email)) AS normalized_email,count(*) FROM users GROUP BY 1 HAVING count(*)>1;
SELECT lower(btrim(name)) AS normalized_name,count(*) FROM organizations GROUP BY 1 HAVING count(*)>1;
SELECT a.id,a.status,a.maturity_model_id,a.reference_date,a.assessed_organization_id,
 a.user_id,u.organization_id AS creator_organization_id,a.shared,a.campaign_id,
 to_jsonb(a)->'creator_user_id_snapshot' AS creator_snapshot,
 to_jsonb(a)->'creator_organization_id_snapshot' AS creator_organization_snapshot,
 (o.id IS NULL) AS invalid_owner, (u.organization_id IS DISTINCT FROM a.assessed_organization_id) AS creator_owner_difference
FROM assessments a LEFT JOIN users u ON u.id=a.user_id LEFT JOIN organizations o ON o.id=a.assessed_organization_id ORDER BY a.id;
SELECT shared,(campaign_id IS NOT NULL) AS campaign,count(*) FROM assessments GROUP BY 1,2;
SELECT assessed_organization_id,lower(btrim(name)) AS normalized_name,array_agg(id ORDER BY id)
FROM assessments WHERE campaign_id IS NULL GROUP BY 1,2 HAVING count(*)>1 OR coalesce(lower(btrim(name)),'')='';
SELECT c.id,c.mode,p.organization_id AS target_organization,a.assessed_organization_id,
 count(*) AS separate_entries,array_agg(a.id ORDER BY a.id) AS assessment_ids
FROM campaigns c JOIN campaign_participants p ON p.campaign_id=c.id LEFT JOIN assessments a ON a.campaign_participant_id=p.id
GROUP BY 1,2,3,4 ORDER BY 1,3,4;
SELECT id,campaign_id,email,user_id FROM campaign_participants WHERE organization_id IS NULL AND user_id IS NULL ORDER BY id;
SELECT assessment_id,module_id,array_agg(user_id ORDER BY user_id) AS assignees FROM assessment_module_assignments GROUP BY 1,2 ORDER BY 1,2;
-- Explicit mode/revision may not exist at V67; JSON access keeps this read-only inventory compatible.
SELECT id,to_jsonb(a)->'module_assignments_enabled' AS assignment_mode,
 to_jsonb(a)->'collaboration_revision' AS collaboration_revision FROM assessments a ORDER BY id;
SELECT ma.assessment_id,ma.module_id,ma.user_id,
 (m.id IS NULL OR d.maturity_model_id IS DISTINCT FROM a.maturity_model_id) AS wrong_model,
 (m.visible=false) AS hidden_module,u.approval_status,u.organization_access
FROM assessment_module_assignments ma JOIN assessments a ON a.id=ma.assessment_id
LEFT JOIN modules m ON m.id=ma.module_id LEFT JOIN dimensions d ON d.id=m.dimension_id
LEFT JOIN users u ON u.id=ma.user_id ORDER BY 1,2,3;
-- Include consumed records: consolidation retains the original contribution interval.
SELECT assessment_id,target_type,action,count(*) AS original_events,
 count(consumed_by_id) AS consumed_events,min(occurred_at),max(occurred_at)
FROM assessment_logs WHERE actor_role='RESPONDENT' AND action IN
 ('ANSWER_ADDED','ANSWER_CHANGED','ANSWER_REMOVED','JUSTIFICATION_CHANGED','EVIDENCE_ADDED','EVIDENCE_CHANGED','EVIDENCE_REMOVED')
GROUP BY 1,2,3 ORDER BY 1,2,3;
SELECT id,assessment_id,practice_id,editor_id,expires_at,revision FROM assessment_practice_sessions ORDER BY id;
-- Avoid selecting bearer tokens, refresh tokens, passwords or invitation token hashes.
SELECT status,count(*),count(recipient_user_id) AS bound_recipients FROM organization_invitations GROUP BY status;
SELECT status,count(*),count(recipient_user_id) AS bound_recipients,count(accepted_by) AS accepted_identities
FROM assessment_collaboration_grants GROUP BY status;
SELECT count(*) AS evidence_rows,count(DISTINCT file_path) AS distinct_file_paths FROM evidence;
SELECT id,assessment_id,file_path FROM evidence WHERE file_path IS NOT NULL ORDER BY id;
SELECT assessment_id,count(*),md5(string_agg(to_jsonb(q)::text,'|' ORDER BY id)) AS content_digest FROM question_evaluations q GROUP BY assessment_id ORDER BY assessment_id;
SELECT assessment_id,count(*),md5(string_agg(to_jsonb(e)::text,'|' ORDER BY id)) AS evidence_digest FROM evidence e GROUP BY assessment_id ORDER BY assessment_id;
SELECT assessment_id,count(*),md5(string_agg(to_jsonb(l)::text,'|' ORDER BY id)) AS audit_digest FROM assessment_logs l GROUP BY assessment_id ORDER BY assessment_id;
SELECT 'dimension_results' AS retained_table,count(*) FROM dimension_results
UNION ALL SELECT 'question_evaluations',count(*) FROM question_evaluations
UNION ALL SELECT 'assessment_logs',count(*) FROM assessment_logs;
-- Plan 05 campaign expansion inventory. Never infer an unresolved target from email.
SELECT id,mode,to_jsonb(c)->'kind' AS kind,to_jsonb(c)->'management_revision' AS revision,
 to_jsonb(c)->'finalized_at' AS finalized_at,to_jsonb(c)->'frozen_summary'->'schemaVersion' AS snapshot_version
FROM campaigns c ORDER BY id;
SELECT p.id,p.campaign_id,p.organization_id,a.id AS assessment_id,
 to_jsonb(p)->'included' AS included,to_jsonb(p)->'invitation_round' AS invitation_round,
 to_jsonb(p)->'accepted_round' AS accepted_round,to_jsonb(p)->'historical_organization_id' AS historical_organization_id,
 to_jsonb(p)->'historical_organization_name' AS historical_organization_name,
 to_jsonb(p)->'historical_target_unresolved' AS unresolved,to_jsonb(p)->'cleaned_at' AS cleaned_at
FROM campaign_participants p LEFT JOIN assessments a ON a.campaign_participant_id=p.id ORDER BY p.campaign_id,p.id;
-- After V72, separately inventory campaign_review_operations/campaign_file_cleanup statuses
-- for recovery and stop CampaignDeadlineCleanup/CampaignFileCleanupWorker during cutover.
-- Plan 06 optional E3 inventory, compatible with pre-V73 deployments. psql executes only
-- present-table queries; never export ciphertext, hashes, passwords or runtime keys.
SELECT 'SELECT status,origin,count(*) FROM member_import_batches GROUP BY status,origin ORDER BY status,origin'
WHERE to_regclass('member_import_batches') IS NOT NULL
\gexec
SELECT 'SELECT id,origin,organization_id,initiator_id,consent_actor_id,revision,status,previous_batch_id FROM member_import_batches ORDER BY created_at,id'
WHERE to_regclass('member_import_batches') IS NOT NULL
\gexec
SELECT 'SELECT status,key_id,count(*),min(expires_at),max(attempts) FROM member_import_deliveries GROUP BY status,key_id ORDER BY status,key_id'
WHERE to_regclass('member_import_deliveries') IS NOT NULL
\gexec
-- Stop ImportDeliveryWorker alongside both campaign workers during cutover/restore.
ROLLBACK;
