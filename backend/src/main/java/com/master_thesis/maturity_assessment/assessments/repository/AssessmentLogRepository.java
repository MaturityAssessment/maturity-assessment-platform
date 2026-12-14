package com.master_thesis.maturity_assessment.assessments.repository;

import com.master_thesis.maturity_assessment.assessments.models.AssessmentLog;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Slice;
import org.springframework.data.repository.Repository;

/** Content snapshots are retained; only a supersession link may be updated. */
public interface AssessmentLogRepository extends Repository<AssessmentLog, Long> {
    @Query(value = "SELECT id FROM assessments WHERE id = :id FOR UPDATE", nativeQuery = true)
    Long lockAssessment(@Param("id") Long id);
    java.util.Optional<AssessmentLog> findTopByAssessmentIdOrderByIdDesc(Long assessmentId);
    @org.springframework.data.jpa.repository.Modifying
    @Query(value = "UPDATE assessment_logs SET consumed_by_id = :current WHERE id = :previous AND consumed_by_id IS NULL", nativeQuery = true)
    void consume(@Param("previous") Long previous, @Param("current") Long current);
    AssessmentLog save(AssessmentLog entry);

    interface QuestionEditor {
        Long getQuestionId();
        Long getUserId();
        String getName();
        String getEmail();
    }

    /** One row per question, independent of activity pagination and later reviewer actions. */
    @Query(value = """
            SELECT DISTINCT ON (target_id) target_id AS "questionId", actor_user_id AS "userId",
                   actor_name AS name, actor_email AS email
            FROM assessment_logs
            WHERE assessment_id = :assessmentId AND consumed_by_id IS NULL
              AND target_type = 'QUESTION' AND actor_role = 'RESPONDENT'
              AND action IN ('ANSWER_ADDED', 'ANSWER_CHANGED', 'ANSWER_REMOVED', 'JUSTIFICATION_CHANGED')
            ORDER BY target_id, occurred_at DESC, id DESC
            """, nativeQuery = true)
    List<QuestionEditor> findLastQuestionEditors(@Param("assessmentId") Long assessmentId);
    /** Rows of [assessmentId, first submission, latest respondent activity] for campaign progress. */
    @Query(value = """
            SELECT assessment_id,
                   MIN(CASE WHEN action = 'ASSESSMENT_SUBMITTED' THEN occurred_at END),
                   MAX(CASE WHEN actor_role = 'RESPONDENT' THEN occurred_at END)
            FROM assessment_logs WHERE assessment_id IN (:ids) GROUP BY assessment_id
            """, nativeQuery = true)
    List<Object[]> findActivityByAssessmentIds(@Param("ids") java.util.Collection<Long> ids);
    @Query("select l from AssessmentLog l where l.assessmentId = :assessmentId and l.consumedById is null order by l.occurredAt desc, l.id desc")
    Slice<AssessmentLog> findByAssessmentIdOrderByOccurredAtDescIdDesc(Long assessmentId, Pageable pageable);
    @Query(value = """
            SELECT l.* FROM assessment_logs l
            WHERE l.consumed_by_id IS NULL AND l.assessment_id = :assessmentId AND (:scoped = false OR (
                (l.target_type = 'QUESTION' AND l.target_id IN (:questionIds)) OR
                (l.target_type = 'EVIDENCE' AND (
                    ((l.before_value ->> 'practiceId')::bigint IN (:practiceIds) AND
                        (CAST(:questionId AS bigint) IS NULL OR coalesce(l.before_value -> 'referencedQuestionIds', '[]'::jsonb) = '[]'::jsonb
                         OR (l.before_value -> 'referencedQuestionIds') @> jsonb_build_array(CAST(:questionId AS bigint)))) OR
                    ((l.after_value ->> 'practiceId')::bigint IN (:practiceIds) AND
                        (CAST(:questionId AS bigint) IS NULL OR coalesce(l.after_value -> 'referencedQuestionIds', '[]'::jsonb) = '[]'::jsonb
                         OR (l.after_value -> 'referencedQuestionIds') @> jsonb_build_array(CAST(:questionId AS bigint))))
                ))
            )) AND (
                :category = 'ALL' OR (:category = 'LIFECYCLE' AND l.action IN ('ASSESSMENT_CREATED','ASSESSMENT_SUBMITTED','ASSESSMENT_RESUBMITTED','ASSESSMENT_RESET','EVALUATION_COMPLETED','CHANGES_REQUESTED','ASSESSMENT_STATUS_CHANGED'))
                OR (:category = 'STATUS_UPDATES' AND l.action IN ('ASSESSMENT_CREATED','ORGANIZATION_ASSESSMENT_CREATED','SHARED_ASSESSMENT_CREATED','CAMPAIGN_PARTICIPATION_ACCEPTED','COLLABORATION_ACCEPTED','MODULE_ASSIGNEES_CHANGED','ASSESSMENT_SUBMITTED','ASSESSMENT_RESUBMITTED','CHANGES_REQUESTED','EVALUATION_COMPLETED'))
                OR (:category = 'EVIDENCE' AND l.target_type = 'EVIDENCE')
                OR (:category = 'RESPONDENT' AND l.actor_role = 'RESPONDENT' AND l.target_type <> 'EVIDENCE' AND NOT l.action IN ('ASSESSMENT_CREATED','ASSESSMENT_SUBMITTED','ASSESSMENT_RESUBMITTED','ASSESSMENT_RESET','EVALUATION_COMPLETED','CHANGES_REQUESTED','ASSESSMENT_STATUS_CHANGED'))
                OR (:category = 'EVALUATOR' AND l.actor_role = 'EVALUATOR' AND l.target_type <> 'EVIDENCE' AND NOT l.action IN ('ASSESSMENT_CREATED','ASSESSMENT_SUBMITTED','ASSESSMENT_RESUBMITTED','ASSESSMENT_RESET','EVALUATION_COMPLETED','CHANGES_REQUESTED','ASSESSMENT_STATUS_CHANGED'))
            ) ORDER BY l.occurred_at DESC, l.id DESC
            """, nativeQuery = true)
    Slice<AssessmentLog> findInScope(@Param("assessmentId") Long assessmentId,
            @Param("questionIds") List<Long> questionIds, @Param("practiceIds") List<Long> practiceIds,
            @Param("questionId") Long questionId, @Param("scoped") boolean scoped, @Param("category") String category, Pageable pageable);
}
