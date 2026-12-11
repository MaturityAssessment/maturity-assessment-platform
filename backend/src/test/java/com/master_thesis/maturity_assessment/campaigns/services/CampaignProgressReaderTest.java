package com.master_thesis.maturity_assessment.campaigns.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.assessments.models.AssessmentStatus;
import com.master_thesis.maturity_assessment.assessments.repository.AssessmentLogRepository;
import com.master_thesis.maturity_assessment.assessments.repository.QuestionEvaluationRepository;
import com.master_thesis.maturity_assessment.assessments.repository.QuestionEvaluationRepository.CampaignAnswer;
import com.master_thesis.maturity_assessment.campaigns.models.CampaignInvitationStatus;
import com.master_thesis.maturity_assessment.campaigns.models.CampaignParticipant;
import com.master_thesis.maturity_assessment.maturity_models.models.MaturityModel;
import com.master_thesis.maturity_assessment.maturity_models.models.Dimension;
import com.master_thesis.maturity_assessment.maturity_models.models.Module;
import com.master_thesis.maturity_assessment.maturity_models.models.Practice;
import com.master_thesis.maturity_assessment.maturity_models.models.Question;
import com.master_thesis.maturity_assessment.maturity_models.models.BranchingRule;
import com.master_thesis.maturity_assessment.maturity_models.dto.DependencyCondition;
import org.junit.jupiter.api.Test;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CampaignProgressReaderTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final QuestionEvaluationRepository evaluations = mock(QuestionEvaluationRepository.class);
    private final AssessmentLogRepository logs = mock(AssessmentLogRepository.class);
    private final CampaignProgressReader reader = new CampaignProgressReader(evaluations, logs, mapper);

    private static CampaignParticipant target(CampaignInvitationStatus status, AssessmentStatus assessmentStatus) {
        CampaignParticipant participant = new CampaignParticipant();
        participant.setCampaign(new com.master_thesis.maturity_assessment.campaigns.models.Campaign());participant.setAcceptedRound(1);
        participant.setInvitationStatus(status);
        if (assessmentStatus != null) {
            Assessment assessment = new Assessment();
            assessment.setId(1L);
            assessment.setStatus(assessmentStatus);
            participant.setAssessment(assessment);
        }
        return participant;
    }

    @Test
    void derivesStagesFromInvitationAndAssessmentState() {
        assertEquals("waiting", CampaignProgressReader.stage(target(CampaignInvitationStatus.PENDING, null)));
        assertEquals("answering", CampaignProgressReader.stage(target(CampaignInvitationStatus.ACCEPTED, AssessmentStatus.DRAFT)));
        assertEquals("review", CampaignProgressReader.stage(target(CampaignInvitationStatus.ACCEPTED, AssessmentStatus.PENDING_REVIEW)));
        assertEquals("returned", CampaignProgressReader.stage(target(CampaignInvitationStatus.ACCEPTED, AssessmentStatus.CHANGES_REQUESTED)));
        assertEquals("completed", CampaignProgressReader.stage(target(CampaignInvitationStatus.ACCEPTED, AssessmentStatus.COMPLETED)));
        assertEquals("closed", CampaignProgressReader.stage(target(CampaignInvitationStatus.DECLINED, null)));
        CampaignParticipant rejected = target(CampaignInvitationStatus.PENDING, AssessmentStatus.DRAFT);
        rejected.setRecipientRejected(true);
        assertEquals("closed", CampaignProgressReader.stage(rejected));
    }

    @Test
    void countsEveryStageInReadingOrder() {
        Map<String, Long> counts = CampaignProgressReader.stageCounts(List.of(
                target(CampaignInvitationStatus.PENDING, null),
                target(CampaignInvitationStatus.PENDING, null),
                target(CampaignInvitationStatus.ACCEPTED, AssessmentStatus.COMPLETED)));
        assertEquals(List.of("completed", "review", "returned", "answering", "waiting", "closed"), List.copyOf(counts.keySet()));
        assertEquals(1L, counts.get("completed"));
        assertEquals(2L, counts.get("waiting"));
        assertEquals(0L, counts.get("closed"));
    }

    @Test
    void excludesHiddenModulesFromQuestionTotals() {
        Practice visiblePractice = practice(question(1L), question(2L));
        Practice hiddenPractice = practice(question(3L), question(4L));
        Module visible = new Module(); visible.setPractices(List.of(visiblePractice));
        Module hidden = new Module(); hidden.setVisible(false); hidden.setPractices(List.of(hiddenPractice));
        Dimension dimension = new Dimension(); dimension.setModules(List.of(visible, hidden));
        MaturityModel model = new MaturityModel(); model.setDimensions(List.of(dimension));
        when(evaluations.findCampaignAnswersByAssessmentIds(List.of(10L))).thenReturn(List.of(
                answer(10L, 1L, false, null), answer(10L, 2L, 0, null), answer(10L, 3L, "stale hidden answer", null)));

        assertEquals(new CampaignProgressReader.QuestionCounts(2, 2), reader.questionCounts(model, List.of(10L)).get(10L));
    }

    @Test
    void resolvesConditionalTotalsSeparatelyForEachAssessmentAndIgnoresInactiveAnswers() {
        Question parent = question(1L);
        Question child = question(2L); child.setDependsOnQuestion(parent); child.setDependencyCondition(DependencyCondition.affirmative());
        child.setHiddenScore(0.5); // A hidden default is not an answerable question.
        MaturityModel model = model(practice(parent, child));
        List<Long> ids = List.of(10L, 11L, 12L);
        when(evaluations.findCampaignAnswersByAssessmentIds(ids)).thenReturn(List.of(
                answer(10L, 1L, true, null), answer(10L, 2L, "answer", null),
                answer(11L, 1L, false, null), answer(11L, 2L, "stale inactive answer", null)));

        var counts = reader.questionCounts(model, ids);

        assertEquals(new CampaignProgressReader.QuestionCounts(2, 2), counts.get(10L));
        assertEquals(new CampaignProgressReader.QuestionCounts(1, 1), counts.get(11L));
        assertEquals(new CampaignProgressReader.QuestionCounts(0, 1), counts.get(12L));
        verify(evaluations).findCampaignAnswersByAssessmentIds(ids);
    }

    @Test
    void branchingUsesChoiceIdentityAndSuppressesDescendantsOfInactiveQuestions() throws Exception {
        Question choice = question(1L); choice.setType("multiple_choice");
        choice.setChoiceOptions("""
                [{"id":"a","label":"A","score":0.5},{"id":"b","label":"B","score":0.5}]
                """);
        Question child = question(2L); child.setBranchingRule(new BranchingRule(1, mapper.readTree("""
                {"kind":"parent","code":"Q1","predicate":{"kind":"in","values":["b"]}}
                """)));
        Question descendant = question(3L); descendant.setDependsOnQuestion(child);
        MaturityModel model = model(practice(choice, child, descendant));
        List<Long> ids = List.of(10L, 11L);
        when(evaluations.findCampaignAnswersByAssessmentIds(ids)).thenReturn(List.of(
                answer(10L, 1L, 0.5, 1), answer(10L, 2L, true, null),
                answer(11L, 1L, 0.5, 0), answer(11L, 2L, true, null), answer(11L, 3L, true, null)));

        var counts = reader.questionCounts(model, ids);

        assertEquals(new CampaignProgressReader.QuestionCounts(2, 3), counts.get(10L));
        assertEquals(new CampaignProgressReader.QuestionCounts(1, 1), counts.get(11L));
    }

    @Test
    void nullAndBlankResponsesAreUnansweredWhileNotApplicableIsAnswered() {
        MaturityModel model = model(practice(question(1L), question(2L), question(3L)));
        when(evaluations.findCampaignAnswersByAssessmentIds(List.of(10L))).thenReturn(List.of(
                answer(10L, 1L, null, null), answer(10L, 2L, "  ", null),
                answer(10L, 3L, Map.of("notApplicable", true), null)));

        assertEquals(new CampaignProgressReader.QuestionCounts(1, 3), reader.questionCounts(model, List.of(10L)).get(10L));
    }

    @Test
    void readsActivityWithoutQueryingForEmptyInput() {
        assertTrue(reader.questionCounts(null, List.of()).isEmpty());
        assertTrue(reader.activity(List.of()).isEmpty());
        verifyNoInteractions(evaluations, logs);

        Instant submitted = Instant.parse("2026-11-27T10:00:00Z");
        when(logs.findActivityByAssessmentIds(List.of(4L))).thenReturn(List.<Object[]>of(new Object[]{4L, Timestamp.from(submitted), null}));
        CampaignProgressReader.Activity activity = reader.activity(List.of(4L)).get(4L);
        assertEquals(submitted, activity.firstSubmittedAt());
        assertNull(activity.lastRespondentActivityAt());
    }

    private Question question(Long id) {
        Question question = new Question(); question.setId(id); question.setCode("Q" + id); question.setType("boolean");
        return question;
    }

    private Practice practice(Question... questions) {
        Practice practice = new Practice(); practice.setQuestions(List.of(questions));
        for (Question question : questions) question.setPractice(practice);
        return practice;
    }

    private MaturityModel model(Practice practice) {
        Module module = new Module(); module.setPractices(List.of(practice));
        Dimension dimension = new Dimension(); dimension.setModules(List.of(module));
        MaturityModel model = new MaturityModel(); model.setDimensions(List.of(dimension));
        return model;
    }

    private CampaignAnswer answer(Long assessmentId, Long questionId, Object value, Integer choiceIndex) {
        return new StoredAnswer(assessmentId, questionId, mapper.valueToTree(value), choiceIndex);
    }

    private record StoredAnswer(Long assessmentId, Long questionId, JsonNode response, Integer choiceIndex) implements CampaignAnswer {
        public Long getAssessmentId() { return assessmentId; }
        public Long getQuestionId() { return questionId; }
        public JsonNode getResponse() { return response; }
        public Integer getChoiceIndex() { return choiceIndex; }
    }
}
