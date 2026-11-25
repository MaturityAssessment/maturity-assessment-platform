package com.master_thesis.maturity_assessment.assessments.shared;
import org.springframework.data.jpa.repository.*;
import java.util.*;
public interface PracticeSessionRepository extends JpaRepository<PracticeSession, Long> {
    Optional<PracticeSession> findByAssessmentIdAndPracticeId(Long assessmentId, Long practiceId);
    Optional<PracticeSession> findByEditorId(Long editorId);
    List<PracticeSession> findByAssessmentId(Long assessmentId);
    @Modifying @Query("update PracticeSession s set s.editor = null, s.token = null, s.expiresAt = null where s.editor.id = :userId")
    void invalidateUser(Long userId);
}
