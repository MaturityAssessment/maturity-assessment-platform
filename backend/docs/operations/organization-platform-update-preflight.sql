-- Read-only V67..V73 inventory. psql -X -v ON_ERROR_STOP=1 -f this-file.sql
-- Select the intended schema via PGOPTIONS/search_path; protect output as account data.
-- No credentials, ciphertext, bearer tokens or operation bodies are exported.
\set ON_ERROR_STOP on
\pset pager off
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT current_database(),current_schema(),current_user,version(),current_setting('transaction_read_only');
SELECT datname,pg_encoding_to_char(encoding) AS encoding,datcollate,datctype,
 encoding=pg_char_to_encoding('UTF8') AS workflow_encoding_supported
FROM pg_database WHERE datname=current_database();
SELECT to_regclass('flyway_schema_history') IS NOT NULL AS has_flyway_history;
SELECT 'SELECT installed_rank,version,description,type,checksum,success FROM flyway_schema_history ORDER BY installed_rank'
WHERE to_regclass('flyway_schema_history') IS NOT NULL
\gexec
-- Missing/failed/drifted history blocks deployment. Run Flyway validate separately
-- with the matching release artifact; catalog presence alone cannot prove checksums.
WITH required(kind,table_name,object_name,introduced) AS (VALUES
 ('trigger','users','users_fixed_organization',61),
 ('trigger','users','users_retained_rejection',66),
 ('trigger','organization_invitations','organization_invitation_recipient_identity',66),
 ('trigger','assessment_collaboration_grants','collaboration_recipient_identity',66),
 ('trigger','campaigns','campaign_fixed_configuration',64),
 ('trigger','campaign_participants','campaign_assignment_identity',64),
 ('trigger','assessments','campaign_assessment_identity',64),
 ('constraint','organizations','organizations_normalized_name_key',61),
 ('constraint','users','users_normalized_email_key',61),
 ('constraint','users','users_rejection_audit_check',66),
 ('constraint','campaign_participants','campaign_assignment_target',64),
 ('index','organization_invitations','ux_organization_pending_invite',61),
 ('index','assessments','assessments_assessed_organization',62),
 ('index','assessment_logs','idx_assessment_logs_visible',63),
 ('index','campaign_participants','campaign_assignment_organization',64),
 ('index','dimensions','idx_dimensions_element_key',67),
 ('index','modules','idx_modules_element_key',67),
 ('index','practices','idx_practices_element_key',67),
 ('index','questions','idx_questions_element_key',67),
 ('constraint','organizations','organization_closure_complete',68),
 ('constraint','assessments','assessment_live_creator',68),
 ('constraint','evidence','evidence_live_uploader',68),
 ('constraint','campaign_participants','participant_live_acceptor',68),
 ('constraint','assessment_module_assignments','assignment_live_user',68),
 ('trigger','assessments','assessment_creator_snapshot',68),
 ('trigger','evidence','evidence_uploader_snapshot',68),
 ('index','assessments','assessments_direct_org_name',69),
 ('trigger','campaign_participants','campaign_roster_revision',71),
 ('constraint','campaigns','campaign_finalization_complete',72),
 ('constraint','campaigns','campaign_frozen_summary_version',72),
 ('trigger','users','member_import_consent_revocation',73),
 ('trigger','member_import_batches','member_import_batch_history',73),
 ('trigger','member_import_rows','member_import_row_history',73)
)
SELECT r.*,
 CASE kind WHEN 'trigger' THEN EXISTS(SELECT 1 FROM pg_trigger t WHERE t.tgrelid=to_regclass(r.table_name) AND t.tgname=r.object_name AND t.tgenabled IN ('O','A'))
 WHEN 'constraint' THEN EXISTS(SELECT 1 FROM pg_constraint c WHERE c.conrelid=to_regclass(r.table_name) AND c.conname=r.object_name AND c.convalidated)
 WHEN 'index' THEN EXISTS(SELECT 1 FROM pg_index i WHERE i.indexrelid=to_regclass(r.object_name) AND i.indisvalid AND i.indisready) END AS present_and_enabled
FROM required r ORDER BY introduced,kind,table_name,object_name;
-- Review exact definitions, including session all-or-none, FK delete actions,
-- immutable affiliation, generated normalized identities and archive target checks.
SELECT table_name,column_name,is_nullable,is_generated,generation_expression
FROM information_schema.columns WHERE table_schema=current_schema() AND table_name IN
 ('users','organizations','assessments','evidence','campaigns','campaign_participants',
  'assessment_practice_sessions','dimensions','modules','practices','questions') ORDER BY 1,ordinal_position;
SELECT conrelid::regclass AS table_name,conname,convalidated,pg_get_constraintdef(oid) AS definition
FROM pg_constraint WHERE connamespace=current_schema()::regnamespace ORDER BY 1,2;
SELECT tgrelid::regclass AS table_name,tgname,tgenabled,pg_get_triggerdef(oid) AS definition
FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN
 (SELECT oid FROM pg_class WHERE relnamespace=current_schema()::regnamespace) ORDER BY 1,2;
SELECT schemaname,tablename,indexname,indexdef FROM pg_indexes WHERE schemaname=current_schema() ORDER BY 2,3;
SELECT approval_status,organization_access,organization_administrator,count(*) FROM users GROUP BY 1,2,3 ORDER BY 1,2,3;
SELECT id,organization_id,approval_status,organization_access,organization_administrator
FROM users WHERE approval_status<>'APPROVED' OR organization_access<>'ACTIVE' ORDER BY organization_id,id;
SELECT o.id,o.name,to_jsonb(o)->'closed_at' AS closed_at FROM organizations o WHERE NOT EXISTS
 (SELECT 1 FROM users u WHERE u.organization_id=o.id AND u.approval_status='APPROVED'
 AND u.organization_access='ACTIVE' AND u.organization_administrator) ORDER BY o.id;
SELECT u.id,u.organization_id FROM users u LEFT JOIN organizations o ON o.id=u.organization_id WHERE o.id IS NULL;
SELECT lower(btrim(email)) AS normalized_email,count(*) FROM users GROUP BY 1 HAVING count(*)>1;
SELECT lower(btrim(name)) AS normalized_name,count(*) FROM organizations GROUP BY 1 HAVING count(*)>1;
-- Existing DataInitializer still runs legacy backfills even with ddl-auto=validate.
-- Require these counts to be zero on a supported populated baseline; otherwise
-- startup can change retained data outside V68..V73 and needs separate review.
SELECT count(*) FILTER(WHERE approval_status IS NULL) AS null_approval,
 count(*) FILTER(WHERE to_jsonb(u)->>'role'='EVALUATOR') AS deprecated_evaluator_role FROM users u;
SELECT count(*) FILTER(WHERE status IS NULL) AS null_status,
 count(*) FILTER(WHERE to_jsonb(a)->>'updated_at' IS NULL) AS null_updated_at FROM assessments a;
SELECT count(*) FILTER(WHERE version IS NULL) AS null_version FROM maturity_models;
SELECT a.id,a.status,a.maturity_model_id,m.version AS model_version,a.reference_date,a.assessed_organization_id,
 a.user_id,u.organization_id AS creator_organization_id,a.shared,a.campaign_id,
 to_jsonb(a)->'creator_user_id_snapshot' AS creator_snapshot,
 to_jsonb(a)->'creator_organization_id_snapshot' AS creator_organization_snapshot,
 (o.id IS NULL) AS invalid_owner,(m.id IS NULL) AS invalid_model,
 (u.organization_id IS DISTINCT FROM a.assessed_organization_id) AS creator_owner_difference
FROM assessments a LEFT JOIN users u ON u.id=a.user_id LEFT JOIN organizations o ON o.id=a.assessed_organization_id
LEFT JOIN maturity_models m ON m.id=a.maturity_model_id ORDER BY a.id;
SELECT shared,(campaign_id IS NOT NULL) AS campaign,count(*) FROM assessments GROUP BY 1,2;
SELECT assessed_organization_id,lower(btrim(name)) AS normalized_name,array_agg(id ORDER BY id)
FROM assessments WHERE campaign_id IS NULL GROUP BY 1,2 HAVING count(*)>1 OR coalesce(lower(btrim(name)),'')='';
SELECT c.id,c.mode,p.organization_id AS target_organization,a.assessed_organization_id,
 count(*) AS separate_entries,array_agg(a.id ORDER BY a.id) AS assessment_ids
FROM campaigns c JOIN campaign_participants p ON p.campaign_id=c.id LEFT JOIN assessments a ON a.campaign_participant_id=p.id
GROUP BY 1,2,3,4 ORDER BY 1,3,4;
-- Unknown historical recipients stay unknown; never resolve by current email.
SELECT id,campaign_id,email,user_id FROM campaign_participants WHERE organization_id IS NULL AND user_id IS NULL ORDER BY id;
SELECT id,mode,to_jsonb(c)->'kind' AS kind,to_jsonb(c)->'management_revision' AS revision,
 to_jsonb(c)->'finalized_at' AS finalized_at,to_jsonb(c)->'frozen_summary'->'schemaVersion' AS snapshot_version
FROM campaigns c ORDER BY id;
SELECT p.id,p.campaign_id,p.organization_id,a.id AS assessment_id,
 to_jsonb(p)->'included' AS included,to_jsonb(p)->'invitation_round' AS invitation_round,
 to_jsonb(p)->'accepted_round' AS accepted_round,to_jsonb(p)->'historical_organization_id' AS historical_organization_id,
 to_jsonb(p)->'historical_organization_name' AS historical_organization_name,
 to_jsonb(p)->'historical_target_unresolved' AS unresolved,to_jsonb(p)->'cleaned_at' AS cleaned_at
FROM campaign_participants p LEFT JOIN assessments a ON a.campaign_participant_id=p.id ORDER BY p.campaign_id,p.id;
SELECT assessment_id,module_id,array_agg(user_id ORDER BY user_id) AS assignees FROM assessment_module_assignments GROUP BY 1,2 ORDER BY 1,2;
SELECT id,to_jsonb(a)->'module_assignments_enabled' AS assignment_mode,
 to_jsonb(a)->'collaboration_revision' AS collaboration_revision FROM assessments a ORDER BY id;
SELECT ma.assessment_id,ma.module_id,ma.user_id,
 (m.id IS NULL OR d.maturity_model_id IS DISTINCT FROM a.maturity_model_id) AS wrong_model,
 (to_jsonb(m)->>'visible'='false') AS hidden_module,u.approval_status,u.organization_access
FROM assessment_module_assignments ma JOIN assessments a ON a.id=ma.assessment_id
LEFT JOIN modules m ON m.id=ma.module_id LEFT JOIN dimensions d ON d.id=m.dimension_id
LEFT JOIN users u ON u.id=ma.user_id ORDER BY 1,2,3;
-- Include consumed records: consolidation retains the original contribution interval.
SELECT assessment_id,target_type,action,count(*) AS original_events,
 count(consumed_by_id) AS consumed_events,min(occurred_at),max(occurred_at)
FROM assessment_logs WHERE actor_role='RESPONDENT' AND action IN
 ('ANSWER_ADDED','ANSWER_CHANGED','ANSWER_REMOVED','JUSTIFICATION_CHANGED','EVIDENCE_ADDED','EVIDENCE_CHANGED','EVIDENCE_REMOVED')
GROUP BY 1,2,3 ORDER BY 1,2,3;
SELECT id,assessment_id,to_jsonb(s)->'practice_id' AS practice_id,editor_id,expires_at,revision FROM assessment_practice_sessions s ORDER BY id;
SELECT count(*) FILTER(WHERE token IS NOT NULL) AS live_lease_count,
 count(*) FILTER(WHERE (editor_id IS NULL OR token IS NULL OR expires_at IS NULL)
 AND NOT(editor_id IS NULL AND token IS NULL AND expires_at IS NULL)) AS broken_lease_count FROM assessment_practice_sessions;
SELECT status,count(*),count(recipient_user_id) AS bound_recipients FROM organization_invitations GROUP BY status;
SELECT status,count(*),count(recipient_user_id) AS bound_recipients,count(accepted_by) AS accepted_identities
FROM assessment_collaboration_grants GROUP BY status;
SELECT 'assessment_creator' AS attribution,count(*) AS live_rows,
 count(*) FILTER(WHERE to_jsonb(a)->>'creator_user_id_snapshot' IS NOT NULL) AS snapshotted FROM assessments a WHERE user_id IS NOT NULL
UNION ALL SELECT 'evidence_uploader',count(*),count(*) FILTER(WHERE to_jsonb(e)->>'uploader_user_id_snapshot' IS NOT NULL) FROM evidence e WHERE uploaded_by_user_id IS NOT NULL
UNION ALL SELECT 'campaign_creator',count(*),count(*) FILTER(WHERE to_jsonb(c)->>'original_creator_user_id_snapshot' IS NOT NULL) FROM campaigns c
UNION ALL SELECT 'campaign_acceptor',count(*),count(*) FILTER(WHERE to_jsonb(p)->>'acceptor_user_id_snapshot' IS NOT NULL) FROM campaign_participants p WHERE user_id IS NOT NULL;
SELECT count(*) AS evidence_rows,count(DISTINCT file_path) AS distinct_file_paths FROM evidence;
SELECT id,assessment_id,file_path FROM evidence WHERE file_path IS NOT NULL ORDER BY id;
SELECT file_path,count(*) AS references,array_agg(id ORDER BY id) AS evidence_ids,
 array_agg(DISTINCT assessment_id ORDER BY assessment_id) AS assessment_ids
FROM evidence WHERE file_path IS NOT NULL GROUP BY file_path ORDER BY file_path;
-- Before/after core digest excludes only intentional cutover fields; includes identities,
-- lifecycle/dates/version links, responses, scores, profiles and feedback. Keep per-ID rows.
SELECT a.id,md5((to_jsonb(a)-ARRAY['name','shared','module_assignments_enabled','collaboration_revision',
 'creator_user_id_snapshot','creator_name_snapshot','creator_email_snapshot',
 'creator_organization_id_snapshot','creator_organization_name_snapshot'])::text) AS retained_core_digest FROM assessments a ORDER BY id;
SELECT assessment_id,count(*),md5(string_agg(to_jsonb(q)::text,'|' ORDER BY id)) AS content_digest FROM question_evaluations q GROUP BY assessment_id ORDER BY assessment_id;
SELECT assessment_id,count(*),md5(string_agg((to_jsonb(e)-ARRAY['uploader_user_id_snapshot','uploader_name_snapshot','uploader_email_snapshot'])::text,'|' ORDER BY id)) AS evidence_digest FROM evidence e GROUP BY assessment_id ORDER BY assessment_id;
SELECT assessment_id,count(*),md5(string_agg(to_jsonb(l)::text,'|' ORDER BY id)) AS audit_digest FROM assessment_logs l GROUP BY assessment_id ORDER BY assessment_id;
-- Optional expansion storage is queried only when present.
SELECT format('SELECT %L AS retained_table,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,''|'' ORDER BY to_jsonb(t)::text),'''')) AS digest FROM %I t',name,name)
FROM unnest(ARRAY['question_evaluations','dimension_results','assessment_logs','evidence_question_references',
 'assessment_module_contributors','assessment_module_contribution_gaps','campaign_participation_history',
 'campaign_manager_changes','account_deletion_targets','member_import_rows']) name WHERE to_regclass(name) IS NOT NULL
\gexec
SELECT 'SELECT assessment_id_snapshot,previous_name,assigned_name FROM assessment_name_migration_map ORDER BY assessment_id_snapshot'
WHERE to_regclass('assessment_name_migration_map') IS NOT NULL
\gexec
SELECT format('SELECT status,count(*) FROM %I GROUP BY status ORDER BY status',name)
FROM unnest(ARRAY['account_deletion_operations','campaign_file_cleanup']) name WHERE to_regclass(name) IS NOT NULL
\gexec
SELECT 'SELECT action,(completed_at IS NOT NULL) AS completed,count(*) FROM campaign_review_operations GROUP BY action,(completed_at IS NOT NULL)'
WHERE to_regclass('campaign_review_operations') IS NOT NULL
\gexec
SELECT 'SELECT id,operation_id,file_path,status,attempts FROM campaign_file_cleanup ORDER BY id'
WHERE to_regclass('campaign_file_cleanup') IS NOT NULL
\gexec
SELECT 'SELECT id,md5(frozen_summary::text) AS frozen_digest,frozen_summary FROM campaigns ORDER BY id'
WHERE EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='campaigns' AND column_name='frozen_summary')
\gexec
SELECT 'SELECT status,origin,count(*) FROM member_import_batches GROUP BY status,origin ORDER BY status,origin'
WHERE to_regclass('member_import_batches') IS NOT NULL
\gexec
SELECT 'SELECT id,origin,organization_id,initiator_id,consent_actor_id,revision,status,previous_batch_id FROM member_import_batches ORDER BY created_at,id'
WHERE to_regclass('member_import_batches') IS NOT NULL
\gexec
SELECT 'SELECT batch_id,row_number,expected_account_id,result_account_id FROM member_import_rows ORDER BY batch_id,row_number'
WHERE to_regclass('member_import_rows') IS NOT NULL
\gexec
SELECT 'SELECT status,key_id,count(*),min(expires_at),max(attempts) FROM member_import_deliveries GROUP BY status,key_id ORDER BY status,key_id'
WHERE to_regclass('member_import_deliveries') IS NOT NULL
\gexec
SELECT 'SELECT id,batch_id,row_number,account_id,organization_id,credential_version,status,key_id,expires_at,attempts,claimed_at FROM member_import_deliveries ORDER BY id'
WHERE to_regclass('member_import_deliveries') IS NOT NULL
\gexec
-- SQL cannot prove file presence, runtime keys or worker shutdown. Use the companion
-- file inventory/runbook. Stop ImportDeliveryWorker and both campaign workers.
ROLLBACK;
