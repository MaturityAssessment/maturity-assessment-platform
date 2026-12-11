package com.master_thesis.maturity_assessment.assessments.services;

import com.fasterxml.jackson.databind.JsonNode;
import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.assessments.shared.SharedContracts.*;
import com.master_thesis.maturity_assessment.auth.models.User;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;

@Service @RequiredArgsConstructor
public class ModuleContributionService {
    private final JdbcTemplate jdbc;
    private static final Set<String> ANSWERS = Set.of("ANSWER_ADDED","ANSWER_CHANGED","ANSWER_REMOVED","JUSTIFICATION_CHANGED");
    private static final Set<String> EVIDENCE = Set.of("EVIDENCE_ADDED","EVIDENCE_CHANGED","EVIDENCE_REMOVED");

    /** Called before audit consolidation, only after an actual respondent content diff. */
    @Transactional(propagation=Propagation.MANDATORY)
    public void project(Assessment assessment, User actor, String role, String action, Long target,
                        JsonNode before, JsonNode after, Instant at) {
        if (!"RESPONDENT".equals(role) || (!ANSWERS.contains(action) && !EVIDENCE.contains(action))) return;
        Long practiceId = EVIDENCE.contains(action) ? practiceId(after != null && !after.isNull() ? after : before) : null;
        List<Long> modules = jdbc.queryForList(ANSWERS.contains(action) ? """
            SELECT p.module_id FROM questions q JOIN practices p ON p.id=q.practice_id
            JOIN modules m ON m.id=p.module_id JOIN dimensions d ON d.id=m.dimension_id
            WHERE q.id=? AND d.maturity_model_id=?
            """ : """
            SELECT p.module_id FROM practices p JOIN modules m ON m.id=p.module_id
            JOIN dimensions d ON d.id=m.dimension_id WHERE p.id=? AND d.maturity_model_id=?
            """, Long.class, ANSWERS.contains(action) ? target : practiceId, assessment.getMaturityModelId());
        if (modules.isEmpty()) throw new IllegalStateException("Committed contribution must belong to its assessment model");
        jdbc.update("""
            INSERT INTO assessment_module_contributors(assessment_id,module_id,actor_user_id_snapshot,
                actor_name_snapshot,actor_organization_name_snapshot,first_contributed_at,last_contributed_at,source)
            VALUES(?,?,?,?,?,?,?,'LIVE') ON CONFLICT(assessment_id,module_id,actor_user_id_snapshot)
            DO UPDATE SET first_contributed_at=least(assessment_module_contributors.first_contributed_at,excluded.first_contributed_at),
                last_contributed_at=greatest(assessment_module_contributors.last_contributed_at,excluded.last_contributed_at),
                actor_name_snapshot=excluded.actor_name_snapshot,actor_organization_name_snapshot=excluded.actor_organization_name_snapshot
            """,assessment.getId(),modules.getFirst(),actor.getId(),Objects.toString(actor.getName(),""),
                actor.getOrganization()==null ? "" : actor.getOrganization().getName(),Timestamp.from(at),Timestamp.from(at));
    }
    private Long practiceId(JsonNode snapshot) {
        return snapshot != null && snapshot.hasNonNull("practiceId") ? snapshot.get("practiceId").longValue() : null;
    }

    @Transactional(readOnly=true)
    public List<Contributions> read(Long assessmentId) {
        Map<Long,List<Contributor>> people=new LinkedHashMap<>();
        jdbc.query("""
            SELECT c.*,u.id AS live_user_id,coalesce(u.name,c.actor_name_snapshot) AS display_name,
                coalesce(o.name,c.actor_organization_name_snapshot) AS display_organization
            FROM assessment_module_contributors c LEFT JOIN users u ON u.id=c.actor_user_id_snapshot
            LEFT JOIN organizations o ON o.id=u.organization_id WHERE c.assessment_id=?
            ORDER BY c.module_id,c.first_contributed_at,c.actor_user_id_snapshot
            """,rs->{ people.computeIfAbsent(rs.getLong("module_id"),k->new ArrayList<>()).add(new Contributor(
                rs.getLong("actor_user_id_snapshot"),rs.getString("display_name"),rs.getString("display_organization"),
                rs.getObject("live_user_id")==null,rs.getTimestamp("first_contributed_at").toInstant(),rs.getTimestamp("last_contributed_at").toInstant())); },assessmentId);
        Set<Long> gaps=new HashSet<>(jdbc.queryForList("SELECT module_id FROM assessment_module_contribution_gaps WHERE assessment_id=?",Long.class,assessmentId));
        SortedSet<Long> modules=new TreeSet<>(people.keySet()); modules.addAll(gaps);
        return modules.stream().map(id->new Contributions(id,people.getOrDefault(id,List.of()),gaps.contains(id))).toList();
    }

    /** Email-free identities for distinct campaign-wide metrics; contribution grants no access. */
    @Transactional(readOnly=true)
    public Set<Long> savedActorIds(Long assessmentId) {
        return new HashSet<>(jdbc.queryForList("SELECT DISTINCT actor_user_id_snapshot FROM assessment_module_contributors WHERE assessment_id=?",Long.class,assessmentId));
    }

    /** Plan 05 can count historical contributors without loading assessment logs. */
    @Transactional(readOnly=true)
    public long count(Long assessmentId) {
        return jdbc.queryForObject("SELECT count(DISTINCT actor_user_id_snapshot) FROM assessment_module_contributors WHERE assessment_id=?",Long.class,assessmentId);
    }
}
