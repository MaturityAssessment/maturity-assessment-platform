package com.master_thesis.maturity_assessment.assessments.services;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.master_thesis.maturity_assessment.assessments.models.*;
import com.master_thesis.maturity_assessment.maturity_models.repository.MaturityModelRepository;
import com.master_thesis.maturity_assessment.maturity_models.services.MaturityScoringService;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Exact independently audited original-input regression; prior snapshots never enter calculation. */
class ScoringOriginalRegressionTest {
    @ParameterizedTest @ValueSource(longs={560,561,562})
    void originalVersionAndResponsesMatchEveryIndependentElement(long id) throws Exception {
        var model=ScoringOriginalFixture.model(); var repository=mock(MaturityModelRepository.class);
        when(repository.findById(894L)).thenReturn(Optional.of(model));
        var service=new AssessmentService(null,null,repository,null,null,null,new MaturityScoringService(),new ObjectMapper(),null,null,null);
        var assessment=new Assessment(); assessment.setId(id);assessment.setMaturityModelId(894L);
        var rows=ScoringOriginalFixture.evaluations(id,assessment);
        // Poison cached automatic values to demonstrate replay uses original answers.
        rows.forEach(row->row.setInitialScore(0.123456789));
        var replay=service.replayScoring(assessment,rows);
        JsonNode expected=null;
        for(var item:ScoringOriginalFixture.expected().path("assessments"))if(item.path("assessmentId").asLong()==id)expected=item;
        assertNotNull(expected);
        assertEquals(expected.path("elements").size(),replay.result().getElementResults().size());
        for(var item:expected.path("elements")) {
            var actual=replay.result().getElementResults().stream().filter(element->matches(element,item)).findFirst().orElseThrow();
            assertEquals(item.path("score").path("value").asDouble(),actual.normalizedScore(),1e-14,item.toString());
            assertEquals(item.path("state").asText(),actual.state());assertEquals(100,actual.coverage());assertEquals(100,actual.includedCount());
        }
        assertNotNull(replay.result().getScoringCalculationIdentity());
        assertEquals(ScoringIdentity.VERSION,replay.result().getScoringCalculationIdentity().version());
        // Stable identity and output for deterministic replay, independent of stored result values.
        var repeated=service.replayScoring(assessment,rows);
        assertEquals(replay.result().getElementResults(),repeated.result().getElementResults());
        assertEquals(replay.result().getScoringCalculationIdentity(),repeated.result().getScoringCalculationIdentity());
        double[] percentages={81.3,24.3,51.4};double[] projected={4.3,2.0,3.1};int[] levels={5,2,3};int i=(int)id-560;
        assertEquals(percentages[i],replay.result().getOverallPercentageScore());
        assertEquals(projected[i],replay.result().getOverallAverage());assertEquals(levels[i],replay.result().getOverallMaturityLevelNumber());
        assertEquals(15,replay.result().getElementResults().stream().filter(e->"question".equals(e.elementType())).count());
        assertEquals(3,replay.dimensions().size());
    }
    private static boolean matches(AssessmentElementResult actual,JsonNode expected) {
        if(!actual.elementType().equals(expected.path("type").asText()))return false;
        if("global".equals(actual.elementType()))return true;
        var parts=new ArrayList<String>();
        for(String code:Arrays.asList(actual.dimensionId(),actual.moduleCode(),actual.practiceCode(),actual.questionCode()))if(code!=null)parts.add(code);
        return String.join(".",parts).equals(expected.path("code").asText());
    }
}
