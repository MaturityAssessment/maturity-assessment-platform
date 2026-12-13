package com.master_thesis.maturity_assessment.assessments.services;

import com.master_thesis.maturity_assessment.config.CodedResponseStatusException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.master_thesis.maturity_assessment.assessments.dto.*;
import com.master_thesis.maturity_assessment.assessments.models.*;
import com.master_thesis.maturity_assessment.assessments.repository.AssessmentRepository;
import com.master_thesis.maturity_assessment.assessments.shared.*;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.campaigns.services.CampaignPolicy;
import com.master_thesis.maturity_assessment.config.ResourceNotFoundException;
import com.master_thesis.maturity_assessment.maturity_models.models.Module;
import com.master_thesis.maturity_assessment.maturity_models.models.Practice;
import com.master_thesis.maturity_assessment.maturity_models.repository.*;
import com.master_thesis.maturity_assessment.organizations.*;
import java.io.IOException;
import java.time.*;
import java.util.*;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import static com.master_thesis.maturity_assessment.assessments.shared.SharedContracts.*;

@Service @RequiredArgsConstructor @Transactional(rollbackFor = Exception.class)
public class SharedAssessmentService {
    private final ModuleContributionService contributions;
    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.auth.services.AccountIdentityLock identities;
    private final AssessmentRepository assessments;
    @jakarta.persistence.PersistenceContext private jakarta.persistence.EntityManager entities;
    private final CollaborationGrantRepository grants;
    private final ModuleAssignmentRepository assignments;
    private final PracticeSessionRepository sessions;
    private final AssessmentAccess access;
    private final UserRepository users;
    private final OrganizationRepository organizations;
    private final MaturityModelRepository models;
    private final PracticeRepository practices;
    private final AssessmentService assessmentService;
    private final EvidenceService evidenceService;
    private final com.master_thesis.maturity_assessment.assessments.repository.EvidenceRepository evidenceRepository;
    private final AssessmentEvidenceWorkflowService evidenceWorkflow;
    private final AssessmentAuditService audit;
    private final ObjectMapper json;
    private final ApplicationEventPublisher events;
    @Value("${app.shared-assessments.lease-seconds:90}") private long leaseSeconds;
    @Value("${app.mail.frontend-base-url:http://localhost:3000/filipevm}") private String frontendBaseUrl;

    @Transactional(readOnly = true)
    public List<AssessmentResponse> visible(User actor) {
        return assessmentService.getOrganizationAssessments(actor);
    }

    /** Canonical organization creation; the compatibility /shared route uses this same boundary. */
    public AssessmentResponse create(User actor, Create request) {
        access.lockAccountOrganization(actor);
        if (request == null || request.maturityModelId() == null || request.maturityModelId() <= 0 || request.operationKey() == null)
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "A model and operationKey are required.");
        String name = directName(request.name());
        // Model activation/deactivation takes a row write lock, so activity cannot change before commit.
        entities.createNativeQuery("SELECT id FROM maturity_models WHERE id=:id FOR SHARE")
            .setParameter("id", request.maturityModelId()).getResultList();
        var model = models.findById(request.maturityModelId()).orElseThrow(() -> new ResourceNotFoundException("Maturity model not found"));
        entities.refresh(model);
        actor = access.lockActor(actor);
        if (!actor.isOrganizationAdministrator()) throw AssessmentAccess.denied("Organization administrator required.");
        String digest;
        try {
            digest = java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(
                json.writeValueAsBytes(Arrays.asList(request.maturityModelId(), request.name(), request.context()))));
        } catch (java.io.IOException | java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
        var previous = entities.createNativeQuery("SELECT request_digest, result_ids->>'assessmentId' FROM platform_operation_records WHERE actor_user_id_snapshot=:actor AND route='/api/v1/assessments/organization' AND target_type='ORGANIZATION' AND target_id_snapshot=:org AND operation_key=:key")
            .setParameter("actor",actor.getId()).setParameter("org",actor.getOrganization().getId()).setParameter("key",request.operationKey()).getResultList();
        if (!previous.isEmpty()) {
            Object[] result = (Object[]) previous.getFirst();
            if (!digest.equals(result[0])) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "OPERATION_KEY_CONFLICT", "Use a new operation key for a changed request.");
            return detail(found(Long.valueOf(result[1].toString())), actor);
        }
        if (!Boolean.TRUE.equals(model.getIsActive())) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "MODEL_VERSION_NOT_ACTIVE", "Select an active model version to start new work.");
        Assessment assessment = new Assessment(); assessment.setUser(actor); assessment.setShared(true);
        assessment.setModuleAssignmentsEnabled(false);
        assessment.setAssessedOrganization(actor.getOrganization()); assessment.setMaturityModelId(model.getId());
        assessment.setName(name); assessment.setContext(request.context());
        assessment.setStatus(AssessmentStatus.DRAFT); assessment.setIsCompleted(false);
        assessment = assessments.saveAndFlush(assessment);
        audit.assessmentChanged(assessment, actor, new AssessmentAuditService.State(true, assessment.getReferenceDate(), AssessmentStatus.DRAFT), null);
        assessmentService.updateSharedMetadata(assessment, new Metadata(0, name, request.context(), assessment.getReferenceDate(), null), actor);
        record(assessment, actor, "ORGANIZATION_ASSESSMENT_CREATED", "ASSESSMENT", assessment.getId(), name, Map.of());
        entities.createNativeQuery("INSERT INTO platform_operation_records(id,actor_user_id_snapshot,route,target_type,target_id_snapshot,operation_key,request_digest,result_ids) VALUES(:id,:actor,'/api/v1/assessments/organization','ORGANIZATION',:org,:key,:digest,CAST(:result AS jsonb))")
            .setParameter("id", UUID.randomUUID()).setParameter("actor",actor.getId()).setParameter("org",actor.getOrganization().getId())
            .setParameter("key",request.operationKey()).setParameter("digest",digest).setParameter("result","{\"assessmentId\":"+assessment.getId()+"}").executeUpdate();
        return detail(assessment, actor);
    }

    static String directName(String value) {
        String name = value == null ? "" : value.strip();
        if (name.isBlank() || name.codePointCount(0, name.length()) > 255)
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_NAME_INVALID", "Enter an assessment name of 1–255 characters.");
        return name;
    }

    /** Called only after the receiving organization administrator accepts its locked assignment. */
    public AssessmentResponse launchCampaign(com.master_thesis.maturity_assessment.campaigns.models.CampaignParticipant assignment, User actor) {
        access.requireManagerForOrganization(assignment.getOrganization().getId(), actor);
        CampaignPolicy.requireStart(assignment.getCampaign());
        if (assignment.getAssessment() != null) return detail(assignment.getAssessment(), actor);
        Assessment assessment = new Assessment(); assessment.setUser(actor); assessment.setShared(true);
        assessment.setModuleAssignmentsEnabled(false);
        assessment.setAssessedOrganization(assignment.getOrganization()); assessment.setCampaign(assignment.getCampaign());
        assessment.setCampaignParticipant(assignment); assessment.setTargetProfile(assignment.getCampaign().getTargetProfile()); assessment.setMaturityModelId(assignment.getCampaign().getMaturityModel().getId());
        assessment.setStatus(AssessmentStatus.DRAFT); assessment.setIsCompleted(false); assessment.setName(assignment.getCampaign().getName());
        if (assessment.getTargetProfile() != null) assessment.setProfiling(new AssessmentProfiling(true, Map.of(), assessment.getTargetProfile().id(), assessment.getTargetProfile().name()));
        assessment = assessments.saveAndFlush(assessment); assignment.setAssessment(assessment);
        audit.assessmentChanged(assessment, actor, new AssessmentAuditService.State(true, assessment.getReferenceDate(), AssessmentStatus.DRAFT), null);
        record(assessment, actor, "CAMPAIGN_PARTICIPATION_ACCEPTED", "ASSESSMENT", assessment.getId(), assignment.getCampaign().getName(), Map.of("assignmentId", assignment.getId()));
        return detail(assessment, actor);
    }

    public AssessmentResponse convert(Long id, User actor) { throw IndividualAssessmentRetired.error(); }

    public AssessmentResponse metadata(Long id, User actor, Metadata request) {
        Assessment assessment = managed(id, actor); actor = access.lockActor(actor); access.requireManager(assessment, actor);
        editable(assessment);
        if (assessment.getMetadataRevision() != request.revision()) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "ASSESSMENT_DETAILS_STALE", "Assessment details changed. Refresh before saving.");
        var before = Map.of("name", Objects.toString(assessment.getName(), ""), "context", Objects.toString(assessment.getContext(), ""),
            "profiling", assessment.getProfiling() == null ? Map.of() : assessment.getProfiling().answers());
        assessmentService.updateSharedMetadata(assessment, request, actor);
        audit.record(assessment, actor, "SHARED_DETAILS_CHANGED", "ASSESSMENT", id, "Assessment details", json.valueToTree(before),
            json.valueToTree(Map.of("name", Objects.toString(assessment.getName(), ""), "context", Objects.toString(assessment.getContext(), ""),
                "profiling", assessment.getProfiling() == null ? Map.of() : assessment.getProfiling().answers())));
        return detail(assessment, actor);
    }

    @Transactional(readOnly = true)
    public State state(Long id, User actor) {
        Assessment assessment = found(id); access.requireRead(assessment, actor);
        boolean manager = access.manages(assessment, actor);
        Map<Long, List<Person>> groups = assignments.findByAssessmentIdOrderByIdAsc(id).stream()
            .collect(Collectors.groupingBy(ModuleAssignment::getModuleId, LinkedHashMap::new,
                Collectors.mapping(a -> manager ? person(a.getUser()) : new Person(a.getUser().getId(), a.getUser().getName(), "", a.getUser().getOrganization().getName()), Collectors.toList())));
        List<Occupancy> occupancy = sessions.findByAssessmentId(id).stream().filter(s -> s.active(Instant.now()))
            .map(s -> new Occupancy(s.getPracticeId(), s.getEditor().getId(), s.getEditor().getName(), s.getExpiresAt(), s.getRevision())).toList();
        return new State(assessment.isModuleAssignmentsEnabled(), assessment.getCollaborationRevision(), contributions.read(id),
            assessment.isModuleAssignmentsEnabled() ? groups.entrySet().stream().map(e -> new Assignment(e.getKey(), e.getValue())).toList() : List.of(),
            manager ? eligible(assessment).stream().map(SharedAssessmentService::person).toList() : List.of(),
            manager ? grants.findByAssessmentIdOrderByIdAsc(id).stream().map(this::invitation).toList() : List.of(), occupancy);
    }

    public State assign(Long id, Long moduleId, User actor, Assign request) {
        identities.invitations();
        Set<Long> desired = request.userIds() == null ? Set.of() : request.userIds();
        if (desired.stream().anyMatch(Objects::isNull)) throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_ASSIGNEE_INVALID", "Assignee IDs must be valid.");
        // Lock selected external organizations before the assessment; membership
        // writers take exclusive organization locks. Refresh users in ID order.
        var targetUsers = users.findAllById(desired);
        Assessment assessment = access.lockForMutation(id, actor, targetUsers.stream().map(u -> u.getOrganization().getId()).toList());
        targetUsers.stream().map(User::getOrganization).distinct().forEach(entities::refresh);
        var userIds = new TreeSet<>(desired); userIds.add(actor.getId());
        for (Long userId : userIds) users.findByIdForUpdate(userId).ifPresent(entities::refresh);
        actor = access.lockActor(actor); access.requireManager(assessment, actor);
        editable(assessment);
        collaborationRevision(assessment, request.revision());
        if (!assessment.isModuleAssignmentsEnabled()) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "MODULE_ASSIGNMENTS_DISABLED", "Enable module assignments before assigning people.");
        Module module = modules(assessment).stream().filter(m -> m.getId().equals(moduleId) && !Boolean.FALSE.equals(m.getVisible()))
            .findFirst().orElseThrow(() -> new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "Module does not belong to this assessment."));
        Map<Long, User> available = eligible(assessment).stream().collect(Collectors.toMap(User::getId, u -> u));
        if (!available.keySet().containsAll(desired)) throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_ASSIGNEE_INVALID", "Every assignee must have current reading access and an approved account.");
        List<ModuleAssignment> existing = assignments.findByAssessmentIdOrderByIdAsc(id).stream().filter(a -> a.getModuleId().equals(moduleId)).toList();
        Set<Long> previous = existing.stream().map(a -> a.getUser().getId()).collect(Collectors.toSet());
        if (previous.equals(desired)) return state(id, actor);
        assignments.deleteAll(existing.stream().filter(a -> !desired.contains(a.getUser().getId())).toList());
        for (Long userId : desired) if (!previous.contains(userId)) {
            ModuleAssignment assignment = new ModuleAssignment(); assignment.setAssessment(assessment); assignment.setModuleId(moduleId);
            assignment.setUser(available.get(userId)); assignments.save(assignment);
        }
        Set<Long> practiceIds = module.getPractices().stream().map(Practice::getId).collect(Collectors.toSet());
        for (PracticeSession session : sessions.findByAssessmentId(id))
            if (session.getEditor() != null && practiceIds.contains(session.getPracticeId()) && !desired.contains(session.getEditor().getId())) session.close();
        assessment.setCollaborationRevision(assessment.getCollaborationRevision() + 1);
        audit.record(assessment, actor, "MODULE_ASSIGNEES_CHANGED", "MODULE", moduleId, module.getName(), json.valueToTree(Map.of("userIds", previous,
            "assignees", existing.stream().map(a -> Objects.toString(a.getUser().getName(), "")).toList())), json.valueToTree(Map.of("userIds", desired,
            "assignees", desired.stream().map(userId -> Objects.toString(available.get(userId).getName(), "")).toList())));
        assignments.flush(); return state(id, actor);
    }

    public ModeChanged assignmentMode(Long id, User actor, AssignmentMode request) {
        Assessment assessment = managed(id, actor);
        editable(assessment);
        if (request.enabled() == null) throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "Assignment mode is required.");
        collaborationRevision(assessment, request.revision());
        if (assessment.isModuleAssignmentsEnabled() != request.enabled()) {
            var previous = assignments.findByAssessmentIdOrderByIdAsc(id);
            var before = Map.of("enabled", assessment.isModuleAssignmentsEnabled(), "assignments", previous.stream()
                .map(a -> Map.of("moduleId", a.getModuleId(), "userId", a.getUser().getId())).toList());
            sessions.findByAssessmentId(id).forEach(PracticeSession::close);
            assignments.deleteAll(previous); assignments.flush();
            assessment.setModuleAssignmentsEnabled(request.enabled());
            assessment.setCollaborationRevision(assessment.getCollaborationRevision() + 1);
            audit.record(assessment, actor, "MODULE_ASSIGNMENT_MODE_CHANGED", "ASSESSMENT", id, "Module assignments", json.valueToTree(before), json.valueToTree(Map.of("enabled", request.enabled())));
        }
        return new ModeChanged(detail(assessment, actor), state(id, actor));
    }
    private void collaborationRevision(Assessment assessment, Long expected) {
        if (expected == null || expected < 0) throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "A collaboration revision is required.");
        if (assessment.getCollaborationRevision() != expected) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "COLLABORATION_STALE", "Team access changed. Review the refreshed state before saving.");
    }

    public Invitation invite(Long id, User actor, Invite request) {
        identities.invitations();
        Assessment assessment = managed(id, actor);
        editable(assessment);
        if ((request.email() == null || request.email().isBlank()) == (request.organizationId() == null))
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "COLLABORATION_RECIPIENT_REQUIRED", "Specify either an individual email or an organization.");
        CollaborationGrant grant = new CollaborationGrant(); grant.setAssessment(assessment);
        grant.setExpiresAt(Instant.now().plus(Duration.ofDays(7)));
        if (request.organizationId() != null) {
            var organization = organizations.findById(request.organizationId()).orElseThrow(() -> new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "Organization not found."));
            if (organization.getId().equals(access.organizationId(assessment))) throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "COLLABORATION_ALREADY_ACCESSIBLE", "Your organization already has access.");
            grant.setOrganization(organization);
        } else {
            String normalized = request.email().trim().toLowerCase(Locale.ROOT);
            if (normalized.length() > 255 || !normalized.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+")) throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "COLLABORATION_EMAIL_INVALID", "Enter a valid email address.");
            grant.setEmail(normalized);
            grant.setRecipientUserId(users.findByEmailIgnoreCase(normalized).map(User::getId).orElse(null));
            if (users.findByEmailIgnoreCase(normalized).map(u -> u.getApprovalStatus() == com.master_thesis.maturity_assessment.auth.models.UserApprovalStatus.REJECTED).orElse(false))
                throw new CodedResponseStatusException(HttpStatus.CONFLICT, "ACCOUNT_REJECTED", "This account registration was rejected.");
        }
        grant = grants.saveAndFlush(grant);
        String url = frontendBaseUrl.replaceAll("/+$", "") + "/dashboard";
        if (grant.getEmail() != null) events.publishEvent(new CollaborationInvitationMail(grant.getEmail(), assessment.getName(), actor.getOrganization().getName(), url, grant.getId(), grant.getRecipientUserId()));
        else for (User recipient : users.findByOrganizationIdOrderByNameAscIdAsc(grant.getOrganization().getId()))
            if (recipient.hasOrganizationDataAccess() && recipient.isOrganizationAdministrator())
                events.publishEvent(new CollaborationInvitationMail(recipient.getEmail(), assessment.getName(), actor.getOrganization().getName(), url, grant.getId(), recipient.getId()));
        record(assessment, actor, "COLLABORATION_INVITED", "COLLABORATION", grant.getId(), "Collaboration invitation", Map.of("grantId", grant.getId()));
        return invitation(grant);
    }

    @Transactional(readOnly = true)
    public List<Invitation> incoming(User actor) {
        OrganizationAuthorization.requireDataAccess(actor);
        return grants.pendingFor(actor.getId(), email(actor), actor.getOrganization().getId()).stream()
            .filter(g -> g.getOrganization() == null || actor.isOrganizationAdministrator()).map(this::invitation).toList();
    }

    public Invitation decide(Long grantId, User actor, boolean accept) {
        identities.invitations();
        Long assessmentId = grants.assessmentIdForGrant(grantId).orElseThrow(() -> new ResourceNotFoundException("Invitation not found"));
        Assessment assessment = locked(assessmentId, actor); actor = access.lockActor(actor);
        CollaborationGrant grant = grants.findById(grantId).orElseThrow();
        if (grant.getOrganization() != null ? !actor.isOrganizationAdministrator() || !grant.getOrganization().getId().equals(actor.getOrganization().getId())
                : grant.getStatus() == CollaborationGrant.Status.ACCEPTED ? !actor.getId().equals(grant.getAcceptedBy()) : grant.getRecipientUserId()!=null ? !actor.getId().equals(grant.getRecipientUserId()) : !email(actor).equals(grant.getEmail()))
            throw AssessmentAccess.denied("This invitation is addressed to another recipient.");
        if (grant.getStatus() == (accept ? CollaborationGrant.Status.ACCEPTED : CollaborationGrant.Status.DECLINED)) return invitation(grant);
        if (grant.getStatus() != CollaborationGrant.Status.PENDING || !grant.getExpiresAt().isAfter(Instant.now())) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "INVITATION_NOT_PENDING", "This invitation is no longer pending.");
        if(grant.getOrganization()==null) grant.setRecipientUserId(actor.getId());
        grant.setStatus(accept ? CollaborationGrant.Status.ACCEPTED : CollaborationGrant.Status.DECLINED); grant.setAcceptedBy(actor.getId());
        assessment.setCollaborationRevision(assessment.getCollaborationRevision() + 1);
        record(assessment, actor, accept ? "COLLABORATION_ACCEPTED" : "COLLABORATION_DECLINED", "COLLABORATION", grantId, "Collaboration invitation", Map.of());
        return invitation(grant);
    }

    public Invitation revoke(Long id, Long grantId, User actor) {
        Assessment assessment = managed(id, actor);
        CollaborationGrant grant = grants.findById(grantId).orElseThrow(() -> new ResourceNotFoundException("Invitation not found"));
        if (!grant.getAssessment().getId().equals(id)) throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "Invitation belongs to another assessment.");
        if (grant.getStatus() == CollaborationGrant.Status.REVOKED) return invitation(grant);
        grant.setStatus(CollaborationGrant.Status.REVOKED); grants.flush();
        assessment.setCollaborationRevision(assessment.getCollaborationRevision() + 1);
        for (PracticeSession session : sessions.findByAssessmentId(id))
            if (session.getEditor() != null && !access.canRead(assessment, session.getEditor())) session.close();
        record(assessment, actor, "COLLABORATION_REVOKED", "COLLABORATION", grantId, "Collaboration invitation", Map.of());
        return invitation(grant);
    }

    public Lease acquire(Long id, Long practiceId, User actor) {
        Assessment assessment = locked(id, actor); actor = access.lockActor(actor);
        Practice practice = editablePractice(assessment, practiceId, actor);
        Instant now = Instant.now();
        // The newest view takes over the actor's own session (reload, another tab); the old token is fenced out.
        PracticeSession current = sessions.findByEditorId(actor.getId()).orElse(null);
        if (current != null) { current.close(); sessions.flush(); }
        PracticeSession session = sessions.findByAssessmentIdAndPracticeId(id, practiceId).orElseGet(() -> {
            PracticeSession created = new PracticeSession(); created.setAssessment(assessment); created.setPracticeId(practiceId); return created;
        });
        if (session.active(now)) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "PRACTICE_OCCUPIED", "This practice is being edited by " + session.getEditor().getName() + ".");
        session.setEditor(actor); session.setToken(UUID.randomUUID().toString()); session.setExpiresAt(CampaignPolicy.leaseExpiry(assessment, Math.max(30, leaseSeconds)));
        sessions.saveAndFlush(session); return lease(session);
    }

    public Lease heartbeat(Long id, Long practiceId, User actor, Token token) {
        Assessment assessment = locked(id, actor); actor = access.lockActor(actor); editablePractice(assessment, practiceId, actor);
        PracticeSession session = requireLease(id, practiceId, actor, token.token());
        session.setExpiresAt(CampaignPolicy.leaseExpiry(assessment, Math.max(30, leaseSeconds))); return lease(session);
    }

    public void release(Long id, Long practiceId, User actor, Token token) {
        Assessment assessment = locked(id, actor); actor = access.lockActor(actor); access.requireRead(assessment, actor);
        PracticeSession session = sessions.findByAssessmentIdAndPracticeId(id, practiceId).orElse(null);
        if (session == null || session.getEditor() == null) return;
        if (!session.getEditor().getId().equals(actor.getId()) || !Objects.equals(session.getToken(), token.token())) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "PRACTICE_SESSION_LOST", "This edit session is no longer yours.");
        session.close();
    }

    public PracticeSaved save(Long id, Long practiceId, User actor, PracticeWrite write,
            List<EvidenceSubmissionItemRequest> evidence, List<MultipartFile> files, List<String> fileKeys) throws IOException {
        Assessment assessment = locked(id, actor); actor = access.lockActor(actor);
        Practice practice = editablePractice(assessment, practiceId, actor);
        PracticeSession session = requireLease(id, practiceId, actor, write.token());
        if (session.getRevision() != write.revision()) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "PRACTICE_REVISION_STALE", "Practice changed. Reopen it before retrying your unsaved work.");
        if (write.questionResponses() == null) throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "Practice questionResponses are required.");
        Map<String, Long> keys = new LinkedHashMap<>();
        String prefix = practice.getModule().getDimension().getDimensionId() + "_" + practice.getModule().getCode() + "_" + practice.getId() + "_";
        practice.getQuestions().forEach(q -> keys.put(prefix + q.getId(), q.getId()));
        for (var entry : write.questionResponses().entrySet())
            if (!keys.containsKey(entry.getKey()) || entry.getValue() == null || !keys.get(entry.getKey()).equals(entry.getValue().getQuestionId()))
                throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "Answers must belong to the leased practice.");
        Set<String> updates = write.respondentUpdatedResponseKeys() == null ? Set.of() : write.respondentUpdatedResponseKeys();
        if (!keys.keySet().containsAll(updates)) throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "Review update markers must belong to the leased practice.");
        AssessmentRequest request = assessmentService.persistedSharedRequest(assessment);
        request.getQuestionResponses().keySet().removeAll(keys.keySet()); request.getQuestionResponses().putAll(write.questionResponses());
        request.setRespondentUpdatedResponseKeys(updates);
        assessmentService.saveSharedPractice(assessment, practice, request, actor);
        var savedEvidence = evidenceService.synchronizeSharedPractice(assessment, practice, actor, evidence, files, fileKeys);
        session.setRevision(session.getRevision() + 1); session.setExpiresAt(CampaignPolicy.leaseExpiry(assessment, Math.max(30, leaseSeconds)));
        assessments.flush();
        AssessmentResponse response = detail(assessment, actor);
        Map<Long, EvidenceDTO> scoped = savedEvidence.stream().collect(Collectors.toMap(EvidenceDTO::getId, item -> item));
        response.setEvidence(response.getEvidence().stream().map(item -> scoped.getOrDefault(item.getId(), item)).toList());
        return new PracticeSaved(response, lease(session));
    }

    /** A side-effect-free read in a normal transaction: the parent lock makes snapshot and token coherent. */
    public SubmissionReview submissionReview(Long id, User actor) {
        Assessment assessment = managed(id, actor);
        editable(assessment);
        AssessmentResponse snapshot = detail(assessment, actor);
        var editors = sessions.findByAssessmentId(id).stream().filter(s -> s.active(Instant.now()))
            .map(s -> new Occupancy(s.getPracticeId(), s.getEditor().getId(), s.getEditor().getName(), s.getExpiresAt(), s.getRevision())).toList();
        return new SubmissionReview(snapshot, editors, reviewToken(assessment, snapshot));
    }

    /** Hash persisted content, never leases, transport URLs, or generic update timestamps. */
    private String reviewToken(Assessment assessment, AssessmentResponse snapshot) {
        var content = json.createObjectNode();
        var view = json.valueToTree(snapshot);
        for (String field : List.of("id", "name", "context", "assessedOrganizationId", "status", "referenceDate", "profiling", "targetProfile"))
            content.set(field, view.path(field));
        content.set("model", ScoringIdentity.definition(json, models.findById(assessment.getMaturityModelId()).orElseThrow()));
        var answers = json.createObjectNode();
        if (snapshot.getQuestionEvaluations() != null) snapshot.getQuestionEvaluations().forEach((key, answer) -> {
            com.fasterxml.jackson.databind.node.ObjectNode row = json.valueToTree(answer);
            row.remove(List.of("id", "createdAt", "updatedAt")); answers.set(key, row);
        });
        content.set("answers", answers);
        var evidence = json.createArrayNode();
        for (Evidence item : evidenceRepository.findByAssessmentIdOrderByIdAsc(assessment.getId())) {
            var row = json.createObjectNode();
            row.set("id", json.valueToTree(item.getId())); row.set("practiceId", json.valueToTree(item.getPractice().getId()));
            row.set("type", json.valueToTree(item.getEvidenceType())); row.set("description", json.valueToTree(item.getDescription()));
            row.set("url", json.valueToTree(item.getExternalUrl())); row.set("filePath", json.valueToTree(item.getFilePath()));
            row.set("fileName", json.valueToTree(item.getFileName())); row.set("fileSize", json.valueToTree(item.getFileSize()));
            row.set("fileType", json.valueToTree(item.getFileType())); row.set("collectedAt", json.valueToTree(item.getCollectedAt()));
            row.set("requirementCode", json.valueToTree(item.getRequirementCode()));
            row.set("questionIds", json.valueToTree(item.getReferencedQuestions().stream().map(q -> q.getId()).sorted().toList()));
            evidence.add(row);
        }
        content.set("evidence", evidence);
        return ScoringIdentity.hash(content);
    }

    public AssessmentResponse submit(Long id, User actor, Submit request) {
        Assessment assessment = managed(id, actor);
        editable(assessment);
        boolean active = sessions.findByAssessmentId(id).stream().anyMatch(s -> s.active(Instant.now()));
        if (active && !request.acknowledgeActiveEditors()) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "ACTIVE_EDITORS_ACKNOWLEDGEMENT_REQUIRED", "Editors are active. Confirm submission of the latest saved content; their unsaved work will not be included.");
        if (request.reviewToken() == null || request.reviewToken().isBlank())
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_REVIEW_REQUIRED", "Review the saved assessment before submitting.");
        AssessmentResponse before = detail(assessment, actor);
        if (!reviewToken(assessment, before).equals(request.reviewToken()))
            throw new CodedResponseStatusException(HttpStatus.CONFLICT, "ASSESSMENT_REVIEW_STALE", "Saved content changed. Review the updated assessment before submitting.");
        var persisted = assessmentService.persistedSharedRequest(assessment);
        var evidence = evidenceService.getEvidenceByAssessment(id, actor);
        evidenceWorkflow.validateRequiredEvidence(persisted, evidence);
        before.setEvidence(evidence);
        assessmentService.validateModulePrerequisiteAccess(persisted, before, null, true);
        assessmentService.submitShared(assessment, actor, request.acknowledgeMissingProfile());
        sessions.findByAssessmentId(id).forEach(PracticeSession::close);
        assessment.setMetadataRevision(assessment.getMetadataRevision() + 1);
        return detail(assessment, actor);
    }

    private Assessment managed(Long id, User actor) {
        Assessment assessment = locked(id, actor); actor = access.lockActor(actor); access.requireManager(assessment, actor); return assessment;
    }
    private Practice editablePractice(Assessment assessment, Long practiceId, User actor) {
        editable(assessment);
        if (!access.canRead(assessment, actor)) throw AssessmentAccess.denied("Reading access is required before module assignment can authorize editing.");
        Practice practice = practices.findById(practiceId).orElseThrow(() -> new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "Practice not found."));
        Module module = practice.getModule();
        if (module == null || module.getDimension() == null || !assessment.getMaturityModelId().equals(module.getDimension().getMaturityModel().getId()) || Boolean.FALSE.equals(module.getVisible()))
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "Practice does not belong to this assessment.");
        if (!access.canEditModule(assessment, actor, module.getId()))
            throw AssessmentAccess.denied("Only module assignees may edit this practice. Administrators must assign themselves too.");
        assessmentService.requireModuleUnlockedForEvidence(assessment, practice);
        return practice;
    }
    private PracticeSession requireLease(Long id, Long practiceId, User actor, String token) {
        PracticeSession session = sessions.findByAssessmentIdAndPracticeId(id, practiceId).orElseThrow(() -> new CodedResponseStatusException(HttpStatus.CONFLICT, "PRACTICE_SESSION_LOST", "Acquire a practice edit session first."));
        if (!session.active(Instant.now()) || !session.getEditor().getId().equals(actor.getId()) || token == null || !token.equals(session.getToken()))
            throw new CodedResponseStatusException(HttpStatus.CONFLICT, "PRACTICE_SESSION_LOST", "Editing session lost. Your unsaved work was not saved. Reacquire access before recovering it.");
        return session;
    }
    private List<User> eligible(Assessment assessment) {
        Map<Long, User> candidates = new LinkedHashMap<>();
        users.findByOrganizationIdOrderByNameAscIdAsc(access.organizationId(assessment)).forEach(u -> candidates.put(u.getId(), u));
        for (CollaborationGrant grant : grants.findByAssessmentIdOrderByIdAsc(assessment.getId())) {
            if (grant.getStatus() != CollaborationGrant.Status.ACCEPTED) continue;
            if (grant.getOrganization() != null) users.findByOrganizationIdOrderByNameAscIdAsc(grant.getOrganization().getId()).forEach(u -> candidates.put(u.getId(), u));
            else if (grant.getAcceptedBy() != null) users.findById(grant.getAcceptedBy()).ifPresent(u -> candidates.put(u.getId(), u));
        }
        return candidates.values().stream().filter(u -> access.canRead(assessment, u)).toList();
    }
    private List<Module> modules(Assessment assessment) {
        return models.findById(assessment.getMaturityModelId()).orElseThrow().getDimensions().stream().flatMap(d -> d.getModules().stream()).toList();
    }
    private AssessmentResponse detail(Assessment assessment, User actor) {
        assessments.flush(); AssessmentResponse response = assessmentService.getAssessmentById(assessment.getId(), actor);
        response.setEvidence(evidenceService.getEvidenceByAssessment(assessment.getId(), actor)); return response;
    }
    private Assessment found(Long id) { return assessments.findById(id).orElseThrow(() -> new ResourceNotFoundException("Assessment not found")); }
    private Assessment locked(Long id, User actor) { return access.lockForMutation(id, actor); }
    private static void editable(Assessment assessment) {
        CampaignPolicy.requireEditable(assessment);
    }
    private Invitation invitation(CollaborationGrant g) {
        String status = g.getStatus() == CollaborationGrant.Status.PENDING && !g.getExpiresAt().isAfter(Instant.now()) ? "EXPIRED" : g.getStatus().name();
        return new Invitation(g.getId(), g.getAssessment().getId(), g.getAssessment().getName(), g.getEmail(),
            g.getOrganization() == null ? null : g.getOrganization().getId(), g.getOrganization() == null ? null : g.getOrganization().getName(), status, g.getExpiresAt());
    }
    private static Person person(User u) { return new Person(u.getId(), u.getName(), u.getEmail(), u.getOrganization().getName()); }
    private static Lease lease(PracticeSession s) { return new Lease(s.getPracticeId(), s.getToken(), s.getExpiresAt(), s.getRevision()); }
    private static String email(User user) { return user.getEmail().trim().toLowerCase(Locale.ROOT); }
    private void record(Assessment a, User actor, String action, String type, Long target, String label, Object value) {
        audit.record(a, actor, action, type, target, Objects.toString(label, "Assessment"), null, json.valueToTree(value));
    }
}
