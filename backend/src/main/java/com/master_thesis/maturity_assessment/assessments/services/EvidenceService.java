package com.master_thesis.maturity_assessment.assessments.services;

import com.master_thesis.maturity_assessment.config.CodedResponseStatusException;
import com.master_thesis.maturity_assessment.assessments.dto.EvidenceDTO;
import com.master_thesis.maturity_assessment.assessments.dto.EvidenceSubmissionItemRequest;
import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.assessments.models.AssessmentStatus;
import com.master_thesis.maturity_assessment.assessments.models.Evidence;
import com.master_thesis.maturity_assessment.assessments.models.EvidenceType;
import com.master_thesis.maturity_assessment.assessments.repository.AssessmentRepository;
import com.master_thesis.maturity_assessment.assessments.repository.EvidenceRepository;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.auth.models.UserRole;
import com.master_thesis.maturity_assessment.auth.utils.RoleUtils;
import com.master_thesis.maturity_assessment.campaigns.models.CampaignParticipant;
import com.master_thesis.maturity_assessment.config.ResourceNotFoundException;
import com.master_thesis.maturity_assessment.config.TextLimits;
import com.master_thesis.maturity_assessment.maturity_models.models.Practice;
import com.master_thesis.maturity_assessment.maturity_models.models.Question;
import com.master_thesis.maturity_assessment.maturity_models.repository.PracticeRepository;
import com.master_thesis.maturity_assessment.maturity_models.repository.QuestionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.net.URI;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.IdentityHashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class EvidenceService {
    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.assessments.shared.AssessmentAccess access;

    private static final int MAX_ITEMS_PER_FIELD = 5;

    private final EvidenceRepository evidenceRepository;
    private final FileStorageService fileStorageService;
    private final AssessmentRepository assessmentRepository;
    private final PracticeRepository practiceRepository;
    private final QuestionRepository questionRepository;
    private final AssessmentService assessmentService;
    private final AssessmentAuditService auditService;

    @Value("${app.evidence.max-request-file-size:262144000}")
    private long maxRequestFileSize;

    @Transactional
    public EvidenceDTO uploadEvidence(MultipartFile file, Long assessmentId, Long practiceId, User user, java.time.LocalDate collectedAt) throws IOException {
        throw IndividualAssessmentRetired.error();
    }

    @Transactional
    public EvidenceDTO createFileEvidence(
            MultipartFile file,
            Long assessmentId,
            Long practiceId,
            User user,
            String description,
            java.time.LocalDate collectedAt
    ) throws IOException {
        throw IndividualAssessmentRetired.error();
    }

    @Transactional
    public EvidenceDTO createUrlEvidence(
            Long assessmentId,
            Long practiceId,
            User user,
            String description,
            String url,
            java.time.LocalDate collectedAt
    ) {
        throw IndividualAssessmentRetired.error();
    }

    /** Retired whole-assessment adapter. Use the leased practice command. */
    @Transactional
    public List<EvidenceDTO> synchronizeEvidence(
            Long assessmentId,
            Long maturityModelId,
            User user,
            List<EvidenceSubmissionItemRequest> metadata,
            List<MultipartFile> evidenceFiles,
            List<String> evidenceFileKeys,
            boolean authoritative
    ) throws IOException {
        throw IndividualAssessmentRetired.error();
    }

    @Transactional
    public List<EvidenceDTO> synchronizeCampaignEvidence(
            Long assessmentId,
            Long maturityModelId,
            CampaignParticipant participant,
            List<EvidenceSubmissionItemRequest> metadata,
            List<MultipartFile> evidenceFiles,
            List<String> evidenceFileKeys,
            boolean authoritative
    ) throws IOException {
        throw IndividualAssessmentRetired.error();
    }

    List<EvidenceDTO> synchronizeSharedPractice(Assessment assessment, Practice practice, User actor,
            List<EvidenceSubmissionItemRequest> metadata, List<MultipartFile> files, List<String> keys) throws IOException {
        if (metadata == null || metadata.stream().anyMatch(item -> item == null || !practice.getId().equals(item.getPracticeId())))
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_SNAPSHOT_INVALID", "Evidence must be a complete snapshot of the leased practice only.");
        return synchronizePracticeEvidence(assessment, practice.getId(), actor, metadata, files, keys);
    }

    private List<EvidenceDTO> synchronizePracticeEvidence(Assessment assessment, Long practiceScope, User user,
            List<EvidenceSubmissionItemRequest> metadata, List<MultipartFile> evidenceFiles, List<String> evidenceFileKeys) throws IOException {
        requireTransaction();
        Long assessmentId=assessment.getId(), maturityModelId=assessment.getMaturityModelId();
        List<EvidenceSubmissionItemRequest> items = metadata == null ? List.of() : metadata;
        Map<String, MultipartFile> filesByKey = mapAndValidateFiles(evidenceFiles, evidenceFileKeys);
        List<Evidence> existing = evidenceRepository.findByAssessmentIdOrderByIdAsc(assessmentId).stream()
            .filter(item -> practiceScope.equals(item.getPractice().getId())).toList();
        var auditBefore = auditService.evidence(existing);
        Map<Long, Evidence> existingById = existing.stream()
                .collect(Collectors.toMap(Evidence::getId, evidence -> evidence));

        Map<Long, String> previousGroups = existing.stream().collect(Collectors.toMap(Evidence::getId,
                item -> item.getPractice().getId() + ":" + item.getRequirementCode()));

        // Validate the entire snapshot's references before any file is stored.
        Map<EvidenceSubmissionItemRequest, Set<Question>> references = validateQuestionReferences(items);
        Map<Long, Practice> practices = new HashMap<>();
        for (EvidenceSubmissionItemRequest item : items) {
            practices.computeIfAbsent(item.getPracticeId(), id -> requirePracticeForModel(id, maturityModelId));
        }

        // Check classification, format and source dates before storing any files.
        for (EvidenceSubmissionItemRequest item : items) {
            Evidence previous = item.getEvidenceId() == null ? null : existingById.get(item.getEvidenceId());
            validateRequirement(item, practices.get(item.getPracticeId()), previous);
        }

        List<Evidence> desired = new ArrayList<>();
        Set<Long> retainedIds = new HashSet<>();
        Set<String> referencedFileKeys = new HashSet<>();
        Map<Evidence, String> clientKeysByEvidence = new IdentityHashMap<>();

        for (EvidenceSubmissionItemRequest item : items) {
            if (item == null || item.getPracticeId() == null || item.getType() == null) {
                throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_SNAPSHOT_INVALID", "practiceId and type are required for each evidence item.");
            }

            Practice practice = practices.get(item.getPracticeId());
            Evidence persisted = null;
            if (item.getEvidenceId() != null) {
                persisted = existingById.get(item.getEvidenceId());
                if (persisted == null) {
                    throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_SNAPSHOT_INVALID", "Evidence item does not belong to this assessment: " + item.getEvidenceId());
                }
                if (!retainedIds.add(item.getEvidenceId())) {
                    throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_SNAPSHOT_INVALID", "Duplicate evidenceId: " + item.getEvidenceId());
                }
                if (!persisted.getPractice().getId().equals(item.getPracticeId())) {
                    throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_TYPE_LOCKED", "Persisted evidence cannot be moved to another practice.");
                }
                EvidenceType persistedType = effectiveType(persisted);
                if (persistedType != item.getType()) {
                    throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_TYPE_LOCKED", "Persisted evidence type cannot be changed.");
                }
            }

            Evidence synchronizedItem;
            if (item.getType() == EvidenceType.FILE) {
                MultipartFile replacement = fileForItem(item, persisted, filesByKey, referencedFileKeys);
                if (persisted == null) {
                    synchronizedItem = createFileEntity(
                            replacement,
                            assessment,
                            practice,
                            user,
                            item.getDescription()
                    );
                } else {
                    synchronizedItem = persisted;
                    synchronizedItem.setDescription(normalizeOptionalDescription(item.getDescription()));
                    if (replacement != null) {
                        String previousPath = synchronizedItem.getFilePath();
                        String newPath = storeFileWithRollback(replacement, assessmentId, practice.getId());
                        synchronizedItem.setFileName(replacement.getOriginalFilename());
                        synchronizedItem.setFilePath(newPath);
                        synchronizedItem.setFileSize(replacement.getSize());
                        synchronizedItem.setFileType(replacement.getContentType());
                        scheduleDeleteAfterCommit(previousPath);
                    }
                }
            } else if (item.getType() == EvidenceType.URL) {
                if (item.getItemKey() != null && !item.getItemKey().isBlank()) {
                    throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_UPLOAD_INVALID", "URL evidence cannot reference an uploaded file.");
                }
                if (persisted == null) {
                    synchronizedItem = createUrlEntity(
                            assessment,
                            practice,
                            user,
                            item.getDescription(),
                            item.getUrl()
                    );
                } else {
                    synchronizedItem = persisted;
                    synchronizedItem.setDescription(normalizeOptionalDescription(item.getDescription()));
                    synchronizedItem.setExternalUrl(normalizeAndValidateUrl(item.getUrl()));
                }
            } else if (item.getType() == EvidenceType.TEXT) {
                if ((item.getItemKey() != null && !item.getItemKey().isBlank())
                        || (item.getUrl() != null && !item.getUrl().isBlank())) {
                    throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_SNAPSHOT_INVALID", "Text evidence cannot reference a file or URL.");
                }
                String text = item.getDescription();
                TextLimits.requireAtMost(text, TextLimits.OPEN_ANSWER, "Evidence note");
                if (text == null || text.isBlank()) {
                    throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_NOTE_REQUIRED", "Evidence note must contain text.");
                }
                synchronizedItem = persisted != null ? persisted : new Evidence();
                synchronizedItem.setAssessment(assessment);
                synchronizedItem.setPractice(practice);
                if (persisted == null) {
                    synchronizedItem.setUploadedBy(user);
                }
                synchronizedItem.setEvidenceType(EvidenceType.TEXT);
                synchronizedItem.setDescription(text.trim());
            } else {
                throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_FORMAT_REJECTED", "Unsupported evidence type.");
            }

            if (item.getReferencedQuestionIds() != null) {
                synchronizedItem.getReferencedQuestions().clear();
                synchronizedItem.getReferencedQuestions().addAll(references.get(item));
            }
            synchronizedItem.setRequirementCode(item.getRequirementCode());
            synchronizedItem.setCollectedAt(item.getCollectedAt());
            Evidence saved = evidenceRepository.save(synchronizedItem);
            clientKeysByEvidence.put(saved, item.getClientKey());
            desired.add(saved);
        }

        if (!referencedFileKeys.equals(filesByKey.keySet())) {
            Set<String> unused = new HashSet<>(filesByKey.keySet());
            unused.removeAll(referencedFileKeys);
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_SNAPSHOT_INVALID", "Uploaded files were not referenced by evidence metadata: " + unused);
        }

        validateItemCounts(desired, previousGroups);

        for (Evidence evidence : existing) {
            if (!retainedIds.contains(evidence.getId())) {
                // The aggregate may have been loaded for prerequisite validation.
                // Keep it in sync so CascadeType.ALL cannot re-persist this row.
                if (assessment.getEvidence() != null) assessment.getEvidence().removeIf(item -> evidence.getId().equals(item.getId()));
                evidenceRepository.delete(evidence);
                if (effectiveType(evidence) == EvidenceType.FILE) scheduleDeleteAfterCommit(evidence.getFilePath());
            }
        }

        evidenceRepository.flush();
        auditService.evidenceChanged(assessment, user, auditBefore, desired);
        return desired.stream()
                .sorted(Comparator.comparing(Evidence::getId))
                .map(evidence -> toDTO(evidence, clientKeysByEvidence.get(evidence)))
                .toList();
    }

    private void validateRequirement(EvidenceSubmissionItemRequest item, Practice practice, Evidence previous) {
        String code = item.getRequirementCode();
        var requirement = code == null ? null : practice.getEvidenceRequirements().stream()
                .filter(candidate -> code.equals(candidate.getCode())).findFirst()
                .orElseThrow(() -> new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_SNAPSHOT_INVALID", "Evidence requirement does not belong to this practice: " + code));
        if (requirement != null && !requirement.accepts(item.getType().name())) {
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_FORMAT_REJECTED", "Evidence format is not accepted for requirement: " + requirement.getName());
        }
        boolean changedContent = previous == null
                || (item.getItemKey() != null && !item.getItemKey().isBlank())
                || !java.util.Objects.equals(previous.getRequirementCode(), code)
                || (item.getType() == EvidenceType.URL && !java.util.Objects.equals(previous.getExternalUrl(), item.getUrl()))
                || (item.getType() == EvidenceType.TEXT && !java.util.Objects.equals(previous.getDescription(), item.getDescription()));
        boolean plainNote = item.getType() == EvidenceType.TEXT && code == null;
        if (item.getCollectedAt() == null
                && ((!plainNote && changedContent) || (previous != null && previous.getCollectedAt() != null))) {
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_DATE_INVALID", "collectedAt is required for new, replaced or reclassified evidence other than plain respondent notes; known dates cannot be cleared.");
        }
        if (item.getCollectedAt() != null && item.getCollectedAt().isAfter(java.time.LocalDate.now(java.time.ZoneOffset.UTC))) {
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_DATE_INVALID", "Evidence date cannot be in the future.");
        }
    }

    private Map<EvidenceSubmissionItemRequest, Set<Question>> validateQuestionReferences(
            List<EvidenceSubmissionItemRequest> items
    ) {
        Set<Long> allIds = new LinkedHashSet<>();
        for (EvidenceSubmissionItemRequest item : items) {
            if (item == null || item.getPracticeId() == null || item.getType() == null) {
                throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_SNAPSHOT_INVALID", "practiceId and type are required for each evidence item.");
            }
            List<Long> ids = item.getReferencedQuestionIds();
            if (ids == null) continue;
            Set<Long> unique = new HashSet<>();
            for (Long id : ids) {
                if (id == null || id <= 0 || !unique.add(id)) {
                    throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_REFERENCE_INVALID", "Question references must contain unique positive integer IDs.");
                }
            }
            allIds.addAll(ids);
        }
        Map<Long, Question> questions = allIds.isEmpty() ? Map.of() : questionRepository.findAllById(allIds)
                .stream().collect(Collectors.toMap(Question::getId, question -> question));
        Map<EvidenceSubmissionItemRequest, Set<Question>> result = new IdentityHashMap<>();
        for (EvidenceSubmissionItemRequest item : items) {
            Set<Question> selected = new LinkedHashSet<>();
            for (Long id : item.getReferencedQuestionIds() == null ? List.<Long>of() : item.getReferencedQuestionIds()) {
                Question question = questions.get(id);
                if (question == null || question.getPractice() == null
                        || !item.getPracticeId().equals(question.getPractice().getId())) {
                    throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_REFERENCE_INVALID", "Referenced question must belong to the evidence practice: " + id);
                }
                selected.add(question);
            }
            result.put(item, selected);
        }
        return result;
    }

    @Transactional(readOnly = true)
    public List<EvidenceDTO> getEvidenceByAssessment(Long assessmentId, User user) {
        Assessment assessment = requireViewableAssessment(assessmentId, user);
        return evidenceRepository.findByAssessmentIdOrderByIdAsc(assessment.getId()).stream()
                .map(this::toDTO)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<EvidenceDTO> getEvidenceByAssessment(
            Long assessmentId,
            CampaignParticipant participant
    ) {
        Assessment assessment = requireCampaignRead(assessmentId, participant);
        return evidenceRepository.findByAssessmentIdOrderByIdAsc(assessment.getId()).stream()
                .map(this::toDTO)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<EvidenceDTO> getEvidenceByAssessmentAndPractice(Long assessmentId, Long practiceId, User user) {
        Assessment assessment = requireViewableAssessment(assessmentId, user);
        requirePracticeForModel(practiceId, assessment.getMaturityModelId());
        return evidenceRepository.findByAssessmentIdAndPracticeId(assessmentId, practiceId).stream()
                .map(this::toDTO)
                .toList();
    }

    @Transactional(readOnly = true)
    public Resource downloadEvidence(Long evidenceId, User user) throws IOException {
        Evidence evidence = evidenceRepository.findById(evidenceId)
                .orElseThrow(() -> new ResourceNotFoundException("Evidence not found"));
        requireViewableAssessment(evidence.getAssessment().getId(), user);

        if (effectiveType(evidence) != EvidenceType.FILE) {
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_DOWNLOAD_TYPE", "Only file evidence can be downloaded.");
        }
        return fileStorageService.loadFileAsResource(evidence.getFilePath());
    }

    @Transactional(readOnly = true)
    public Resource downloadEvidence(
            Long evidenceId,
            CampaignParticipant participant
    ) throws IOException {
        Evidence evidence = evidenceRepository.findById(evidenceId)
                .orElseThrow(() -> new ResourceNotFoundException("Evidence not found"));
        requireCampaignRead(evidence.getAssessment().getId(), participant);
        if (effectiveType(evidence) != EvidenceType.FILE) {
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_DOWNLOAD_TYPE", "Only file evidence can be downloaded.");
        }
        return fileStorageService.loadFileAsResource(evidence.getFilePath());
    }

    @Transactional
    public void deleteEvidence(Long evidenceId, User user) {
        throw IndividualAssessmentRetired.error();
    }

    @Transactional
    public void scheduleAssessmentFilesForDeletion(Long assessmentId) {
        requireTransaction();
        for (Evidence evidence : evidenceRepository.findByAssessmentIdOrderByIdAsc(assessmentId)) {
            if (effectiveType(evidence) == EvidenceType.FILE) {
                scheduleDeleteAfterCommit(evidence.getFilePath());
            }
        }
    }

    @Transactional
    public void clearEvidenceForDraft(Long assessmentId, User user) {
        throw IndividualAssessmentRetired.error();
    }

    private Map<String, MultipartFile> mapAndValidateFiles(
            List<MultipartFile> evidenceFiles,
            List<String> evidenceFileKeys
    ) {
        List<MultipartFile> files = evidenceFiles == null ? List.of() : evidenceFiles;
        List<String> keys = evidenceFileKeys == null ? List.of() : evidenceFileKeys;
        if (files.size() != keys.size()) {
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_UPLOAD_INVALID", "Each uploaded evidence file must have exactly one evidenceFileKey.");
        }

        long totalSize = 0L;
        Map<String, MultipartFile> byKey = new LinkedHashMap<>();
        for (int i = 0; i < files.size(); i++) {
            MultipartFile file = files.get(i);
            String key = keys.get(i);
            if (file == null || file.isEmpty() || key == null || key.isBlank()) {
                throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_UPLOAD_INVALID", "Evidence files and evidenceFileKey values cannot be empty.");
            }
            if (byKey.putIfAbsent(key, file) != null) {
                throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_UPLOAD_INVALID", "Duplicate evidenceFileKey: " + key);
            }
            fileStorageService.validateFile(file);
            totalSize += file.getSize();
            if (totalSize > maxRequestFileSize) {
                throw new ResponseStatusException(
                        HttpStatus.PAYLOAD_TOO_LARGE,
                        "New evidence uploads cannot exceed 250MB in one request."
                );
            }
        }
        return byKey;
    }

    private MultipartFile fileForItem(
            EvidenceSubmissionItemRequest item,
            Evidence persisted,
            Map<String, MultipartFile> filesByKey,
            Set<String> referencedFileKeys
    ) {
        String itemKey = item.getItemKey();
        if (itemKey == null || itemKey.isBlank()) {
            if (persisted == null) {
                throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_UPLOAD_INVALID", "itemKey is required for new FILE evidence.");
            }
            return null;
        }
        if (!referencedFileKeys.add(itemKey)) {
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_UPLOAD_INVALID", "Duplicate FILE evidence itemKey: " + itemKey);
        }
        MultipartFile file = filesByKey.get(itemKey);
        if (file == null) {
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_UPLOAD_INVALID", "Missing uploaded file for itemKey: " + itemKey);
        }
        return file;
    }

    private Evidence createFileEntity(
            MultipartFile file,
            Assessment assessment,
            Practice practice,
            User user,
            String description
    ) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_FILE_REQUIRED", "Evidence file is required for FILE evidence.");
        }
        fileStorageService.validateFile(file);
        String filePath = storeFileWithRollback(file, assessment.getId(), practice.getId());

        Evidence evidence = new Evidence();
        evidence.setAssessment(assessment);
        evidence.setPractice(practice);
        evidence.setEvidenceType(EvidenceType.FILE);
        evidence.setDescription(normalizeOptionalDescription(description));
        evidence.setExternalUrl(null);
        evidence.setFileName(file.getOriginalFilename());
        evidence.setFilePath(filePath);
        evidence.setFileSize(file.getSize());
        evidence.setFileType(file.getContentType());
        evidence.setUploadedBy(user);
        return evidence;
    }

    private Evidence createUrlEntity(
            Assessment assessment,
            Practice practice,
            User user,
            String description,
            String url
    ) {
        Evidence evidence = new Evidence();
        evidence.setAssessment(assessment);
        evidence.setPractice(practice);
        evidence.setEvidenceType(EvidenceType.URL);
        evidence.setDescription(normalizeOptionalDescription(description));
        evidence.setExternalUrl(normalizeAndValidateUrl(url));
        // Preserve compatibility with schemas where these columns originated as NOT NULL.
        evidence.setFileName("external-url");
        evidence.setFilePath("external-url");
        evidence.setFileSize(0L);
        evidence.setFileType("URL");
        evidence.setUploadedBy(user);
        return evidence;
    }

    private void requireRoomForEvidence(Long assessmentId, Long practiceId) {
        if (evidenceRepository.findByAssessmentIdAndPracticeId(assessmentId, practiceId).stream()
                .filter(item -> item.getRequirementCode() == null).count()
                >= MAX_ITEMS_PER_FIELD) {
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_GROUP_LIMIT", "Additional supporting evidence can contain at most five items.");
        }
    }

    private void validateItemCounts(List<Evidence> evidenceItems, Map<Long, String> previousGroups) {
        Map<String, Integer> counts = new HashMap<>();
        Set<String> groupsWithNewItems = new HashSet<>();
        for (Evidence evidence : evidenceItems) {
            String group = evidence.getPractice().getId() + ":" + evidence.getRequirementCode();
            counts.merge(group, 1, Integer::sum);
            if (!group.equals(previousGroups.get(evidence.getId()))) groupsWithNewItems.add(group);
        }
        for (String group : groupsWithNewItems) {
            if (counts.get(group) > MAX_ITEMS_PER_FIELD) {
                throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_GROUP_LIMIT", "Each evidence requirement or additional-evidence group can contain at most five items.");
            }
        }
    }

    private Assessment requireCampaignRead(Long assessmentId, CampaignParticipant participant) {
        Assessment assessment = assessmentRepository.findById(assessmentId)
            .orElseThrow(() -> new ResourceNotFoundException("Assessment not found"));
        access.requireRead(assessment, participant == null ? null : participant.getUser());
        if (participant == null || assessment.getCampaignParticipant() == null
                || !assessment.getCampaignParticipant().getId().equals(participant.getId()))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Assessment access denied.");
        return assessment;
    }

    private Assessment requireViewableAssessment(Long assessmentId, User user) {
        return assessmentService.requireReadableAssessment(assessmentId, user);
    }

    private Practice requirePracticeForModel(Long practiceId, Long maturityModelId) {
        Practice practice = practiceRepository.findById(practiceId)
                .orElseThrow(() -> new ResourceNotFoundException("Practice not found"));
        Long practiceModelId = practice != null
                && practice.getModule() != null
                && practice.getModule().getDimension() != null
                && practice.getModule().getDimension().getMaturityModel() != null
                ? practice.getModule().getDimension().getMaturityModel().getId()
                : null;
        if (maturityModelId == null || !maturityModelId.equals(practiceModelId)) {
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_SNAPSHOT_INVALID", "Evidence practice does not belong to the assessment maturity model.");
        }
        if (practice.getModule() != null && Boolean.FALSE.equals(practice.getModule().getVisible())) {
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_HIDDEN_MODULE", "Evidence cannot be attached to a hidden module.");
        }
        return practice;
    }

    private EvidenceType effectiveType(Evidence evidence) {
        return evidence.getEvidenceType() != null ? evidence.getEvidenceType() : EvidenceType.FILE;
    }

    private EvidenceDTO toDTO(Evidence evidence) {
        return toDTO(evidence, null);
    }

    private EvidenceDTO toDTO(Evidence evidence, String clientKey) {
        EvidenceType evidenceType = effectiveType(evidence);
        return EvidenceDTO.builder()
                .id(evidence.getId())
                .clientKey(clientKey)
                .assessmentId(evidence.getAssessment().getId())
                .practiceId(evidence.getPractice().getId())
                .requirementCode(evidence.getRequirementCode())
                .collectedAt(evidence.getCollectedAt())
                .referencedQuestionIds(evidence.getReferencedQuestions().stream()
                        .map(Question::getId).sorted().toList())
                .description(evidence.getDescription() == null ? "" : evidence.getDescription())
                .evidenceType(evidenceType)
                .fileName(evidence.getFileName())
                .fileSize(evidence.getFileSize())
                .fileType(evidence.getFileType())
                .url(evidence.getExternalUrl())
                .createdAt(evidence.getUploadedAt())
                .downloadUrl(evidenceType == EvidenceType.FILE
                        ? "/api/v1/evidence/" + evidence.getId() + "/download"
                        : null)
                .build();
    }

    private String normalizeOptionalDescription(String description) {
        TextLimits.requireAtMost(description, TextLimits.SHORT_GUIDANCE, "Evidence description");
        if (description == null) {
            return null;
        }
        String trimmed = description.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private String normalizeAndValidateUrl(String url) {
        if (url == null || url.trim().isEmpty()) {
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_HTTPS_REQUIRED", "Evidence URL is required for URL evidence.");
        }
        String trimmed = url.trim();
        TextLimits.requireAtMost(trimmed, 1_000, "Evidence URL");
        try {
            URI parsed = URI.create(trimmed);
            if (!"https".equalsIgnoreCase(parsed.getScheme())
                    || parsed.getHost() == null
                    || parsed.getHost().isBlank()) {
                throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_HTTPS_REQUIRED", "Evidence URL must be a valid https:// URL.");
            }
        } catch (IllegalArgumentException ex) {
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "EVIDENCE_HTTPS_REQUIRED", "Evidence URL must start with https://.");
        }
        return trimmed;
    }

    private String storeFileWithRollback(MultipartFile file, Long assessmentId, Long practiceId) throws IOException {
        String path = fileStorageService.storeFile(file, assessmentId, practiceId);
        registerRollbackDeletion(path);
        return path;
    }

    private void registerRollbackDeletion(String filePath) {
        if (filePath == null || filePath.isBlank()) {
            return;
        }
        requireTransaction();
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) {
                    deleteFileQuietly(filePath);
                }
            }
        });
    }

    private void scheduleDeleteAfterCommit(String filePath) {
        if (filePath == null || filePath.isBlank() || "external-url".equals(filePath)) {
            return;
        }
        requireTransaction();
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                deleteFileQuietly(filePath);
            }
        });
    }

    private void deleteFileQuietly(String filePath) {
        try {
            fileStorageService.deleteFile(filePath);
        } catch (IOException ex) {
            log.warn("Could not delete evidence file {}", filePath, ex);
        }
    }

    private void requireTransaction() {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            throw new IllegalStateException("Evidence synchronization requires an active transaction.");
        }
    }

}
