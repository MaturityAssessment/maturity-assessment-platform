WITH completed AS (SELECT * FROM assessments WHERE is_completed OR status='COMPLETED'),
 selected_models AS (SELECT DISTINCT maturity_model_id AS id FROM completed),
 selected_dimensions AS (SELECT d.* FROM dimensions d JOIN selected_models m ON d.maturity_model_id=m.id),
 selected_modules AS (SELECT m.* FROM modules m JOIN selected_dimensions d ON m.dimension_id=d.id),
 selected_practices AS (SELECT p.* FROM practices p JOIN selected_modules m ON p.module_id=m.id),
 selected_questions AS (SELECT q.* FROM questions q JOIN selected_practices p ON q.practice_id=p.id)
SELECT jsonb_pretty(jsonb_build_object(
 'schemaVersion',1,'capturedAt','2026-12-13','readOnly',true,
 'models',(SELECT jsonb_agg(to_jsonb(m)-'created_by_user_id'-'creator_user_id_snapshot'-'creator_name_snapshot'-'creator_email_snapshot'-'creator_organization_id_snapshot'-'creator_organization_name_snapshot' ORDER BY m.id) FROM maturity_models m JOIN selected_models s ON m.id=s.id),
 'levels',(SELECT jsonb_agg(to_jsonb(l) ORDER BY l.id) FROM maturity_levels l JOIN selected_models s ON l.maturity_model_id=s.id),
 'dimensions',(SELECT jsonb_agg(to_jsonb(d) ORDER BY d.id) FROM selected_dimensions d),
 'mappingRules',(SELECT jsonb_agg(to_jsonb(r) ORDER BY r.id) FROM dimension_mapping_rules r JOIN selected_dimensions d ON r.dimension_id=d.id),
 'modules',(SELECT jsonb_agg(to_jsonb(m) ORDER BY m.id) FROM selected_modules m),
 'practices',(SELECT jsonb_agg(to_jsonb(p) ORDER BY p.id) FROM selected_practices p),
 'questions',(SELECT jsonb_agg(to_jsonb(q) ORDER BY q.id) FROM selected_questions q),
 'assessments',(SELECT jsonb_agg(jsonb_build_object('id',a.id,'maturity_model_id',a.maturity_model_id,'campaign_id',a.campaign_id,'updated_at',a.updated_at,'metadata_revision',a.metadata_revision,'status',a.status,'is_completed',a.is_completed,'reference_date',a.reference_date,'overall_average',a.overall_average,'overall_percentage_score',a.overall_percentage_score,'overall_maturity_level',a.overall_maturity_level,'score_state',a.score_state,'included_count',a.included_count,'coverage',a.coverage,'element_results',a.element_results,'profiling',a.profiling,'target_profile',a.target_profile,'target_profile_comparison',a.target_profile_comparison) ORDER BY a.id) FROM completed a),
 'responses',(SELECT jsonb_agg(jsonb_build_object('assessment_id',q.assessment_id,'response_key',q.response_key,'question_id',q.question_id,'response',q.response,'initial_score',q.initial_score,'choice_index',q.choice_index,'manual_score',q.manual_score,'validation_status',q.validation_status,'respondent_updated',q.respondent_updated,'updated_at',q.updated_at) ORDER BY q.assessment_id,q.response_key) FROM question_evaluations q JOIN completed a ON q.assessment_id=a.id),
 'dimensionResults',(SELECT jsonb_agg(to_jsonb(r) ORDER BY r.assessment_id,r.dimension_id) FROM dimension_results r JOIN completed a ON r.assessment_id=a.id)
));
