package com.master_thesis.maturity_assessment.assessments.shared;

import java.time.*;
import java.util.*;
import com.master_thesis.maturity_assessment.assessments.dto.*;

public final class SharedContracts {
    private SharedContracts() {}
    public record Permissions(boolean canRead, boolean canManage, boolean canSubmit, boolean canEditResponses, boolean canEditAllModules, boolean canDelete, Set<Long> assignedModuleIds) {}
    public record Create(Long maturityModelId, String name, String context, UUID operationKey) {
        public Create(Long maturityModelId, String name, String context) { this(maturityModelId, name, context, UUID.randomUUID()); }
        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void unknown(String field, Object value) { throw new IllegalArgumentException("Unsupported assessment creation field: " + field); }
    }
    public record Metadata(long revision, String name, String context, LocalDate referenceDate, Map<String, String> profilingAnswers) {}
    public record Assign(Set<Long> userIds, Long revision) {}
    public record AssignmentMode(Boolean enabled, Long revision) {}
    public record ModeChanged(AssessmentResponse assessment, State collaboration) {}
    public record Invite(String email, Long organizationId) {}
    public record Invitation(Long id, Long assessmentId, String assessmentName, String email, Long organizationId, String organizationName,
                             String status, Instant expiresAt) {}
    public record Person(Long id, String name, String email, String organizationName) {}
    public record Assignment(Long moduleId, List<Person> people) {}
    public record Occupancy(Long practiceId, Long editorId, String editorName, Instant expiresAt, long revision) {}
    public record Lease(Long practiceId, String token, Instant expiresAt, long revision) {
        @Override public String toString() { return "Lease[practiceId=" + practiceId + ", token=<redacted>, revision=" + revision + "]"; }
    }
    public record Token(String token) {
        @Override public String toString() { return "Token[<redacted>]"; }
    }
    public record PracticeWrite(String token, long revision, Map<String, QuestionResponseRequest> questionResponses, Set<String> respondentUpdatedResponseKeys) {
        @Override public String toString() { return "PracticeWrite[token=<redacted>, revision=" + revision + "]"; }
    }
    public record PracticeSaved(AssessmentResponse assessment, Lease lease) {}
    public record SubmissionReview(AssessmentResponse assessment, List<Occupancy> activeEditors, String reviewToken) {}
    public record Submit(boolean acknowledgeActiveEditors, boolean acknowledgeMissingProfile, String reviewToken) {
        public Submit(boolean acknowledgeActiveEditors, boolean acknowledgeMissingProfile) { this(acknowledgeActiveEditors, acknowledgeMissingProfile, null); }
        public Submit(boolean acknowledgeActiveEditors) { this(acknowledgeActiveEditors, false); }
    }
    public record Contributor(Long userId, String name, String organizationName, boolean accountDeleted,
                              Instant firstContributedAt, Instant lastContributedAt) {}
    public record Contributions(Long moduleId, List<Contributor> people, boolean historicalAttributionIncomplete) {}
    public record State(boolean moduleAssignmentsEnabled, long collaborationRevision, List<Contributions> contributors,
                        List<Assignment> assignments, List<Person> eligiblePeople, List<Invitation> invitations, List<Occupancy> practices) {}
}
