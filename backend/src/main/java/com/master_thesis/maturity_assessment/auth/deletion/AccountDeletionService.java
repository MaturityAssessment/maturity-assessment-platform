package com.master_thesis.maturity_assessment.auth.deletion;

import com.master_thesis.maturity_assessment.auth.services.AccountIdentityLock;
import com.master_thesis.maturity_assessment.campaigns.services.CampaignManagerTransfer;
import com.master_thesis.maturity_assessment.config.CodedResponseStatusException;
import com.master_thesis.maturity_assessment.organizations.OrganizationClosureParticipant;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.*;
import static com.master_thesis.maturity_assessment.auth.deletion.AccountDeletionContracts.*;

@Service @RequiredArgsConstructor
public class AccountDeletionService {
    private final AccountIdentityLock identities;
    private final JdbcTemplate db;
    private final AccountDeletionOperationRepository operations;
    private final CampaignManagerTransfer managers;
    private final List<OrganizationClosureParticipant> closureParticipants;
    private final EntityManager entities;
    private final java.time.Clock accountDeletionClock;
    private record Impact(Account target, Organization organization, boolean closes, List<Account> accounts,
        List<Campaign> campaigns, Retained retained, List<Blocker> blockers, String digest, String accountIds, String assessmentIds) {}

    @Transactional
    public Preview preview(long targetId,long actorId) {
        identities.rejection();
        var actor=authority(actorId);
        Impact impact=impact(targetId,actorId);
        lock(impact,List.of(),actorId);
        impact=impact(targetId,actorId);
        Preview p=new Preview(UUID.randomUUID(),Instant.now(accountDeletionClock).plusSeconds(600),impact.digest(),impact.target(),impact.closes(),
            impact.organization(),impact.accounts(),impact.retained(),impact.campaigns(),impact.blockers());
        operations.save(p,actorId,(String)actor.get("name"),(String)actor.get("email"));
        return p;
    }

    @Transactional
    public List<Candidate> candidates(long targetId,long actorId,String search) {
        identities.invitations(); authority(actorId);
        Impact impact=impact(targetId,actorId);
        String query=Objects.toString(search,"").trim().toLowerCase(Locale.ROOT);
        if(query.length()>255) throw error(HttpStatus.BAD_REQUEST,"BAD_REQUEST","Search is too long.");
        // Literal substring search; no wildcard interpretation. Limited directory is already platform-admin visible.
        return db.query("""
            SELECT u.id,u.name,u.email,o.name FROM users u JOIN organizations o ON o.id=u.organization_id
            WHERE u.role IN ('CURATOR','ADMIN') AND u.approval_status='APPROVED' AND u.organization_access='ACTIVE' AND NOT u.password_change_required
              AND NOT u.profile_completion_required AND o.closed_at IS NULL
              AND (u.temporary_password_expires_at IS NULL OR u.temporary_password_expires_at>now())
              AND u.id NOT IN (%s) AND strpos(lower(coalesce(u.name,'')||' '||u.email||' '||o.name),?)>0
            ORDER BY u.id LIMIT 50
            """.formatted(impact.accountIds()),(r,n)->new Candidate(r.getLong(1),r.getString(2),r.getString(3),r.getString(4)),query);
    }

    @Transactional
    public Outcome delete(long targetId,long actorId,Delete request) {
        identities.rejection(); authority(actorId);
        if(request==null || request.previewId()==null || request.operationKey()==null || request.replacements()==null)
            throw error(HttpStatus.BAD_REQUEST,"BAD_REQUEST","A reviewed deletion request is required.");
        String requestDigest=hash(List.of(targetId,request));
        var replay=operations.replay(actorId,request.operationKey());
        if(replay.isPresent()) {
            var old=replay.get();
            if(!requestDigest.equals(old.requestDigest())) throw conflict("OPERATION_KEY_CONFLICT");
            if(old.outcome()!=null)return old.outcome();
            throw conflict("DELETION_PREVIEW_STALE");
        }
        var stored=operations.find(request.previewId()).orElseThrow(()->conflict("DELETION_PREVIEW_STALE"));
        Preview preview=stored.preview();
        if(stored.actorId()!=actorId || preview.target().userId()!=targetId || !stored.status().equals("PREVIEW")
            || !preview.expiresAt().isAfter(Instant.now(accountDeletionClock)) || !preview.impactDigest().equals(request.impactDigest()))
            throw conflict("DELETION_PREVIEW_STALE");
        Impact observed;
        try {observed=impact(targetId,actorId);}catch(CodedResponseStatusException e){if(e.getStatusCode().value()==404)throw conflict("DELETION_PREVIEW_STALE");throw e;}
        lock(observed,request.replacements(),actorId);
        authority(actorId);
        Impact current=impact(targetId,actorId);
        if(!current.digest().equals(preview.impactDigest()))throw conflict("DELETION_PREVIEW_STALE");
        if(!current.blockers().isEmpty())throw conflict(current.blockers().getFirst().code());
        if(current.closes()&&!request.confirmOrganizationClosure())throw conflict("ORGANIZATION_CLOSURE_CONFIRMATION_REQUIRED");
        Map<Long,Long> replacements=new TreeMap<>();
        for(Replacement r:request.replacements()) {
            if(r==null||r.campaignId()==null||r.managerUserId()==null||replacements.put(r.campaignId(),r.managerUserId())!=null)
                throw new DeletionReplacementException(current.campaigns().stream().map(Campaign::campaignId).toList());
        }
        Set<Long> deleted=new TreeSet<>(current.accounts().stream().map(Account::userId).toList());
        if(!replacements.keySet().equals(new TreeSet<>(current.campaigns().stream().map(Campaign::campaignId).toList())))
            throw new DeletionReplacementException(current.campaigns().stream().map(Campaign::campaignId).toList());
        var invalid=replacements.entrySet().stream().filter(e->deleted.contains(e.getValue())||!managers.eligible(e.getValue())).map(Map.Entry::getKey).toList();
        if(!invalid.isEmpty())throw new DeletionReplacementException(invalid);
        operations.executing(preview,request,requestDigest);
        for(Campaign c:current.campaigns())managers.transfer(c.campaignId(),c.currentManagerId(),replacements.get(c.campaignId()),actorId,preview.previewId());
        String ids=current.accountIds(), assessments=current.assessmentIds(); long org=current.organization().id();
        // Increment collaboration revisions for every access-affecting removal and close affected leases atomically.
        db.update("UPDATE assessments SET collaboration_revision=collaboration_revision+1 WHERE id IN ("+assessments+")");
        db.update("UPDATE assessment_practice_sessions SET editor_id=NULL,token=NULL,expires_at=NULL,revision=revision+1 WHERE assessment_id IN ("+assessments+") OR editor_id IN ("+ids+")");
        db.update("DELETE FROM assessment_module_assignments WHERE user_id IN ("+ids+")");
        String personal="(organization_id IS NULL AND (recipient_user_id IN ("+ids+") OR accepted_by IN ("+ids+") OR (recipient_user_id IS NULL AND lower(btrim(email)) IN (SELECT lower(btrim(email)) FROM users WHERE id IN ("+ids+")))))";
        String closedGrant=current.closes()?" OR organization_id="+org+" OR assessment_id IN (SELECT id FROM assessments WHERE assessed_organization_id="+org+")":"";
        db.update("UPDATE assessment_collaboration_grants SET status='REVOKED' WHERE status IN ('PENDING','ACCEPTED') AND ("+personal+closedGrant+")");
        String closedInvite=current.closes()?" OR organization_id="+org:"";
        db.update("UPDATE organization_invitations SET status='REVOKED',resolved_at=now() WHERE status='PENDING' AND (recipient_user_id IN ("+ids+") OR (recipient_user_id IS NULL AND lower(btrim(email)) IN (SELECT lower(btrim(email)) FROM users WHERE id IN ("+ids+")))"+closedInvite+")");
        db.update("UPDATE campaign_participants SET invitation_status='REVOKED',resolved_at=now() WHERE campaign_id IN (SELECT id FROM campaigns WHERE kind='ORGANIZATION') AND organization_id IS NULL AND invitation_status='PENDING' AND (user_id IN ("+ids+") OR (user_id IS NULL AND lower(btrim(email)) IN (SELECT lower(btrim(email)) FROM users WHERE id IN ("+ids+"))))");
        db.update("DELETE FROM refresh_tokens WHERE user_id IN ("+ids+")");
        for(var participant:closureParticipants)participant.deleteAccounts(Collections.unmodifiableSet(deleted),preview.previewId());
        if(current.closes()) {
            db.update("UPDATE organizations SET closed_at=now(),closed_by_user_id_snapshot=?,closure_operation_id=? WHERE id=?",actorId,preview.previewId(),org);
            for(var participant:closureParticipants)participant.closeOrganization(org,Collections.unmodifiableSet(deleted),preview.previewId());
        }
        // Attribution snapshots are already immutable. Explicit detachment also supports Hibernate-created test schemas.
        db.update("UPDATE assessments SET user_id=NULL WHERE user_id IN ("+ids+")");
        db.update("UPDATE evidence SET uploaded_by_user_id=NULL WHERE uploaded_by_user_id IN ("+ids+")");
        db.update("UPDATE maturity_models SET created_by_user_id=NULL WHERE created_by_user_id IN ("+ids+")");
        // Campaign acceptors use ON DELETE SET NULL after the row is gone: its identity trigger forbids early detachment.
        db.update("DELETE FROM users WHERE id IN ("+ids+")");
        Outcome outcome=new Outcome(preview.previewId(),deleted.size(),current.closes());
        operations.complete(outcome); entities.clear(); return outcome;
    }

    private Map<String,Object> authority(long actorId) {
        var rows=db.queryForList("SELECT u.* FROM users u JOIN organizations o ON o.id=u.organization_id WHERE u.id=? AND u.role='ADMIN' AND u.approval_status='APPROVED' AND u.organization_access='ACTIVE' AND NOT u.password_change_required AND NOT u.profile_completion_required AND (u.temporary_password_expires_at IS NULL OR u.temporary_password_expires_at>now()) AND o.closed_at IS NULL",actorId);
        if(rows.isEmpty())throw error(HttpStatus.FORBIDDEN,"ACTION_NOT_ALLOWED","Current platform administrator access is required.");
        return rows.getFirst();
    }
    private Impact impact(long targetId,long actorId) {
        var targetRows=db.queryForList("SELECT u.*,o.name AS organization_label,o.closed_at FROM users u JOIN organizations o ON o.id=u.organization_id WHERE u.id=?",targetId);
        if(targetRows.isEmpty())throw error(HttpStatus.NOT_FOUND,"USER_NOT_FOUND","User not found.");
        var target=targetRows.getFirst(); long org=((Number)target.get("organization_id")).longValue();
        var members=db.queryForList("SELECT id,name,email,approval_status,organization_access,organization_administrator,password_change_required,profile_completion_required,role FROM users WHERE organization_id=? ORDER BY id",org);
        boolean active=activeAdministrator(target);
        boolean closes=active&&members.stream().filter(this::activeAdministrator).count()==1;
        List<Account> accounts=(closes?members:List.of(target)).stream().map(this::account).toList();
        String ids=ids(accounts.stream().map(Account::userId).toList());
        String assessmentQuery="SELECT DISTINCT a.id FROM assessments a WHERE a.assessed_organization_id="+org+
            " OR a.user_id IN ("+ids+") OR a.id IN (SELECT assessment_id FROM evidence WHERE uploaded_by_user_id IN ("+ids+"))"+
            " OR a.id IN (SELECT assessment_id FROM assessment_module_assignments WHERE user_id IN ("+ids+"))"+
            " OR a.id IN (SELECT assessment_id FROM assessment_practice_sessions WHERE editor_id IN ("+ids+"))"+
            " OR a.id IN (SELECT assessment_id FROM assessment_collaboration_grants WHERE recipient_user_id IN ("+ids+") OR accepted_by IN ("+ids+")"+(closes?" OR organization_id="+org:"")+")";
        String assessments=ids(db.queryForList(assessmentQuery,Long.class));
        var campaigns=db.queryForList("SELECT id,name,created_by_user_id,management_revision FROM campaigns WHERE created_by_user_id IN ("+ids+") ORDER BY id");
        List<Campaign> required=campaigns.stream().map(c->new Campaign(((Number)c.get("id")).longValue(),(String)c.get("name"),((Number)c.get("created_by_user_id")).longValue())).toList();
        Retained retained=new Retained(count("assessments","id IN ("+assessments+")"),count("evidence","assessment_id IN ("+assessments+")"),count("assessments","id IN ("+assessments+") AND campaign_id IS NOT NULL AND status='COMPLETED'"));
        List<Blocker> blockers=accounts.stream().anyMatch(a->a.userId()==actorId)?List.of(new Blocker("DELETION_SELF_FORBIDDEN","deletion.selfBlocked")):List.of();
        var saved=db.queryForList("SELECT id,metadata_revision,collaboration_revision,status FROM assessments WHERE id IN ("+assessments+") ORDER BY id");
        var revisions=db.queryForList("SELECT id,revision FROM assessment_practice_sessions WHERE assessment_id IN ("+assessments+") ORDER BY id");
        String digest=hash(List.of(org,targetId,target.get("organization_label"),Objects.toString(target.get("closed_at"),""),members,closes,accounts,campaigns,retained,saved,revisions));
        return new Impact(account(target),new Organization(org,(String)target.get("organization_label")),closes,accounts,required,retained,blockers,digest,ids,assessments);
    }
    private boolean activeAdministrator(Map<String,Object> u) {
        return Boolean.TRUE.equals(u.get("organization_administrator"))&&"ACTIVE".equals(u.get("organization_access"))&&"APPROVED".equals(u.get("approval_status"));
    }
    private Account account(Map<String,Object> row) {return new Account(((Number)row.get("id")).longValue(),(String)row.get("name"),(String)row.get("email"),(String)row.get("approval_status"));}
    private void lock(Impact impact,List<Replacement> replacements,long actorId) {
        String userIds=ids(java.util.stream.Stream.concat(java.util.stream.Stream.concat(impact.accounts().stream().map(Account::userId),java.util.stream.Stream.of(actorId)),replacements.stream().filter(Objects::nonNull).map(Replacement::managerUserId).filter(Objects::nonNull)).toList());
        db.queryForList("SELECT id FROM organizations WHERE id IN (SELECT u.organization_id FROM users u JOIN campaigns c ON c.created_by_user_id=u.id WHERE c.id IN (SELECT campaign_id FROM campaign_participants WHERE user_id IN ("+impact.accountIds()+"))) OR id="+impact.organization().id()+" OR id IN (SELECT organization_id FROM users WHERE id IN ("+userIds+")) OR id IN (SELECT assessed_organization_id FROM assessments WHERE id IN ("+impact.assessmentIds()+")) ORDER BY id FOR UPDATE");
        db.queryForList("SELECT id FROM campaigns WHERE id IN (SELECT campaign_id FROM campaign_participants WHERE user_id IN ("+impact.accountIds()+")) OR created_by_user_id IN ("+impact.accountIds()+") OR id IN (SELECT campaign_id FROM assessments WHERE id IN ("+impact.assessmentIds()+")) ORDER BY id FOR UPDATE");
        db.queryForList("SELECT id FROM campaign_participants WHERE user_id IN ("+impact.accountIds()+") OR campaign_id IN (SELECT id FROM campaigns WHERE created_by_user_id IN ("+impact.accountIds()+")) OR id IN (SELECT campaign_participant_id FROM assessments WHERE id IN ("+impact.assessmentIds()+")) ORDER BY id FOR UPDATE");
        db.queryForList("SELECT id FROM assessments WHERE id IN ("+impact.assessmentIds()+") ORDER BY id FOR UPDATE");
        db.queryForList("SELECT id FROM users WHERE id IN ("+userIds+") ORDER BY id FOR UPDATE");
        db.queryForList("SELECT id FROM assessment_practice_sessions WHERE assessment_id IN ("+impact.assessmentIds()+") OR editor_id IN ("+impact.accountIds()+") ORDER BY id FOR UPDATE");
    }
    private long count(String table,String where){return db.queryForObject("SELECT count(*) FROM "+table+" WHERE "+where,Long.class);}
    private static String ids(Collection<Long> ids){return ids.isEmpty()?"NULL":ids.stream().sorted().distinct().map(String::valueOf).collect(java.util.stream.Collectors.joining(","));}
    private String hash(Object value) {try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(operations.encode(value).getBytes(StandardCharsets.UTF_8)));}catch(Exception e){throw new IllegalStateException(e);}}
    private static CodedResponseStatusException conflict(String code){return error(HttpStatus.CONFLICT,code,"Deletion did not complete. Review the current impact and campaign replacements.");}
    private static CodedResponseStatusException error(HttpStatus status,String code,String message){return new CodedResponseStatusException(status,code,message);}
}
