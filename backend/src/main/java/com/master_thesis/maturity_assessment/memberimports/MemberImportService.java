package com.master_thesis.maturity_assessment.memberimports;

import com.master_thesis.maturity_assessment.auth.models.*;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.auth.services.*;
import com.master_thesis.maturity_assessment.config.*;
import com.master_thesis.maturity_assessment.organizations.*;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import static com.master_thesis.maturity_assessment.memberimports.ImportContracts.*;

@Service @RequiredArgsConstructor
public class MemberImportService implements OrganizationClosureParticipant {
    private final ImportStore store;
    private final MemberWorkbookParser parser;
    private final AccountIdentityLock identities;
    private final UserRepository users;
    private final OrganizationRepository organizations;
    private final EntityManager entities;
    private final AccountProvisioningService provisioning;
    private final DeliveryCipher cipher;

    @Transactional public byte[] template(User actor){begin(actor,null);requireImporter(current(actor));return parser.template();}

    @Transactional public Batch upload(User actor,MultipartFile file,Long organizationId,String organizationName,UUID previousId) {
        return upload(actor,file,organizationId,organizationName,previousId,null);
    }
    @Transactional public Batch upload(User actor,MultipartFile file,Long organizationId,String organizationName,UUID previousId,String requestedOrigin) {
        begin(actor,organizationId);User current=current(actor);requireImporter(current);
        if(requestedOrigin!=null && !List.of("PLATFORM_ADMIN","ORGANIZATION_ADMIN").contains(requestedOrigin))throw bad("IMPORT_DESTINATION_INVALID");
        boolean platform=requestedOrigin==null?platform(current):requestedOrigin.equals("PLATFORM_ADMIN");
        if(platform)requirePlatform(current);
        else if(!administrator(current,current.getOrganization().getId()))throw forbidden();
        Workbook workbook=parser.parse(file);
        if(!platform) {
            if(organizationName!=null && !organizationName.isBlank() || organizationId!=null && !organizationId.equals(current.getOrganization().getId()))throw forbidden();
            organizationId=current.getOrganization().getId();
        } else if((organizationId!=null)==(organizationName!=null && !organizationName.isBlank()))throw bad("IMPORT_DESTINATION_INVALID");
        if(organizationName!=null)organizationName=organizationName.trim();
        if(organizationName!=null && (organizationName.isBlank() || organizationName.length()>255))throw bad("IMPORT_DESTINATION_INVALID");
        if(organizationId!=null)requireOpen(organizationId);
        Batch previous=null;
        if(previousId!=null) {
            previous=store.get(previousId,true);authorize(current,previous);
            if(!previous.origin().equals(platform?"PLATFORM_ADMIN":"ORGANIZATION_ADMIN") || !Objects.equals(previous.organizationId(),organizationId))throw forbidden();
            if(previous.status().equals("APPLIED"))throw stale(previous);
            cancelPrevious(previous,current.getId());
        }
        UUID id=UUID.randomUUID();String origin=platform?"PLATFORM_ADMIN":"ORGANIZATION_ADMIN";
        Batch preview=new Batch(id,previousId,origin,organizationId,organizationName,current.getId(),current.getName(),previous==null?1:previous.revision()+1,"DRAFT",null,null,null,null,null,Instant.now(),workbook.errors(),workbook.rows());
        preview=validate(preview);
        store.insert(id,previousId,origin,organizationId,organizationName,current.getId(),current.getName(),preview.revision(),workbook.digest(),preview.errors(),preview.rows());
        return store.get(id,false);
    }

    @Transactional public Batch get(User actor,UUID id) {
        identities.invitations();User current=current(actor);Batch b=store.get(id,false);authorize(current,b);return b;
    }
    @Transactional public List<Batch> list(User actor,String status,boolean adminRoute) {
        return list(actor,status,adminRoute,0);
    }
    @Transactional public List<Batch> list(User actor,String status,boolean adminRoute,int offset) {
        return list(actor,status,adminRoute,offset,null);
    }
    @Transactional public List<Batch> list(User actor,String status,boolean adminRoute,int offset,String origin) {
        identities.invitations();User current=current(actor);requireImporter(current);if(adminRoute)requirePlatform(current);
        if(offset<0)throw bad("BAD_REQUEST");
        if(status!=null && !List.of("DRAFT","SUBMITTED","APPLIED","REJECTED","CANCELLED").contains(status))throw bad("IMPORT_STATUS_INVALID");
        if(origin!=null && !List.of("PLATFORM_ADMIN","ORGANIZATION_ADMIN").contains(origin))throw bad("IMPORT_DESTINATION_INVALID");
        String sql="SELECT id FROM member_import_batches WHERE (?::text IS NULL OR status=?) AND (?::text IS NULL OR origin=?)";
        List<UUID> ids=platform(current)?store.jdbc().queryForList(sql+" ORDER BY created_at DESC,id DESC LIMIT 100 OFFSET ?",UUID.class,status,status,origin,origin,offset):
            store.jdbc().queryForList(sql+" AND organization_id=? ORDER BY created_at DESC,id DESC LIMIT 100 OFFSET ?",UUID.class,status,status,origin,origin,current.getOrganization().getId(),offset);
        return ids.stream().map(id->store.get(id,false)).toList();
    }
    @Transactional(readOnly = true) public List<BatchCount> counts(User actor) {
        identities.invitations();requirePlatform(current(actor));
        return store.jdbc().query("SELECT status,origin,count(*) total FROM member_import_batches GROUP BY status,origin ORDER BY status,origin",
                (r,n)->new BatchCount(r.getString("status"),r.getString("origin"),r.getLong("total")));
    }
    @Transactional public Batch submit(User actor,UUID id,Revision request) {
        Batch b=locked(actor,id);User current=current(actor);authorize(current,b);revision(b,request.revision());
        if(!b.origin().equals("ORGANIZATION_ADMIN") || !administrator(current,b.organizationId()) || !b.status().equals("DRAFT"))throw forbidden();
        reviewed(b);requireNew(b);
        store.jdbc().update("UPDATE member_import_batches SET status='SUBMITTED',revision=revision+1,consent_actor_id=?,consent_at=now(),updated_at=now() WHERE id=?",current.getId(),id);
        return store.get(id,false);
    }
    @Transactional public Batch refresh(User actor,UUID id,Revision request) {
        Batch b=locked(actor,id);User current=current(actor);authorize(current,b);revision(b,request.revision());
        if(b.status().equals("APPLIED"))throw stale(b);
        if(b.origin().equals("ORGANIZATION_ADMIN")?!administrator(current,b.organizationId()):!platform(current))throw forbidden();
        if(b.organizationId()!=null)requireOpen(b.organizationId());
        Batch fresh=validate(b);UUID next=UUID.randomUUID();cancelPrevious(b,current.getId());
        String digest=store.jdbc().queryForObject("SELECT source_digest FROM member_import_batches WHERE id=?",String.class,id);
        store.insert(next,id,b.origin(),b.organizationId(),b.organizationId()==null?b.organizationName():null,current.getId(),current.getName(),b.revision()+1,digest,fresh.errors(),fresh.rows());
        return store.get(next,false);
    }
    @Transactional public Batch cancel(User actor,UUID id,Revision request) {
        Batch b=locked(actor,id);User current=current(actor);authorize(current,b);revision(b,request.revision());
        if(!List.of("DRAFT","SUBMITTED").contains(b.status()))throw stale(b);
        cancelPrevious(b,current.getId());return store.get(id,false);
    }
    @Transactional public Batch reject(User actor,UUID id,Reject request) {
        Batch b=locked(actor,id);User current=current(actor);requirePlatform(current);revision(b,request.revision());
        if(!b.status().equals("SUBMITTED"))throw stale(b);
        store.jdbc().update("UPDATE member_import_batches SET status='REJECTED',revision=revision+1,decision_actor_id=?,decision_at=now(),decision_reason=?,updated_at=now() WHERE id=?",current.getId(),request.reason().trim(),id);return store.get(id,false);
    }
    @Transactional public Batch accept(User actor,UUID id,Accept request) {
        Batch b=locked(actor,id);User current=current(actor);requirePlatform(current);
        var replay=store.jdbc().queryForList("SELECT id,decision_actor_id,applied_revision FROM member_import_batches WHERE operation_key=?",request.operationKey());
        if(!replay.isEmpty()) {
            var saved=replay.getFirst();
            if(!saved.get("id").equals(id) || ((Number)saved.get("decision_actor_id")).longValue()!=current.getId() || ((Number)saved.get("applied_revision")).longValue()!=request.revision())throw new CodedResponseStatusException(HttpStatus.CONFLICT,"OPERATION_KEY_CONFLICT","Operation key already used.");
            return b;
        }
        if(b.status().equals("CANCELLED") && "CONSENT_REVOKED".equals(b.decisionReason()))
            throw new CodedResponseStatusException(HttpStatus.CONFLICT,"IMPORT_CONSENT_REQUIRED","A current organization administrator must review and resubmit this list.");
        revision(b,request.revision());
        if(!(b.origin().equals("PLATFORM_ADMIN") && b.status().equals("DRAFT") || b.origin().equals("ORGANIZATION_ADMIN") && b.status().equals("SUBMITTED")))throw stale(b);
        if(b.organizationId()!=null)requireOpen(b.organizationId());
        if(b.origin().equals("ORGANIZATION_ADMIN")) {
            User consent=b.consentActorId()==null?null:users.findById(b.consentActorId()).orElse(null);
            if(consent!=null)entities.refresh(consent);
            if(!administrator(consent,b.organizationId()))throw new CodedResponseStatusException(HttpStatus.CONFLICT,"IMPORT_CONSENT_REQUIRED","A current organization administrator must review and resubmit this list.");
        }
        reviewed(b);requireNew(b);String keyId=cipher.requireActive(); // Before any account or organization insert.
        Organization organization;
        boolean newOrg=b.organizationId()==null;
        if(newOrg) {organization=new Organization();organization.setName(b.organizationName());organization=organizations.saveAndFlush(organization);}
        else {organization=organizations.findById(b.organizationId()).orElseThrow();entities.refresh(organization);}
        boolean active=newOrg || b.origin().equals("ORGANIZATION_ADMIN");
        for(Row row:b.rows()) {
            if(!row.action().equals("CREATE"))continue;
            User account=new User();account.setName(row.name());account.setEmail(row.email());account.setRole(UserRole.USER);account.setApprovalStatus(UserApprovalStatus.APPROVED);
            account.setOrganization(organization);account.setOrganizationAccess(active?OrganizationAccess.ACTIVE:OrganizationAccess.REQUESTED);
            account.setOrganizationAdministrator(newOrg && row.requestedAdmin());account.setImportAdministratorRequested(!active && row.requestedAdmin());account.setMemberImportBatchId(b.id());
            account.setProfileCompletionRequired(true);
            String temporary=provisioning.prepareWelcomeCredentials(account);users.saveAndFlush(account);identities.bindRegistration(account,null);
            store.jdbc().update("UPDATE member_import_rows SET result_account_id=? WHERE batch_id=? AND row_number=?",account.getId(),id,row.rowNumber());
            UUID deliveryId=UUID.randomUUID();String context=deliveryId+":"+account.getId()+":"+account.getPasswordVersion();
            store.jdbc().update("INSERT INTO member_import_deliveries(id,batch_id,row_number,account_id,organization_id,credential_version,expires_at,encrypted_payload,key_id,status) VALUES(?,?,?,?,?,?,?,?,?,'QUEUED')",deliveryId,id,row.rowNumber(),account.getId(),organization.getId(),account.getPasswordVersion(),Timestamp.from(account.getTemporaryPasswordExpiresAt()),cipher.encrypt(temporary,context),keyId);
        }
        store.jdbc().update("UPDATE member_import_batches SET organization_id=?,status='APPLIED',revision=revision+1,decision_actor_id=?,decision_at=now(),operation_key=?,applied_revision=?,updated_at=now() WHERE id=?",organization.getId(),current.getId(),request.operationKey(),request.revision(),id);
        return store.get(id,false);
    }
    @Transactional public Batch retry(User actor,UUID id,Revision request) {
        Batch b=locked(actor,id);requirePlatform(current(actor));revision(b,request.revision());
        if(!b.status().equals("APPLIED"))throw stale(b);
        // Exact identity, version and setup are rechecked again by the worker. Never issue credentials here.
        store.jdbc().update("UPDATE member_import_deliveries SET status='QUEUED',last_error=NULL WHERE batch_id=? AND status='FAILED' AND encrypted_payload IS NOT NULL AND expires_at>now()",id);
        return store.get(id,false);
    }

    private Batch validate(Batch b) {
        Map<String,Long> counts=new HashMap<>();for(Row r:b.rows())counts.merge(r.email(),1L,Long::sum);
        List<Row> rows=new ArrayList<>();
        for(Row r:b.rows()) {
            List<String> errors=new ArrayList<>(r.syntaxErrors());
            if(counts.get(r.email())>1)errors.add("DUPLICATE_EMAIL");
            if(b.origin().equals("ORGANIZATION_ADMIN") && r.requestedAdmin())errors.add("ADMIN_NOMINATION_FORBIDDEN");
            User existing=users.findByEmailIgnoreCase(r.email()).orElse(null);if(existing!=null)entities.refresh(existing);
            if(existing!=null && !Objects.equals(b.organizationId(),existing.getOrganization().getId()))errors.add("OTHER_ORGANIZATION");
            boolean same=existing!=null && Objects.equals(b.organizationId(),existing.getOrganization().getId());
            String state=!same?null:existing.getApprovalStatus()+"/"+existing.getOrganizationAccess()+"/"+existing.isOrganizationAdministrator();
            rows.add(new Row(r.rowNumber(),r.name(),r.email(),r.requestedAdmin(),errors.isEmpty()?(existing==null?"CREATE":"SKIP_EXISTING"):"ERROR",r.syntaxErrors(),errors,same?existing.getId():null,state,null,null,null));
        }
        List<String> errors=new ArrayList<>();if(rows.isEmpty())errors.add("NO_ROWS");
        if(b.organizationId()==null) {
            if(organizations.findByNormalizedName(b.organizationName()).isPresent())errors.add("ORGANIZATION_NAME_EXISTS");
            if(rows.stream().noneMatch(r->r.action().equals("CREATE") && r.requestedAdmin() && r.errors().isEmpty()))errors.add("INITIAL_ADMIN_REQUIRED");
        }
        return new Batch(b.id(),b.previousBatchId(),b.origin(),b.organizationId(),b.organizationName(),b.initiatorId(),b.initiatorName(),b.revision(),b.status(),b.consentActorId(),b.consentAt(),b.decisionActorId(),b.decisionAt(),b.decisionReason(),b.createdAt(),errors,rows);
    }
    private void reviewed(Batch b) {
        Batch now=validate(b);
        if(!now.rows().equals(b.rows()) || !now.errors().equals(b.errors()))throw stale(now);
        if(!now.valid())throw new ImportProblem(HttpStatus.BAD_REQUEST,"IMPORT_VALIDATION_FAILED",now);
    }
    private void requireNew(Batch b){if(b.createCount()==0)throw bad("IMPORT_NO_NEW_MEMBERS");}
    private void revision(Batch b,Long expected){if(expected==null || expected!=b.revision())throw stale(b);}
    private ImportProblem stale(Batch b){return new ImportProblem(HttpStatus.CONFLICT,"IMPORT_STALE",b);}
    private Batch locked(User actor,UUID id) {
        identities.registration();Batch observed=store.get(id,false);begin(actor,observed.organizationId());Batch b=store.get(id,true);
        store.jdbc().queryForList("SELECT id FROM users WHERE id=? OR id=? OR id IN (SELECT expected_account_id FROM member_import_rows WHERE batch_id=?) ORDER BY id FOR UPDATE",actor.getId(),b.consentActorId(),id);
        return b;
    }
    private void begin(User actor,Long destination) {
        identities.registration();
        if(actor==null)throw forbidden();
        Long own=store.jdbc().query("SELECT organization_id FROM users WHERE id=?",(r,n)->r.getLong(1),actor.getId()).stream().findFirst().orElseThrow(MemberImportService::forbidden);
        Set<Long> ids=new TreeSet<>();ids.add(own);if(destination!=null)ids.add(destination);
        for(Long id:ids)store.jdbc().queryForList("SELECT id FROM organizations WHERE id=? FOR UPDATE",id);
    }
    private User current(User actor) {
        if(actor==null)throw forbidden();User current=users.findById(actor.getId()).orElseThrow(MemberImportService::forbidden);entities.refresh(current);entities.refresh(current.getOrganization());
        if(!current.hasOrganizationDataAccess())throw forbidden();return current;
    }
    private boolean platform(User u){return u!=null && u.hasOrganizationDataAccess() && u.getRole()==UserRole.ADMIN;}
    private boolean administrator(User u,Long org){return u!=null && u.hasOrganizationDataAccess() && u.isOrganizationAdministrator() && u.getOrganization().getId().equals(org);}
    private void requireImporter(User u){if(!platform(u) && !administrator(u,u.getOrganization().getId()))throw forbidden();}
    private void requirePlatform(User u){if(!platform(u))throw forbidden();}
    private void authorize(User u,Batch b){if(!platform(u) && !administrator(u,b.organizationId()) && u.getId()!=b.initiatorId())throw new ResourceNotFoundException("IMPORT_NOT_FOUND","Member list not found.");}
    private void requireOpen(Long id){if(store.jdbc().queryForObject("SELECT count(*) FROM organizations WHERE id=? AND closed_at IS NULL",Long.class,id)!=1)throw new CodedResponseStatusException(HttpStatus.CONFLICT,"IMPORT_ORGANIZATION_CLOSED","Destination organization is unavailable.");}
    private void cancelPrevious(Batch b,long actor) {
        if(List.of("DRAFT","SUBMITTED").contains(b.status()))store.jdbc().update("UPDATE member_import_batches SET status='CANCELLED',revision=revision+1,decision_actor_id=?,decision_at=now(),decision_reason='REPLACED_OR_CANCELLED',updated_at=now() WHERE id=?",actor,b.id());
    }
    static CodedResponseStatusException forbidden(){return new CodedResponseStatusException(HttpStatus.FORBIDDEN,"ACTION_NOT_ALLOWED","Current administrator authority is required.");}
    static CodedResponseStatusException bad(String code){return new CodedResponseStatusException(HttpStatus.BAD_REQUEST,code,"Review the member list and destination.");}

    @Override public void deleteAccounts(Set<Long> ids,UUID operationId) {
        for(Long id:new TreeSet<>(ids)) {
            store.jdbc().update("UPDATE member_import_deliveries SET status='CANCELLED',encrypted_payload=NULL,claim_token=NULL,last_error='ACCOUNT_DELETED' WHERE account_id=? AND status IN ('QUEUED','SENDING','FAILED')",id);
            store.jdbc().update("UPDATE member_import_batches SET status='CANCELLED',revision=revision+1,decision_at=now(),decision_reason='INITIATOR_DELETED',updated_at=now() WHERE initiator_id=? AND status IN ('DRAFT','SUBMITTED')",id);
        }
    }
    @Override public void closeOrganization(long id,Set<Long> deleted,UUID operationId) {
        store.jdbc().update("UPDATE member_import_batches SET status='CANCELLED',revision=revision+1,decision_at=now(),decision_reason='ORGANIZATION_CLOSED',updated_at=now() WHERE organization_id=? AND status IN ('DRAFT','SUBMITTED')",id);
        store.jdbc().update("UPDATE member_import_deliveries SET status='CANCELLED',encrypted_payload=NULL,claim_token=NULL,last_error='ORGANIZATION_CLOSED' WHERE organization_id=? AND status IN ('QUEUED','SENDING','FAILED')",id);
    }
}
