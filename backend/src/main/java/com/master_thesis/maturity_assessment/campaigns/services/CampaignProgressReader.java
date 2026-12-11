package com.master_thesis.maturity_assessment.campaigns.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.assessments.models.AssessmentStatus;
import com.master_thesis.maturity_assessment.assessments.repository.AssessmentLogRepository;
import com.master_thesis.maturity_assessment.assessments.repository.QuestionEvaluationRepository;
import com.master_thesis.maturity_assessment.campaigns.models.CampaignInvitationStatus;
import com.master_thesis.maturity_assessment.campaigns.models.CampaignParticipant;
import com.master_thesis.maturity_assessment.maturity_models.models.MaturityModel;
import com.master_thesis.maturity_assessment.maturity_models.models.Practice;
import com.master_thesis.maturity_assessment.maturity_models.services.QuestionBranching;
import com.master_thesis.maturity_assessment.maturity_models.services.QuestionDependencies.Answer;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * Progress facts a campaign creator may see: counts, dates and stages only, never answers or evidence.
 */
@Component
@RequiredArgsConstructor
public class CampaignProgressReader {
    /** Stage keys shared with the frontend, in reading order. */
    public static final List<String> STAGES = List.of("completed", "review", "returned", "answering", "waiting", "closed");
    private static final Set<CampaignInvitationStatus> CLOSED = Set.of(
            CampaignInvitationStatus.DECLINED, CampaignInvitationStatus.REVOKED, CampaignInvitationStatus.ACCOUNT_REJECTED);

    private final QuestionEvaluationRepository evaluations;
    private final AssessmentLogRepository logs;
    private final ObjectMapper mapper;

    public record Activity(Instant firstSubmittedAt, Instant lastRespondentActivityAt) {}
    public record QuestionCounts(long answeredQuestionCount, int totalQuestionCount) {}

    public static String stage(CampaignParticipant participant) {
        if (participant.isRecipientRejected() || participant.getRevokedAt() != null || CLOSED.contains(participant.getInvitationStatus())) return "closed";
        if (!participant.isIncluded()) return "closed";
        if (!CampaignReportScope.accepted(participant) && participant.getCampaign().getKind() != com.master_thesis.maturity_assessment.campaigns.models.CampaignKind.LEGACY_ARCHIVE) return "waiting";
        Assessment assessment = participant.getAssessment();
        if (assessment == null) return "waiting";
        AssessmentStatus status = assessment.getStatus();
        if (status == AssessmentStatus.COMPLETED) return "completed";
        if (status == AssessmentStatus.PENDING_REVIEW) return "review";
        if (status == AssessmentStatus.CHANGES_REQUESTED) return "returned";
        return "answering";
    }

    public static Map<String, Long> stageCounts(Collection<CampaignParticipant> participants) {
        Map<String, Long> counts = new LinkedHashMap<>();
        STAGES.forEach(stage -> counts.put(stage, 0L));
        participants.stream().filter(CampaignReportScope::included).forEach(participant -> counts.merge(stage(participant), 1L, Long::sum));
        return counts;
    }

    /** Both counts use the same visible questions and the assessment flow's branching rules. */
    public Map<Long, QuestionCounts> questionCounts(MaturityModel model, Collection<Long> assessmentIds) {
        Map<Long, QuestionCounts> counts = new HashMap<>();
        if (assessmentIds.isEmpty()) return counts;
        Map<Long, Map<Long, Answer>> answersByAssessment = new HashMap<>();
        for (var row : evaluations.findCampaignAnswersByAssessmentIds(assessmentIds)) {
            var response = row.getResponse();
            if (response == null || response.isNull() || response.isTextual() && response.textValue().isBlank()) continue;
            answersByAssessment.computeIfAbsent(row.getAssessmentId(), ignored -> new HashMap<>())
                    .put(row.getQuestionId(), new Answer(mapper.convertValue(response, Object.class), row.getChoiceIndex()));
        }
        List<Practice> practices = model == null || model.getDimensions() == null ? List.of()
                : model.getDimensions().stream()
                .flatMap(dimension -> dimension.getModules() == null ? java.util.stream.Stream.empty() : dimension.getModules().stream())
                .filter(module -> !Boolean.FALSE.equals(module.getVisible()))
                .flatMap(module -> module.getPractices() == null ? java.util.stream.Stream.empty() : module.getPractices().stream())
                .toList();
        for (Long assessmentId : assessmentIds) {
            Map<Long, Answer> answers = answersByAssessment.getOrDefault(assessmentId, Map.of());
            long answered = 0;
            int total = 0;
            for (Practice practice : practices) {
                if (practice.getQuestions() == null) continue;
                var visibility = QuestionBranching.resolve(practice.getQuestions(), answers::get, mapper);
                for (var question : practice.getQuestions()) {
                    if (!Boolean.TRUE.equals(visibility.get(question))) continue;
                    total++;
                    if (answers.containsKey(question.getId())) answered++;
                }
            }
            counts.put(assessmentId, new QuestionCounts(answered, total));
        }
        return counts;
    }

    public Map<Long, Activity> activity(Collection<Long> assessmentIds) {
        Map<Long, Activity> activity = new HashMap<>();
        if (assessmentIds.isEmpty()) return activity;
        for (Object[] row : logs.findActivityByAssessmentIds(assessmentIds)) {
            activity.put(((Number) row[0]).longValue(), new Activity(toInstant(row[1]), toInstant(row[2])));
        }
        return activity;
    }

    public static List<Long> assessmentIds(Collection<CampaignParticipant> participants) {
        return participants.stream().map(CampaignParticipant::getAssessment).filter(Objects::nonNull).map(Assessment::getId).filter(Objects::nonNull).toList();
    }

    static Instant toInstant(Object value) {
        if (value == null) return null;
        if (value instanceof Instant instant) return instant;
        if (value instanceof OffsetDateTime offset) return offset.toInstant();
        if (value instanceof java.sql.Timestamp timestamp) return timestamp.toInstant();
        if (value instanceof LocalDateTime local) return local.toInstant(ZoneOffset.UTC);
        throw new IllegalArgumentException("Unsupported timestamp type: " + value.getClass().getName());
    }
}
