package com.master_thesis.maturity_assessment.assessments.repository;

import com.master_thesis.maturity_assessment.assessments.models.QuestionEvaluation;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface QuestionEvaluationRepository extends JpaRepository<QuestionEvaluation, Long> {
    List<QuestionEvaluation> findByAssessmentIdOrderByIdAsc(Long assessmentId);
    void deleteByAssessmentId(Long assessmentId);

    /** Internal inputs for resolving visible-question progress; never returned to the campaign creator. */
    interface CampaignAnswer {
        Long getAssessmentId();
        Long getQuestionId();
        JsonNode getResponse();
        Integer getChoiceIndex();
    }

    @org.springframework.data.jpa.repository.Query("""
            select e.assessment.id as assessmentId, e.questionId as questionId,
                   e.response as response, e.choiceIndex as choiceIndex
            from QuestionEvaluation e where e.assessment.id in :ids and e.response is not null
            """)
    List<CampaignAnswer> findCampaignAnswersByAssessmentIds(@org.springframework.data.repository.query.Param("ids") java.util.Collection<Long> ids);
}
