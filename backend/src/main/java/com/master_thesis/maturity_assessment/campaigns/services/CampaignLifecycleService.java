package com.master_thesis.maturity_assessment.campaigns.services;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.master_thesis.maturity_assessment.assessments.models.*;
import com.master_thesis.maturity_assessment.assessments.shared.*;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.campaigns.models.*;
import com.master_thesis.maturity_assessment.campaigns.repository.*;
import com.master_thesis.maturity_assessment.config.CodedResponseStatusException;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.*;
import java.util.*;

/** Reviewed operations serialize with every respondent/reviewer writer on the campaign lock. */
@Service @RequiredArgsConstructor @Transactional
public class CampaignLifecycleService {
    private final CampaignMutationGuard guard;
    private final CampaignRepository campaigns;
    private final CampaignParticipantRepository targets;
    private final CampaignAssignmentService assignments;
    private final CampaignService reports;
    private final PracticeSessionRepository sessions;
    private final EntityManager entities;
    private final JdbcTemplate db;
    private final ObjectMapper json;
    public record Revision(Long revision) {}
    public record Target(Long assignmentId, Long organizationId, String organizationName, Long assessmentId,
                         String assessmentStatus, boolean unresolved, long fileCount, List<String> blockers) {}
    public record Preview(UUID previewId,String impactDigest,long revision,List<Target> targets,Instant expiresAt) {}
    public record Finalize(Long revision,String impactDigest,Map<Long,String> incompleteDispositions,UUID operationKey) {}
    public record Cleanup(UUID previewId,String impactDigest,UUID operationKey) {}
    public record Outcome(UUID operationId,String action,int assessmentCount,int fileCount) {}
    private static final Set<String> CHILDREN=Set.of("assessment_logs","question_evaluations","dimension_results","evidence",
        "assessment_collaboration_grants","assessment_module_assignments","assessment_practice_sessions","assessment_module_contributors","assessment_module_contribution_gaps");

    public com.master_thesis.maturity_assessment.campaigns.dto.CampaignDetailResponse remove(Long id,Long targetId,User actor,Revision request) {
        Campaign c=guard.lock(id,actor);CampaignPolicy.requireMutable(c);CampaignMutationGuard.revision(c,request==null?null:request.revision());
        CampaignParticipant p=targets.findById(targetId).filter(t->t.getCampaign().getId().equals(id)).orElseThrow(()->new com.master_thesis.maturity_assessment.config.ResourceNotFoundException("Assignment not found"));
        entities.refresh(p);
        if(p.isIncluded()) {
            p.setIncluded(false);p.setRemovedAt(Instant.now());p.setRemovedByUserIdSnapshot(actor.getId());p.setRemovedByNameSnapshot(actor.getName());
            if(p.getAssessment()!=null)sessions.findByAssessmentId(p.getAssessment().getId()).forEach(PracticeSession::close);
            assignments.record(p,"REMOVED",actor);targets.flush();entities.refresh(c);
        }
        return reports.getCampaign(id,actor);
    }
    public Preview preview(Long id,User actor,boolean cleanup) {
        Campaign c=guard.lock(id,actor);requireOperation(c,cleanup);
        ObjectNode impact=impact(c,actor,cleanup);UUID previewId=UUID.randomUUID();Instant expires=Instant.now().plusSeconds(600);String digest=digest(impact);
        db.update("INSERT INTO campaign_review_operations(id,campaign_id_snapshot,actor_user_id_snapshot,action,impact_digest,impact,expires_at) VALUES(?,?,?,?,?,?::jsonb,?)",
            previewId,id,actor.getId(),cleanup?"CLEANUP":"FINALIZE",digest,impact.toString(),java.sql.Timestamp.from(expires));
        List<Target> rows=json.convertValue(impact.path("targets"),new com.fasterxml.jackson.core.type.TypeReference<List<Target>>(){});
        return new Preview(previewId,digest,c.getManagementRevision(),rows,expires);
    }
    public Outcome finalizeCampaign(Long id,User actor,Finalize request) {
        Campaign c=guard.lock(id,actor);
        if(request==null || request.operationKey()==null)throw invalid("An operation key is required.");
        Outcome replay=replay(id,actor,"FINALIZE",request.operationKey(),request);if(replay!=null)return replay;
        requireOperation(c,false);CampaignMutationGuard.revision(c,request.revision());
        var review=review(id,actor,"FINALIZE",null,request.impactDigest());
        ObjectNode impact=impact(c,actor,false);if(!digest(impact).equals(request.impactDigest()))throw stale();
        Map<Long,String> dispositions=request.incompleteDispositions()==null?Map.of():request.incompleteDispositions();
        Set<Long> expected=new HashSet<>();
        for(JsonNode row:impact.path("targets"))if(row.path("unresolved").asBoolean())expected.add(row.path("assignmentId").asLong());
        if(!dispositions.keySet().equals(expected) || dispositions.values().stream().anyMatch(d->!Set.of("INCOMPLETE","UNAVAILABLE").contains(Objects.toString(d,""))))
            throw invalid("Review an incomplete or unavailable disposition for every unfinished assessment.");
        ObjectNode frozen=reports.snapshot(id,actor);
        // Snapshots contain safe administrative summaries only.
        for(JsonNode row:frozen.path("detail").path("participants"))((ObjectNode)row).remove("email");
        for(JsonNode row:frozen.path("results").path("participants"))((ObjectNode)row).remove("email");
        frozen.put("recordedAt",Instant.now().toString());frozen.set("roster",impact.path("targets"));frozen.set("dispositions",json.valueToTree(dispositions));
        c.setFrozenSummary(frozen);c.setFinalizedAt(Instant.now());c.setFinalizerUserIdSnapshot(actor.getId());c.setFinalizerNameSnapshot(actor.getName());
        for(var target:targets.findWithAssessmentByCampaignId(id))if(target.getAssessment()!=null)sessions.findByAssessmentId(target.getAssessment().getId()).forEach(PracticeSession::close);
        campaigns.flush();Outcome result=new Outcome(review,"FINALIZE",expected.size(),0);complete(review,request.operationKey(),request,result);return result;
    }
    public Outcome cleanup(Long id,User actor,Cleanup request) {
        Campaign c=guard.lock(id,actor);
        if(request==null || request.previewId()==null || request.operationKey()==null)throw invalid("A reviewed cleanup is required.");
        Outcome replay=replay(id,actor,"CLEANUP",request.operationKey(),request);if(replay!=null)return replay;
        requireOperation(c,true);UUID review=review(id,actor,"CLEANUP",request.previewId(),request.impactDigest());
        ObjectNode impact=impact(c,actor,true);if(!digest(impact).equals(request.impactDigest()))throw stale();
        int deleted=0,files=0;
        for(JsonNode row:impact.path("targets")) {
            if(!row.path("blockers").isEmpty() || row.path("assessmentId").isNull())continue;
            long assessmentId=row.path("assessmentId").asLong();
            List<String> paths=db.queryForList("SELECT DISTINCT file_path FROM evidence WHERE assessment_id=? AND file_path IS NOT NULL AND file_path<>'external-url'",String.class,assessmentId);
            for(String path:paths) {
                db.update("INSERT INTO campaign_file_cleanup(operation_id,file_path) VALUES(?,?) ON CONFLICT DO NOTHING",review,path);files++;
            }
            // Every known dependent row is removed in this transaction; unknown references block preview.
            db.update("DELETE FROM evidence_question_references WHERE evidence_id IN(SELECT id FROM evidence WHERE assessment_id=?)",assessmentId);
            for(String table:CHILDREN)db.update("DELETE FROM "+table+" WHERE assessment_id=?",assessmentId);
            db.update("DELETE FROM assessments WHERE id=? AND campaign_id=?",assessmentId,id);
            db.update("UPDATE campaign_participants SET cleaned_at=now() WHERE id=? AND NOT included",row.path("assignmentId").asLong());deleted++;
        }
        Outcome result=new Outcome(review,"CLEANUP",deleted,files);complete(review,request.operationKey(),request,result);
        entities.clear();return result;
    }
    private void requireOperation(Campaign c,boolean cleanup) {
        if(c.getKind()==CampaignKind.LEGACY_ARCHIVE)throw CampaignMutationGuard.error("LEGACY_CAMPAIGN_READ_ONLY","Archives are read-only.");
        if(cleanup) {if(c.getFinalizedAt()==null)throw CampaignMutationGuard.error("CAMPAIGN_NOT_FINALIZED","Finalize before reviewing cleanup.");}
        else CampaignPolicy.requireMutable(c);
    }
    private ObjectNode impact(Campaign c,User actor,boolean cleanup) {
        var result=json.createObjectNode();result.put("revision",c.getManagementRevision());
        List<Target> rows=new ArrayList<>();
        for(var p:targets.findWithAssessmentByCampaignId(c.getId())) {
            entities.refresh(p);Assessment a=p.getAssessment();if(a!=null)entities.refresh(a);
            if(cleanup?p.isIncluded():!p.isIncluded())continue;
            List<String> blockers=new ArrayList<>();long fileCount=0;
            if(a!=null && cleanup) {
                if(a.getStatus()==AssessmentStatus.PENDING_REVIEW || a.getStatus()==AssessmentStatus.CHANGES_REQUESTED || db.queryForObject("SELECT count(*) FROM question_evaluations WHERE assessment_id=? AND validation_status='FLAGGED'",Long.class,a.getId())>0)blockers.add("UNRESOLVED_REVIEW");
                fileCount=db.queryForObject("SELECT count(DISTINCT file_path) FROM evidence WHERE assessment_id=? AND file_path IS NOT NULL AND file_path<>'external-url'",Long.class,a.getId());
                if(db.queryForObject("SELECT count(*) FROM evidence e WHERE e.assessment_id=? AND e.file_path IS NOT NULL AND EXISTS(SELECT 1 FROM evidence other WHERE other.file_path=e.file_path AND other.assessment_id<>e.assessment_id)",Long.class,a.getId())>0)blockers.add("RETAINED_FILE_REFERENCE");
                for(var fk:db.queryForList("SELECT t.relname AS tbl,att.attname AS col FROM pg_constraint k JOIN pg_class t ON t.oid=k.conrelid JOIN pg_attribute att ON att.attrelid=k.conrelid AND att.attnum=k.conkey[1] WHERE k.contype='f' AND k.confrelid='evidence'::regclass")) {
                    String table=(String)fk.get("tbl"),column=(String)fk.get("col");
                    if(!"evidence_question_references".equals(table) && db.queryForObject("SELECT count(*) FROM \""+table+"\" WHERE \""+column+"\" IN(SELECT id FROM evidence WHERE assessment_id=?)",Long.class,a.getId())>0)blockers.add("RETAINED_EVIDENCE_REFERENCE:"+table);
                }
                for(var fk:db.queryForList("SELECT t.relname AS tbl,att.attname AS col FROM pg_constraint k JOIN pg_class t ON t.oid=k.conrelid JOIN pg_attribute att ON att.attrelid=k.conrelid AND att.attnum=k.conkey[1] WHERE k.contype='f' AND k.confrelid='assessments'::regclass")) {
                    String table=(String)fk.get("tbl"),column=(String)fk.get("col");
                    if(!CHILDREN.contains(table) && db.queryForObject("SELECT count(*) FROM \""+table+"\" WHERE \""+column+"\"=?",Long.class,a.getId())>0)blockers.add("RETAINED_REFERENCE:"+table);
                }
            }
            rows.add(new Target(p.getId(),p.getOrganization()==null?p.getHistoricalOrganizationId():p.getOrganization().getId(),p.getOrganization()==null?p.getHistoricalOrganizationName():p.getOrganization().getName(),
                a==null?null:a.getId(),a==null?null:a.getStatus().name(),!cleanup && CampaignReportScope.accepted(p) && a!=null && a.getStatus()!=AssessmentStatus.COMPLETED,fileCount,blockers));
        }
        result.set("targets",json.valueToTree(rows));
        // Bind review to all retained result/source revisions, including reviewer work that does not change management revision.
        result.put("sourceDigest",db.queryForObject("""
            SELECT md5(coalesce(string_agg(to_jsonb(a)::text,'|' ORDER BY a.id),'')) FROM assessments a WHERE a.campaign_id=?
            """,String.class,c.getId()));
        var sources=json.createArrayNode();
        for(String table:List.of("question_evaluations","dimension_results","evidence","assessment_logs"))sources.add(db.queryForObject("SELECT md5(coalesce(string_agg(to_jsonb(r)::text,'|' ORDER BY r.id),'')) FROM "+table+" r JOIN assessments a ON a.id=r.assessment_id WHERE a.campaign_id=?",String.class,c.getId()));
        result.set("contentDigests",sources);return result;
    }
    private UUID review(Long campaign,User actor,String action,UUID preview,String digest) {
        var rows=db.queryForList("SELECT id,expires_at FROM campaign_review_operations WHERE campaign_id_snapshot=? AND actor_user_id_snapshot=? AND action=? AND impact_digest=? AND completed_at IS NULL AND (?::uuid IS NULL OR id=?::uuid) ORDER BY created_at DESC LIMIT 1",campaign,actor.getId(),action,digest,preview,preview);
        if(rows.isEmpty() || !((java.sql.Timestamp)rows.getFirst().get("expires_at")).toInstant().isAfter(Instant.now()))throw stale();return (UUID)rows.getFirst().get("id");
    }
    private Outcome replay(Long campaign,User actor,String action,UUID key,Object request) {
        var rows=db.queryForList("SELECT campaign_id_snapshot,action,request_digest,result FROM campaign_review_operations WHERE actor_user_id_snapshot=? AND operation_key=?",actor.getId(),key);
        if(rows.isEmpty())return null;var row=rows.getFirst();
        if(!Objects.equals(((Number)row.get("campaign_id_snapshot")).longValue(),campaign) || !action.equals(row.get("action")) || !digest(json.valueToTree(request)).equals(row.get("request_digest")))throw CampaignMutationGuard.error("OPERATION_KEY_CONFLICT","This operation key belongs to a different request.");
        try{return json.readValue(row.get("result").toString(),Outcome.class);}catch(Exception e){throw new IllegalStateException(e);}
    }
    private void complete(UUID review,UUID key,Object request,Outcome result) {db.update("UPDATE campaign_review_operations SET operation_key=?,request_digest=?,completed_at=now(),result=?::jsonb WHERE id=?",key,digest(json.valueToTree(request)),json.valueToTree(result).toString(),review);}
    private String digest(JsonNode value) {try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.toString().getBytes(StandardCharsets.UTF_8)));}catch(Exception e){throw new IllegalStateException(e);}}
    private CodedResponseStatusException stale(){return CampaignMutationGuard.error("CAMPAIGN_STALE","Review the updated campaign before confirming.");}
    private CodedResponseStatusException invalid(String message){return new CodedResponseStatusException(HttpStatus.BAD_REQUEST,"INVALID_CAMPAIGN_REVIEW",message);}
}
