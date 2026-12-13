package com.master_thesis.maturity_assessment.assessments.services;

import com.master_thesis.maturity_assessment.assessments.models.*;
import com.master_thesis.maturity_assessment.maturity_models.models.Dimension;
import com.master_thesis.maturity_assessment.maturity_models.models.Practice;
import com.master_thesis.maturity_assessment.maturity_models.models.Module;
import com.master_thesis.maturity_assessment.maturity_models.models.ScoreLimit;
import com.master_thesis.maturity_assessment.maturity_models.services.ScoreLimits;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.TestPropertySource;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** Requires an explicitly configured disposable database: Hibernate creates its schema. */
@DataJpaTest(showSql = false)
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@TestPropertySource(properties = {"spring.jpa.hibernate.ddl-auto=create-drop", "spring.flyway.enabled=false"})
@EnabledIfEnvironmentVariable(named = "GATING_PERSISTENCE_TEST", matches = "true")
class GatingPersistenceIntegrationTest {
    @Autowired EntityManager entities;

    @Test
    void completionThresholdsAndWithheldSnapshotSurviveReload() throws Exception {
        Dimension dimension = new Dimension();
        dimension.setDimensionId("D1"); dimension.setName("Dimension");
        dimension.setCompletionGatingMetadata(new com.master_thesis.maturity_assessment.maturity_models.models.GatingRuleMetadata("Completion", "Enough visible inputs"));
        dimension.setMinimumCoverage(82.5); dimension.setMinimumIncludedCount(60.0);
        var rule = new com.master_thesis.maturity_assessment.maturity_models.models.ChildStateGatingRule("any", "withheld", "flagForReview");
        dimension.setChildStateGatingRules(List.of(rule));
        var conditional = new com.fasterxml.jackson.databind.ObjectMapper().readValue("""
                {"version":1,"name":"Weak score review","description":"Check low scores","effect":"flagForReview","when":{"kind":"and","conditions":[
                  {"kind":"children","quantifier":"any","selection":{"codes":["D1.M1"]},"where":{"kind":"and","conditions":[
                    {"kind":"comparison","field":"score","operator":"<","right":{"kind":"literal","value":0.5}}
                  ]}}
                ]}}
                """, com.master_thesis.maturity_assessment.maturity_models.models.ConditionalGatingRule.class);
        dimension.setConditionalGatingRules(List.of(conditional));
        var limits = List.of(new ScoreLimit("floor", 0.255, rule, null), new ScoreLimit("ceiling", 0.755, null, conditional));
        dimension.setScoreLimits(limits);
        entities.persist(dimension);
        Module module = new Module(); module.setCode("M1"); module.setName("Module"); module.setDimension(dimension);
        module.setMinimumCoverage(90.0); module.setMinimumIncludedCount(75.0); entities.persist(module);
        Practice practice = new Practice(); practice.setCode("P1"); practice.setName("Practice"); practice.setModule(module);
        practice.setMinimumCoverage(99.0); practice.setMinimumIncludedCount(80.0); entities.persist(practice);
        module.setChildStateGatingRules(List.of(rule)); module.setScoreLimits(List.of(limits.getFirst()));
        practice.setChildStateGatingRules(List.of(rule)); practice.setScoreLimits(List.of(limits.getFirst()));
        var snapshot = new AssessmentElementResult("practice", "D1", "M1", "P1", null, null, "Practice",
                "withheld", null, 50, 25);
        Assessment assessment = new Assessment();
        assessment.setStatus(AssessmentStatus.COMPLETED); assessment.setScoreState("withheld");
        assessment.setCoverage(0.0); assessment.setIncludedCount(0.0); assessment.setElementResults(List.of(snapshot));
        entities.persist(assessment);
        DimensionResult result = new DimensionResult();
        result.setAssessment(assessment); result.setDimensionId("D1"); result.setDimensionName("Dimension");
        result.setDimensionDescription(""); result.setTotalQuestions(2); result.setTotalScore(0.0);
        result.setScoreState("withheld"); result.setCoverage(25.0); result.setIncludedCount(50.0); entities.persist(result);
        var flagged = new AssessmentElementResult("dimension", "D2", null, null, null, null, "Flagged",
                "flagForReview", 0.75, 100, 100);
        assessment.setElementResults(List.of(snapshot, flagged));
        entities.flush(); entities.clear();
        assertEquals("Completion", entities.find(Dimension.class, dimension.getId()).getCompletionGatingMetadata().name());
        assertEquals(82.5, entities.find(Dimension.class, dimension.getId()).getMinimumCoverage());
        assertEquals(60.0, entities.find(Dimension.class, dimension.getId()).getMinimumIncludedCount());
        assertEquals(90.0, entities.find(Module.class, module.getId()).getMinimumCoverage());
        assertEquals(80.0, entities.find(Practice.class, practice.getId()).getMinimumIncludedCount());
        Assessment reloaded = entities.find(Assessment.class, assessment.getId());
        assertEquals(List.of(snapshot, flagged), reloaded.getElementResults());
        assertEquals(List.of(rule), entities.find(Dimension.class, dimension.getId()).getChildStateGatingRules());
        assertEquals(List.of(conditional), entities.find(Dimension.class, dimension.getId()).getConditionalGatingRules());
        var reloadedOwner = entities.find(Dimension.class, dimension.getId());
        assertEquals(limits, reloadedOwner.getScoreLimits());
        assertEquals(List.of(limits.getFirst()), entities.find(Module.class, module.getId()).getScoreLimits());
        assertEquals(List.of(limits.getFirst()), entities.find(Practice.class, practice.getId()).getScoreLimits());
        assertDoesNotThrow(() -> ScoreLimits.validate(reloadedOwner.getScoreLimits(), reloadedOwner.getChildStateGatingRules(), reloadedOwner.getConditionalGatingRules(), "D1"));
        assertNull(reloaded.getOverallAverage()); assertNull(reloaded.getOverallMaturityLevel());
        DimensionResult reloadedDimension = entities.find(DimensionResult.class, result.getId());
        assertEquals("withheld", reloadedDimension.getScoreState()); assertEquals(25.0, reloadedDimension.getCoverage());
        assertNull(reloadedDimension.getAverageScore()); assertNull(reloadedDimension.getMaturityLevel());
    }
    @Test
    void combinedLimitsAndZeroNotApplicableConfigurationSurviveReloadAtEveryScope() {
        var flag=new com.master_thesis.maturity_assessment.maturity_models.models.ChildStateGatingRule("any","computed","flagForReview");
        var combined=new ScoreLimit("both",0.255,flag,null,0.755);
        Dimension dimension=new Dimension();dimension.setDimensionId("COMBINED");dimension.setName("Combined interval");
        dimension.setChildStateGatingRules(List.of(flag));dimension.setScoreLimits(List.of(combined));entities.persist(dimension);
        Module module=new Module();module.setCode("M");module.setName("Combined module");module.setDimension(dimension);
        module.setChildStateGatingRules(List.of(flag));module.setScoreLimits(List.of(combined));entities.persist(module);
        Practice practice=new Practice();practice.setCode("P");practice.setName("Combined practice");practice.setModule(module);
        practice.setChildStateGatingRules(List.of(flag));practice.setScoreLimits(List.of(combined));entities.persist(practice);
        var question=new com.master_thesis.maturity_assessment.maturity_models.models.Question();
        question.setCode("Q");question.setText("Optional scored N/A");question.setType("boolean");question.setPractice(practice);
        question.setRequired(false);question.setWeight(0.0);question.setAllowNotApplicable(true);question.setNotApplicableScore(0.0);entities.persist(question);
        entities.flush();entities.clear();
        assertEquals(List.of(combined),entities.find(Dimension.class,dimension.getId()).getScoreLimits());
        assertEquals(List.of(combined),entities.find(Module.class,module.getId()).getScoreLimits());
        assertEquals(List.of(combined),entities.find(Practice.class,practice.getId()).getScoreLimits());
        var restored=entities.find(com.master_thesis.maturity_assessment.maturity_models.models.Question.class,question.getId());
        assertTrue(restored.getAllowNotApplicable());assertEquals(0.0,restored.getNotApplicableScore());
        assertFalse(restored.getRequired());assertEquals(0.0,restored.getWeight());
    }

}
