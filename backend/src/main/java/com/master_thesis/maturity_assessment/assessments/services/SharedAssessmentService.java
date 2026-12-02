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
    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.auth.services.AccountIdentityLock identities;
    private final AssessmentRepository assessments;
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
    private final AssessmentEvidenceWorkflowService evidenceWorkflow;
    private final AssessmentAuditService audit;
    private final ObjectMapper json;
    private final ApplicationEventPublisher events;
    @Value("${app.shared-assessments.lease-seconds:90}") private long leaseSeconds;
    @Value("${app.mail.frontend-base-url:http://localhost:3000/filipevm}") private String frontendBaseUrl;

    @Transactional(readOnly = true)
    public List<AssessmentResponse> visible(User actor) {
        OrganizationAuthorization.requireDataAccess(actor);
        Map<Long, Assessment> visible = new LinkedHashMap<>();
        assessments.findByAssessedOrganization(actor.getOrganization().getId()).forEach(a -> visible.put(a.getId(), a));
        for (CollaborationGrant grant : grants.findByStatusAndAcceptedByAndOrganizationIsNullOrStatusAndOrganizationId(
                CollaborationGrant.Status.ACCEPTED, actor.getId(), CollaborationGrant.Status.ACCEPTED, actor.getOrganization().getId()))
            visible.put(grant.getAssessment().getId(), grant.getAssessment());
        return visible.values().stream().sorted(Comparator.comparing(Assessment::getCreatedAt).reversed())
            .map(a -> assessmentService.getAssessmentById(a.getId(), actor)).toList();
    }

    public AssessmentResponse create(User actor, Create request) {
        actor = access.lockActor(actor);
        if (!actor.isOrganizationAdministrator()) throw AssessmentAccess.denied("Organization administrator required.");
        if (request.maturityModelId() == null || request.maturityModelId() <= 0) throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "A positive maturityModelId is required.");
        var model = models.findById(request.maturityModelId())
            .orElseThrow(() -> new ResourceNotFoundException("Maturity model not found"));
        if (!Boolean.TRUE.equals(model.getIsActive())) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "SHARED_MODEL_INACTIVE", "Select an active model version to start new work.");
        Assessment assessment = new Assessment(); assessment.setUser(actor); assessment.setShared(true);
        assessment.setAssessedOrganization(actor.getOrganization()); assessment.setMaturityModelId(model.getId());
        assessment.setStatus(AssessmentStatus.DRAFT); assessment.setIsCompleted(false);
        assessment = assessments.saveAndFlush(assessment);
        audit.assessmentChanged(assessment, actor, new AssessmentAuditService.State(true, assessment.getReferenceDate(), AssessmentStatus.DRAFT), null);
        assessmentService.updateSharedMetadata(assessment, new Metadata(0, request.name(), request.context(), assessment.getReferenceDate(), null), actor);
        record(assessment, actor, "SHARED_ASSESSMENT_CREATED", "ASSESSMENT", assessment.getId(), request.name(), Map.of());
        return detail(assessment, actor);
    }

    /** Called only after the receiving organization administrator accepts its locked assignment. */
    public AssessmentResponse launchCampaign(com.master_thesis.maturity_assessment.campaigns.models.CampaignParticipant assignment, User actor) {
        access.requireManagerForOrganization(assignment.getOrganization().getId(), actor);
        CampaignPolicy.requireStart(assignment.getCampaign());
        if (assignment.getAssessment() != null) return detail(assignment.getAssessment(), actor);
        Assessment assessment = new Assessment(); assessment.setUser(actor); assessment.setShared(true);
        assessment.setAssessedOrganization(assignment.getOrganization()); assessment.setCampaign(assignment.getCampaign());
        assessment.setCampaignParticipant(assignment); assessment.setTargetProfile(assignment.getCampaign().getTargetProfile()); assessment.setMaturityModelId(assignment.getCampaign().getMaturityModel().getId());
        assessment.setStatus(AssessmentStatus.DRAFT); assessment.setIsCompleted(false); assessment.setName(assignment.getCampaign().getName());
        if (assessment.getTargetProfile() != null) assessment.setProfiling(new AssessmentProfiling(true, Map.of(), assessment.getTargetProfile().id(), assessment.getTargetProfile().name()));
        assessment = assessments.saveAndFlush(assessment); assignment.setAssessment(assessment);
        audit.assessmentChanged(assessment, actor, new AssessmentAuditService.State(true, assessment.getReferenceDate(), AssessmentStatus.DRAFT), null);
        record(assessment, actor, "CAMPAIGN_PARTICIPATION_ACCEPTED", "ASSESSMENT", assessment.getId(), assignment.getCampaign().getName(), Map.of("assignmentId", assignment.getId()));
        return detail(assessment, actor);
    }

    public AssessmentResponse convert(Long id, User actor) {
        Assessment assessment = locked(id); actor = access.lockActor(actor); access.requireManager(assessment, actor);
        if (assessment.isShared()) return detail(assessment, actor);
        if (assessment.getCampaign() != null || assessment.getStatus() != AssessmentStatus.DRAFT)
            throw new CodedResponseStatusException(HttpStatus.CONFLICT, "SHARED_CONVERSION_UNAVAILABLE", "Only an unsubmitted standalone individual draft can be converted.");
        assessment.setShared(true);
        if (assessment.getAssessedOrganization() == null) assessment.setAssessedOrganization(assessment.getUser().getOrganization());
        assessment.setMetadataRevision(assessment.getMetadataRevision() + 1);
        record(assessment, actor, "ASSESSMENT_CONVERTED_TO_SHARED", "ASSESSMENT", id, "Shared assessment", Map.of());
        return detail(assessment, actor);
    }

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
        Assessment assessment = found(id); requireShared(assessment); access.requireRead(assessment, actor);
        Map<Long, List<Person>> groups = assignments.findByAssessmentIdOrderByIdAsc(id).stream()
            .collect(Collectors.groupingBy(ModuleAssignment::getModuleId, LinkedHashMap::new,
                Collectors.mapping(a -> person(a.getUser()), Collectors.toList())));
        List<Occupancy> occupancy = sessions.findByAssessmentId(id).stream().filter(s -> s.active(Instant.now()))
            .map(s -> new Occupancy(s.getPracticeId(), s.getEditor().getId(), s.getEditor().getName(), s.getExpiresAt(), s.getRevision())).toList();
        boolean manager = access.manages(assessment, actor);
        return new State(groups.entrySet().stream().map(e -> new Assignment(e.getKey(), e.getValue())).toList(),
            manager ? eligible(assessment).stream().map(SharedAssessmentService::person).toList() : List.of(),
            manager ? grants.findByAssessmentIdOrderByIdAsc(id).stream().map(this::invitation).toList() : List.of(), occupancy);
    }

    public State assign(Long id, Long moduleId, User actor, Assign request) {
        Assessment assessment = managed(id, actor);
        editable(assessment);
        Module module = modules(assessment).stream().filter(m -> m.getId().equals(moduleId) && !Boolean.FALSE.equals(m.getVisible()))
            .findFirst().orElseThrow(() -> new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "Module does not belong to this assessment."));
        Set<Long> desired = request.userIds() == null ? Set.of() : request.userIds();
        Map<Long, User> available = eligible(assessment).stream().collect(Collectors.toMap(User::getId, u -> u));
        if (!available.keySet().containsAll(desired)) throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_ASSIGNEE_INVALID", "Every assignee must have current reading access and an approved account.");
        List<ModuleAssignment> existing = assignments.findByAssessmentIdOrderByIdAsc(id).stream().filter(a -> a.getModuleId().equals(moduleId)).toList();
        Set<Long> previous = existing.stream().map(a -> a.getUser().getId()).collect(Collectors.toSet());
        assignments.deleteAll(existing.stream().filter(a -> !desired.contains(a.getUser().getId())).toList());
        for (Long userId : desired) if (!previous.contains(userId)) {
            ModuleAssignment assignment = new ModuleAssignment(); assignment.setAssessment(assessment); assignment.setModuleId(moduleId);
            assignment.setUser(available.get(userId)); assignments.save(assignment);
        }
        Set<Long> practiceIds = module.getPractices().stream().map(Practice::getId).collect(Collectors.toSet());
        for (PracticeSession session : sessions.findByAssessmentId(id))
            if (session.getEditor() != null && practiceIds.contains(session.getPracticeId()) && !desired.contains(session.getEditor().getId())) session.close();
        record(assessment, actor, "MODULE_ASSIGNEES_CHANGED", "MODULE", moduleId, module.getName(), Map.of("userIds", desired,
            "assignees", desired.stream().map(userId -> Objects.toString(available.get(userId).getName(), available.get(userId).getEmail())).toList()));
        assignments.flush(); return state(id, actor);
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
        if (grant.getEmail() != null) events.publishEvent(new CollaborationInvitationMail(grant.getEmail(), assessment.getName(), url));
        else for (User recipient : users.findByOrganizationIdOrderByNameAscIdAsc(grant.getOrganization().getId()))
            if (recipient.hasOrganizationDataAccess() && recipient.isOrganizationAdministrator())
                events.publishEvent(new CollaborationInvitationMail(recipient.getEmail(), assessment.getName(), url));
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
        Assessment assessment = locked(assessmentId); actor = access.lockActor(actor);
        CollaborationGrant grant = grants.findById(grantId).orElseThrow();
        if (grant.getOrganization() != null ? !actor.isOrganizationAdministrator() || !grant.getOrganization().getId().equals(actor.getOrganization().getId())
                : grant.getStatus() == CollaborationGrant.Status.ACCEPTED ? !actor.getId().equals(grant.getAcceptedBy()) : grant.getRecipientUserId()!=null ? !actor.getId().equals(grant.getRecipientUserId()) : !email(actor).equals(grant.getEmail()))
            throw AssessmentAccess.denied("This invitation is addressed to another recipient.");
        if (grant.getStatus() == (accept ? CollaborationGrant.Status.ACCEPTED : CollaborationGrant.Status.DECLINED)) return invitation(grant);
        if (grant.getStatus() != CollaborationGrant.Status.PENDING || !grant.getExpiresAt().isAfter(Instant.now())) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "INVITATION_NOT_PENDING", "This invitation is no longer pending.");
        if(grant.getOrganization()==null) grant.setRecipientUserId(actor.getId());
        grant.setStatus(accept ? CollaborationGrant.Status.ACCEPTED : CollaborationGrant.Status.DECLINED); grant.setAcceptedBy(actor.getId());
        record(assessment, actor, accept ? "COLLABORATION_ACCEPTED" : "COLLABORATION_DECLINED", "COLLABORATION", grantId, "Collaboration invitation", Map.of());
        return invitation(grant);
    }

    public Invitation revoke(Long id, Long grantId, User actor) {
        Assessment assessment = managed(id, actor);
        CollaborationGrant grant = grants.findById(grantId).orElseThrow(() -> new ResourceNotFoundException("Invitation not found"));
        if (!grant.getAssessment().getId().equals(id)) throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "Invitation belongs to another assessment.");
        grant.setStatus(CollaborationGrant.Status.REVOKED); grants.flush();
        for (PracticeSession session : sessions.findByAssessmentId(id))
            if (session.getEditor() != null && !access.canRead(assessment, session.getEditor())) session.close();
        record(assessment, actor, "COLLABORATION_REVOKED", "COLLABORATION", grantId, "Collaboration invitation", Map.of());
        return invitation(grant);
    }

    public Lease acquire(Long id, Long practiceId, User actor) {
        Assessment assessment = locked(id); actor = access.lockActor(actor);
        Practice practice = editablePractice(assessment, practiceId, actor);
        assessmentService.requireModuleUnlockedForEvidence(assessment, practice);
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
        Assessment assessment = locked(id); actor = access.lockActor(actor); editablePractice(assessment, practiceId, actor);
        PracticeSession session = requireLease(id, practiceId, actor, token.token());
        session.setExpiresAt(CampaignPolicy.leaseExpiry(assessment, Math.max(30, leaseSeconds))); return lease(session);
    }

    public void release(Long id, Long practiceId, User actor, Token token) {
        Assessment assessment = locked(id); actor = access.lockActor(actor); access.requireRead(assessment, actor);
        PracticeSession session = sessions.findByAssessmentIdAndPracticeId(id, practiceId).orElse(null);
        if (session == null || session.getEditor() == null) return;
        if (!session.getEditor().getId().equals(actor.getId()) || !Objects.equals(session.getToken(), token.token())) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "PRACTICE_SESSION_LOST", "This edit session is no longer yours.");
        session.close();
    }

    public PracticeSaved save(Long id, Long practiceId, User actor, PracticeWrite write,
            List<EvidenceSubmissionItemRequest> evidence, List<MultipartFile> files, List<String> fileKeys) throws IOException {
        Assessment assessment = locked(id); actor = access.lockActor(actor);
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

    public AssessmentResponse submit(Long id, User actor, Submit request) {
        Assessment assessment = managed(id, actor);
        editable(assessment);
        boolean active = sessions.findByAssessmentId(id).stream().anyMatch(s -> s.active(Instant.now()));
        if (active && !request.acknowledgeActiveEditors()) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "ACTIVE_EDITORS_ACKNOWLEDGEMENT_REQUIRED", "Editors are active. Confirm submission of the latest saved content; their unsaved work will not be included.");
        var persisted = assessmentService.persistedSharedRequest(assessment);
        var evidence = evidenceService.getEvidenceByAssessment(id, actor);
        evidenceWorkflow.validateRequiredEvidence(persisted, evidence);
        AssessmentResponse before = detail(assessment, actor); before.setEvidence(evidence);
        assessmentService.validateModulePrerequisiteAccess(persisted, before, null, true);
        assessmentService.submitShared(assessment, actor, request.acknowledgeMissingProfile());
        sessions.findByAssessmentId(id).forEach(PracticeSession::close);
        assessment.setMetadataRevision(assessment.getMetadataRevision() + 1);
        return detail(assessment, actor);
    }

    private Assessment managed(Long id, User actor) {
        Assessment assessment = locked(id); actor = access.lockActor(actor); requireShared(assessment); access.requireManager(assessment, actor); return assessment;
    }
    private Practice editablePractice(Assessment assessment, Long practiceId, User actor) {
        requireShared(assessment); editable(assessment);
        if (!access.canRead(assessment, actor)) throw AssessmentAccess.denied("Reading access is required before module assignment can authorize editing.");
        Practice practice = practices.findById(practiceId).orElseThrow(() -> new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "Practice not found."));
        Module module = practice.getModule();
        if (module == null || module.getDimension() == null || !assessment.getMaturityModelId().equals(module.getDimension().getMaturityModel().getId()) || Boolean.FALSE.equals(module.getVisible()))
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "Practice does not belong to this assessment.");
        if (!assignments.existsByAssessmentIdAndModuleIdAndUserId(assessment.getId(), module.getId(), actor.getId()))
            throw AssessmentAccess.denied("Only module assignees may edit this practice. Administrators must assign themselves too.");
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
    private Assessment locked(Long id) { return assessments.findSharedByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("Assessment not found")); }
    private static void requireShared(Assessment assessment) { if (!assessment.isShared()) throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "SHARED_WORKFLOW_REQUIRED", "This assessment is individual work."); }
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
