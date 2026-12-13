package com.master_thesis.maturity_assessment.assessments.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.master_thesis.maturity_assessment.assessments.models.AssessmentElementResult;
import com.master_thesis.maturity_assessment.assessments.models.DimensionResult;
import com.master_thesis.maturity_assessment.maturity_models.models.*;
import com.master_thesis.maturity_assessment.maturity_models.models.Module;
import com.master_thesis.maturity_assessment.maturity_models.repository.MaturityModelRepository;
import com.master_thesis.maturity_assessment.maturity_models.services.MaturityScoringService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.Arguments;
import org.springframework.test.util.ReflectionTestUtils;
import java.util.*;
import java.util.stream.Stream;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Expected numbers are algebraic values from authored inputs, never saved result snapshots. */
class ScoringContractTest {
    private AssessmentService service;
    private MaturityModelRepository models;
    private MaturityModel model;
    private long nextId;
    private final Map<String,Object> responses = new LinkedHashMap<>();
    private static final double ERROR = 1e-14; // computation only, never a threshold tolerance

    @BeforeEach void setup() {
        models = mock(MaturityModelRepository.class);
        service = new AssessmentService(null, null, models, null, null, null, new MaturityScoringService(),new ObjectMapper(), null, null, null);
        model = new MaturityModel(); model.setId(1L); model.setName("Independent scoring reference");
        model.setAggregationRule(AggregationRule.AVERAGE); model.setDimensions(new ArrayList<>());
        model.setLevels(Stream.iterate(1,n->n+1).limit(5).map(n->{var l=new MaturityLevel();l.setNumber(n);l.setName("L"+n);return l;}).toList());
        nextId=1; responses.clear(); when(models.findById(1L)).thenReturn(Optional.of(model));
    }

    static Stream<Arguments> aggregationCases() {
        // Scores 1/5 and 7/10, weights 1 and 3. Weighted mean = (1/5+21/10)/4 = 23/40.
        Map<AggregationRule,Double> values = Map.of(AggregationRule.AVERAGE,9.0/20,AggregationRule.WEIGHTED_AVERAGE,23.0/40,
            AggregationRule.MINIMUM,1.0/5,AggregationRule.MAXIMUM,7.0/10,AggregationRule.SUM,9.0/10,AggregationRule.MEDIAN,9.0/20);
        return Stream.of("practice","module","dimension","global").flatMap(scope ->
            Arrays.stream(AggregationRule.values()).map(rule->Arguments.of(scope,rule,values.get(rule))));
    }
    @ParameterizedTest @MethodSource("aggregationCases")
    void everyAcceptedRuleUsesNormalizedChildrenAtEveryParent(String scope, AggregationRule rule, double expected) {
        buildTwoChildren(scope,rule,0.2,0.7,1,3);
        assertEquals(expected, first(scope).normalizedScore(), ERROR, scope+" "+rule);
        assertEquals(expected, first("global").normalizedScore(), ERROR, "ancestor canonical value");
    }
    @ParameterizedTest @CsvSource({"practice","module","dimension","global"})
    void sumClampsAtEachAuthoredParent(String scope) {
        buildTwoChildren(scope,AggregationRule.SUM,0.8,0.7,1,1);
        assertEquals(1,first(scope).normalizedScore(),ERROR); assertEquals(1,first("global").normalizedScore(),ERROR);
    }
    @Test void nestedUnequalCountsDoNotFlattenOrRound() {
        Dimension d=dimension("D"); Module m=module(d,"M"); Practice a=practice(m,"A"), b=practice(m,"B");
        Question q=numeric(a,0,3,true); answer(d,m,a,q,1);
        Question q2=numeric(b,0,100,true);answer(d,m,b,q2,100);
        Question q3=numeric(b,0,100,true);answer(d,m,b,q3,0);
        // A=1/3, B=(1+0)/2=1/2; parent=(1/3+1/2)/2=5/12, not flat 4/9.
        assertEquals(1.0/3,all("practice").get(0).normalizedScore(),ERROR);
        assertEquals(0.5,all("practice").get(1).normalizedScore(),ERROR);
        assertEquals(5.0/12,first("global").normalizedScore(),ERROR);
    }
    @Test void dimensionMappingThresholdChangesCannotChangeNumericGlobal() {
        buildTwoChildren("global",AggregationRule.AVERAGE,0.3,0.9,1,1);
        assertEquals(0.6,first("global").normalizedScore(),ERROR);
        for (Dimension d:model.getDimensions()) d.setMappingRules(List.of(mapping(1,0),mapping(2,0.1),mapping(3,0.2),mapping(4,0.3),mapping(5,0.99)));
        assertEquals(0.6,first("global").normalizedScore(),ERROR);
        assertEquals(4,dimensions().get(1).getMaturityLevelNumber());
    }
    @ParameterizedTest @CsvSource({"0,1,0.7","1,0,0.2","0,0,0"})
    void zeroQuestionWeightsHaveTheirDocumentedMeaning(double wa,double wb,double expected) {
        buildTwoChildren("practice",AggregationRule.WEIGHTED_AVERAGE,0.2,0.7,wa,wb);
        assertEquals(expected,first("practice").normalizedScore(),ERROR);assertEquals(100,first("practice").coverage(),ERROR);
        assertEquals(expected,first("global").normalizedScore(),ERROR);
    }
    @ParameterizedTest @CsvSource({"799999999,4","800000000,5","800000001,5"})
    void preciseDimensionMinimumUsesInclusiveBoundaryBeforeDisplayRounding(int raw,int level) {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");
        d.setMappingRules(List.of(mapping(1,0),mapping(2,0.2),mapping(3,0.4),mapping(4,0.6),mapping(5,0.8)));
        Question q=numeric(p,0,1000000000,true);answer(d,m,p,q,raw);
        assertEquals(raw/1000000000.0,first("dimension").normalizedScore(),ERROR);assertEquals(level,dimensions().get(0).getMaturityLevelNumber());
    }
    @ParameterizedTest @CsvSource({"199999999,1","200000000,1","200000001,2"})
    void defaultEqualWidthMappingHasUpperInclusiveBands(int raw,int expectedLevel) {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");Question q=numeric(p,0,1000000000,true);answer(d,m,p,q,raw);
        assertEquals(expectedLevel,dimensions().get(0).getMaturityLevelNumber());
        assertEquals(expectedLevel,new MaturityScoringService().mapNormalizedScoreToLevel(first("global").normalizedScore(),List.of(),5));
    }
    @Test void scaleRangesReverseAndRepeatingFractionsKeepPrecision() {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");
        Question s=question(p,"likert");s.setScalePointCount(7);s.setScaleHighPointIsMaximum(false);answer(d,m,p,s,3);
        Question n=numeric(p,-5,4,true);answer(d,m,p,n,-4);
        Question pct=question(p,"percentage");pct.setRangeMin(10);pct.setRangeMax(80);pct.setRangeHighValueIsMaximum(false);answer(d,m,p,pct,20);
        assertEquals(2.0/3,all("question").get(0).normalizedScore(),ERROR);assertEquals(1.0/9,all("question").get(1).normalizedScore(),ERROR);
        assertEquals(6.0/7,all("question").get(2).normalizedScore(),ERROR);
        assertEquals(103.0/189,first("global").normalizedScore(),ERROR); // (2/3+1/9+6/7)/3
    }
    @Test void booleanDirectionAndConfiguredNotApplicableZeroRemainScoredAndAnswered() {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");
        Question a=question(p,"boolean");a.setBooleanCorrectAnswer(false);answer(d,m,p,a,false);
        Question b=question(p,"boolean");b.setAllowNotApplicable(true);b.setNotApplicableScore(0.0);answer(d,m,p,b,Map.of("notApplicable",true));
        assertEquals(1,all("question").get(0).normalizedScore(),ERROR);assertEquals(0,all("question").get(1).normalizedScore(),ERROR);
        assertEquals("computed",all("question").get(1).state());assertEquals(100,first("practice").includedCount(),ERROR);assertEquals(0.5,first("global").normalizedScore(),ERROR);
    }
    @Test void multipleSelectionEmptyAnswerIsZeroAndRawOptionWeightsProduceExactFraction() {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");Question a=question(p,"multiple_selection"),b=question(p,"multiple_selection");
        String opts="[{\"id\":\"A\",\"label\":\"A\",\"rawValue\":1},{\"id\":\"B\",\"label\":\"B\",\"rawValue\":2},{\"id\":\"C\",\"label\":\"C\",\"rawValue\":4}]";
        a.setSelectionOptions(opts);b.setSelectionOptions(opts);answer(d,m,p,a,List.of(0,1));answer(d,m,p,b,List.of());
        assertEquals(3.0/7,all("question").get(0).normalizedScore(),ERROR);assertEquals(0,all("question").get(1).normalizedScore(),ERROR);
        assertEquals(100,first("practice").includedCount(),ERROR);assertEquals(3.0/14,first("global").normalizedScore(),ERROR);
    }
    @Test void manualOpenScoreUsesModelMaturityScaleWhileObjectiveManualScoresAreNormalized() {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");Question o=question(p,"open_answer"),n=numeric(p,0,100,true);
        answer(d,m,p,o,"Independent text");answer(d,m,p,n,20);
        Object c=ReflectionTestUtils.invokeMethod(service,"calculateScoringFromScores",Map.of(key(d,m,p,o),2.0,key(d,m,p,n),1.0/3),1L,responses);
        List<AssessmentElementResult> es=elements(c);assertEquals(0.25,es.get(0).normalizedScore(),ERROR);assertEquals(1.0/3,es.get(1).normalizedScore(),ERROR);
        assertEquals(7.0/24,es.stream().filter(e->e.elementType().equals("global")).findFirst().orElseThrow().normalizedScore(),ERROR);
    }
    @Test void scoreLimitsUsePreciseBoundsAndParentsReadLimitedScores() {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");Question q=numeric(p,0,3,true);answer(d,m,p,q,1);
        var flag=new ChildStateGatingRule("any","computed","flagForReview");p.setChildStateGatingRules(List.of(flag));
        p.setScoreLimits(List.of(new ScoreLimit("both",0.3333333334,flag,null,0.3333333334)));
        assertEquals(0.3333333334,first("practice").normalizedScore(),0);assertEquals("flagForReview",first("practice").state());
        assertEquals(0.3333333334,first("global").normalizedScore(),0);
    }
    @Test void conflictingLimitsWithholdAndCannotSynthesizeMissingScore() {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");Question q=numeric(p,0,100,true);answer(d,m,p,q,50);
        var flag=new ChildStateGatingRule("any","computed","flagForReview");p.setChildStateGatingRules(List.of(flag));
        var secondFlag=new ChildStateGatingRule("every","computed","flagForReview");p.setChildStateGatingRules(List.of(flag,secondFlag));
        p.setScoreLimits(List.of(new ScoreLimit("floor",0.8,flag,null),new ScoreLimit("ceiling",0.4,secondFlag,null)));
        assertNull(first("practice").normalizedScore());assertEquals("withheld",first("global").state());
        responses.clear();p.setScoreLimits(List.of(new ScoreLimit("floor",1.0,flag,null)));assertNull(first("practice").normalizedScore());
    }
    @ParameterizedTest @CsvSource({"50,computed","50.00000001,withheld","49.99999999,computed"})
    void minimumIncludedCountEqualityAndCascade(double minimum,String expected) {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");Question q=numeric(p,0,100,true);answer(d,m,p,q,70);question(p,"boolean");
        p.setMinimumIncludedCount(minimum);assertEquals(expected,first("practice").state());assertEquals(expected,first("global").state());
        assertEquals(50,first("practice").includedCount(),ERROR);
        if(expected.equals("withheld")){assertEquals(0,first("module").includedCount(),ERROR);assertNull(first("global").normalizedScore());}
    }
    @Test void optionalUnansweredRetainsCompletionWeightAndCoverageOnlyGatesWeightedMean() {
        buildTwoChildren("practice",AggregationRule.WEIGHTED_AVERAGE,0.2,0.7,9,1);
        responses.remove(responses.keySet().stream().reduce((a,b)->b).orElseThrow());Practice p=model.getDimensions().get(0).getModules().get(0).getPractices().get(0);
        p.setMinimumCoverage(90.0);assertEquals(90,first("practice").coverage(),ERROR);assertEquals(50,first("practice").includedCount(),ERROR);assertEquals(0.2,first("practice").normalizedScore(),ERROR);
        p.setMinimumCoverage(90.00000001);assertEquals("withheld",first("practice").state());p.setAggregationRule(AggregationRule.AVERAGE);assertEquals("computed",first("practice").state());assertEquals(50,first("practice").coverage(),ERROR);
    }
    @Test void hiddenModulesExcludeQuestionDefaults() {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");Question q=question(p,"boolean");q.setHiddenScore(1.0);m.setVisible(false);
        assertTrue(all("question").isEmpty());assertTrue(all("dimension").isEmpty());assertEquals("withheld",first("global").state());assertNull(first("global").normalizedScore());
    }
    @Test void deterministicPermutationAndWeightRescalingForFixedParticipation() {
        buildTwoChildren("practice",AggregationRule.WEIGHTED_AVERAGE,0.2,0.7,1,3);Practice p=model.getDimensions().get(0).getModules().get(0).getPractices().get(0);
        assertEquals(23.0/40,first("global").normalizedScore(),ERROR);Collections.reverse(p.getQuestions());p.getQuestions().forEach(q->q.setWeight(q.getWeight()*17));
        assertEquals(23.0/40,first("global").normalizedScore(),ERROR);assertEquals(first("global"),first("global"));
    }
    @Test void validSelectionPreservesExactSideOfBoundaryWhenDoubleScoreCollides() throws Exception {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");
        d.setMappingRules(List.of(mapping(1,0),mapping(2,0.2),mapping(3,0.4),mapping(4,0.6),mapping(5,0.8)));
        Question q=question(p,"multiple_selection");q.setSelectionOptions("[{\"id\":\"A\",\"label\":\"A\",\"rawValue\":1e307},{\"id\":\"B\",\"label\":\"B\",\"rawValue\":4e307},{\"id\":\"C\",\"label\":\"C\",\"rawValue\":1}]");answer(d,m,p,q,List.of(0));
        //10^307/(5*10^307+1) is strictly below1/5; both export the binary64 value.2.
        java.math.BigInteger numerator=java.math.BigInteger.TEN.pow(307),denominator=numerator.multiply(java.math.BigInteger.valueOf(5)).add(java.math.BigInteger.ONE);
        var actual=first("question");assertEquals(0.2,actual.normalizedScore(),0);assertEquals(numerator+"/"+denominator,actual.exactScore());
        assertEquals(1,dimensions().get(0).getMaturityLevelNumber(),"exact value below authored.2 minimum must retain lower award");
    }
    @Test void calculationIdentityDistinguishesAuthoredOverrideFromEqualDoubleRawRatio() {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");p.setAggregationRule(AggregationRule.SUM);
        d.setMappingRules(List.of(mapping(1,0),mapping(2,0.2),mapping(3,0.4),mapping(4,0.6),mapping(5,1)));
        Map<String,Double> values=new LinkedHashMap<>();
        for(int i=0;i<3;i++){Question q=numeric(p,0,3,true);answer(d,m,p,q,1);values.put(key(d,m,p,q),1.0/3);}
        Object raw=calculation();Object reviewed=ReflectionTestUtils.invokeMethod(service,"calculateScoringFromScores",values,1L,responses,Set.of(values.keySet().iterator().next()));
        List<DimensionResult> rawDimensions=ReflectionTestUtils.invokeMethod(raw,"dimensions"),reviewedDimensions=ReflectionTestUtils.invokeMethod(reviewed,"dimensions");
        assertEquals(5,rawDimensions.get(0).getMaturityLevelNumber());assertEquals(4,reviewedDimensions.get(0).getMaturityLevelNumber(),"two exact1/3 plus authored.3333333333333333 is below1");
        com.master_thesis.maturity_assessment.assessments.models.ScoringCalculationIdentity rawIdentity=ReflectionTestUtils.invokeMethod(raw,"identity"),reviewedIdentity=ReflectionTestUtils.invokeMethod(reviewed,"identity");
        assertNotEquals(rawIdentity.inputFingerprint(),reviewedIdentity.inputFingerprint(),"equal-double scores with distinct exact sources need distinct replay identity");
    }
    @Test void manualChoiceOverrideUsesConfiguredScoreRatherThanNearEqualPayload() throws Exception {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");
        d.setMappingRules(List.of(mapping(1,0),mapping(2,0.2),mapping(3,0.4),mapping(4,0.6),mapping(5,0.8)));
        Question q=question(p,"multiple_choice");q.setChoiceOptions("[{\"id\":\"A\",\"label\":\"Initial\",\"score\":0.2},{\"id\":\"B\",\"label\":\"Reviewed\",\"score\":0.8}]");answer(d,m,p,q,0.2);
        Object reviewed=ReflectionTestUtils.invokeMethod(service,"calculateScoringFromScores",Map.of(key(d,m,p,q),0.7999999995),1L,responses);
        var question=elements(reviewed).stream().filter(e->e.elementType().equals("question")).findFirst().orElseThrow();
        assertEquals(0.8,question.normalizedScore(),0);assertEquals("4/5",question.exactScore());
        List<DimensionResult> ds=ReflectionTestUtils.invokeMethod(reviewed,"dimensions");assertEquals(5,ds.getFirst().getMaturityLevelNumber());
        assertEquals(0.2,responses.get(key(d,m,p,q)),"review scoring retains the original respondent answer");
    }
    @ParameterizedTest @CsvSource({"numeric,20.0,true,0.75,3/4,4","numeric,2e1,false,0.25,1/4,2","percentage,20.0,true,0.125,1/8,1","percentage,2e1,false,0.875,7/8,5"})
    void acceptedIntegerStringsNormalizeFromExactOriginalValue(String type,String raw,boolean high,double expected,String exact,int level) {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");Question q=question(p,type);
        q.setRangeMin(type.equals("numeric")?-10:10);q.setRangeMax(type.equals("numeric")?30:90);q.setRangeHighValueIsMaximum(high);answer(d,m,p,q,raw);
        // Numeric(20-(-10))/40=3/4;percentage(20-10)/80=1/8. Reversal subtracts from1.
        assertEquals(expected,first("question").normalizedScore(),0);assertEquals(exact,first("question").exactScore());
        assertEquals(expected,first("global").normalizedScore(),0);assertEquals(level,dimensions().getFirst().getMaturityLevelNumber());
    }
    @Test void acceptedChoiceResponseUsesAuthoredScoreBeforeMaturityThreshold() throws Exception {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");
        d.setMappingRules(List.of(mapping(1,0),mapping(2,0.2),mapping(3,0.4),mapping(4,0.6),mapping(5,0.8)));
        Question q=exactScore(p,0.8);answer(d,m,p,q,0.7999999995);
        assertEquals(0.8,first("question").normalizedScore(),0);assertEquals(5,dimensions().get(0).getMaturityLevelNumber());
    }
    @Test void nestedIndependentThirdsMeetExactHalfMinimum() {
        Dimension d=dimension("D");Module m=module(d,"M");Practice a=practice(m,"A"),b=practice(m,"B");
        d.setMappingRules(List.of(mapping(1,0),mapping(2,0.2),mapping(3,0.4),mapping(4,0.5),mapping(5,0.8)));
        Question qa=numeric(a,0,3,true),qb=numeric(b,0,3,true);answer(d,m,a,qa,1);answer(d,m,b,qb,2);
        assertEquals(0.5,first("dimension").normalizedScore(),0);assertEquals(4,dimensions().get(0).getMaturityLevelNumber());
        m.setAggregationRule(AggregationRule.SUM);d.setMappingRules(List.of(mapping(1,0),mapping(2,0.2),mapping(3,0.4),mapping(4,0.5),mapping(5,1)));
        assertEquals(1,first("dimension").normalizedScore(),0);assertEquals(5,dimensions().get(0).getMaturityLevelNumber());
    }
    @ParameterizedTest @CsvSource({"count","coverage"})
    void exactRepeatingCompletionComparesToAuthoredDecimalWithoutEpsilon(String minimumType) {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");p.setAggregationRule(AggregationRule.WEIGHTED_AVERAGE);
        Question q=numeric(p,0,100,true);answer(d,m,p,q,100);question(p,"boolean");question(p,"boolean");
        // Exact count and coverage are100/3. Authored decimals bracket that rational value.
        double below=33.33333333333333,above=Math.nextUp(below);
        if(minimumType.equals("count"))p.setMinimumIncludedCount(below);else p.setMinimumCoverage(below);
        assertEquals("computed",first("practice").state());
        if(minimumType.equals("count"))p.setMinimumIncludedCount(above);else p.setMinimumCoverage(above);
        assertEquals("withheld",first("practice").state());
        assertEquals("withheld",first("global").state());
    }
    @Test void authoredDecimalMeanReachesItsExactMinimumWithoutPromotingAnAuthoredAdjacentScore() throws Exception {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");
        d.setMappingRules(List.of(mapping(1,0),mapping(2,0.2),mapping(3,0.4),mapping(4,0.6),mapping(5,0.8)));
        Question a=exactScore(p,0.7),b=exactScore(p,0.1);answer(d,m,p,a,0.7);answer(d,m,p,b,0.1);
        assertEquals(0.4,first("dimension").normalizedScore(),ERROR);assertEquals(3,dimensions().get(0).getMaturityLevelNumber(),"(7/10+1/10)/2 = 2/5 reaches .4");
        p.getQuestions().clear();responses.clear();Question below=exactScore(p,Math.nextDown(0.4));answer(d,m,p,below,Math.nextDown(0.4));
        assertEquals(2,dimensions().get(0).getMaturityLevelNumber(),"an authored adjacent double below the minimum must not be widened to equality");
    }
    @Test void sumOfThreeIndependentThirdsReachesExactMaximum() {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");p.setAggregationRule(AggregationRule.SUM);
        d.setMappingRules(List.of(mapping(1,0),mapping(2,0.2),mapping(3,0.4),mapping(4,0.6),mapping(5,1)));
        for(int i=0;i<3;i++){Question q=numeric(p,0,3,true);answer(d,m,p,q,1);}
        assertEquals(1,first("dimension").normalizedScore(),0);assertEquals(5,dimensions().get(0).getMaturityLevelNumber());
    }
    @Test void overflowingLegacyWeightedDiagnosticIsAbsentWithoutChangingCanonicalScore() {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");Question q=numeric(p,0,100,true);answer(d,m,p,q,50);
        p.setWeight(1e308);q.setWeight(1e308);p.setAggregationRule(AggregationRule.WEIGHTED_AVERAGE);m.setAggregationRule(AggregationRule.WEIGHTED_AVERAGE);
        assertEquals(0.5,first("global").normalizedScore(),ERROR);assertEquals("computed",first("global").state());
        assertNull(dimensions().get(0).getTotalScore(),"an unrepresentable diagnostic must not invent a finite replacement");
    }
    @ParameterizedTest @CsvSource({"practice","module","dimension","global"})
    void finiteLargeWeightsPreserveMeanAndCoverageWithoutOverflow(String scope) {
        buildTwoChildren(scope,AggregationRule.WEIGHTED_AVERAGE,0.2,0.7,1e308,1e308);
        assertEquals(9.0/20,first(scope).normalizedScore(),ERROR);assertEquals(100,first(scope).coverage(),ERROR);
        assertEquals(9.0/20,first("global").normalizedScore(),ERROR);
    }
    @ParameterizedTest @CsvSource({"true","false"})
    void acceptedFullIntegerRangeDoesNotOverflowDuringNormalization(boolean high) {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");Question q=numeric(p,Integer.MIN_VALUE,Integer.MAX_VALUE,high);answer(d,m,p,q,0);
        double expected=high?2147483648.0/4294967295.0:2147483647.0/4294967295.0;
        assertEquals(expected,first("question").normalizedScore(),ERROR);assertEquals(expected,first("global").normalizedScore(),ERROR);
    }
    @Test void replayMatchesPersistedQuestionIdentityWhenLegacyResponseKeysDiffer() {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");Question q=numeric(p,0,100,true);
        var row=new com.master_thesis.maturity_assessment.assessments.models.QuestionEvaluation();row.setQuestionId(q.getId());row.setResponseKey("obsolete_response_key");row.setResponse(new ObjectMapper().valueToTree(30));
        var original=new com.master_thesis.maturity_assessment.assessments.models.Assessment();original.setMaturityModelId(1L);
        var replay=service.replayScoring(original,List.of(row));
        var actual=replay.result().getElementResults().stream().filter(e->e.elementType().equals("question")).findFirst().orElseThrow();
        assertNotNull(actual.normalizedScore(),"persisted question identity must find the original answer");assertEquals(0.3,actual.normalizedScore(),ERROR);assertEquals("computed",actual.state());
        q.setType("open_answer");row.setResponse(new ObjectMapper().valueToTree("Text"));row.setManualScore(2.0);row.setValidationStatus(com.master_thesis.maturity_assessment.assessments.models.QuestionEvaluationStatus.ACCEPTED);
        var reviewed=service.replayScoring(original,List.of(row));
        assertEquals(0.25,reviewed.result().getElementResults().stream().filter(e->e.elementType().equals("question")).findFirst().orElseThrow().normalizedScore(),ERROR);
    }
    @Test void definitionIdentityIncludesLegacyBranchParentIdentity() {
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");Question a=question(p,"boolean"),b=question(p,"boolean"),child=question(p,"boolean");
        child.setDependsOnQuestion(a);
        var first=ScoringIdentity.identify(new ObjectMapper(),model,Map.of(),Map.of(),Map.of(),Set.of());
        child.setDependsOnQuestion(b);
        var second=ScoringIdentity.identify(new ObjectMapper(),model,Map.of(),Map.of(),Map.of(),Set.of());
        assertNotEquals(first.modelFingerprint(),second.modelFingerprint());
    }
    static Stream<Arguments> auditedReferenceVectors() throws Exception {
        var root=new ObjectMapper().readTree(java.nio.file.Path.of("../docs/scoring-correctness/reference/rule-vectors.json").toFile());
        List<Arguments> rows=new ArrayList<>();root.path("cases").forEach(row->rows.add(Arguments.of(row.path("id").asText(),row)));
        assertEquals(1155,rows.size(),"reference case discovery");return rows.stream();
    }
    @ParameterizedTest(name="{0}") @MethodSource("auditedReferenceVectors")
    void independentlyAuditedRuleVectorExecutesInProductionPipeline(String id,com.fasterxml.jackson.databind.JsonNode row) throws Exception {
        var in=row.path("input");var expected=row.path("expected");String family=row.path("family").asText();
        Dimension d=dimension("D");Module m=module(d,"M");Practice p=practice(m,"P");Object calculated=null;
        switch(family) {
            case "aggregation" -> {
                p.setAggregationRule(AggregationRule.valueOf(in.path("method").asText()));int i=0;
                for(var value:in.path("values")) {Question q=rationalInput(d,m,p,value.asText());
                    if(in.has("weights")) q.setWeight(fraction(in.path("weights").get(i).asText()));
                    i++;}
            }
            case "completion" -> {
                if(in.has("questionWeights")) {
                    p.setAggregationRule(AggregationRule.WEIGHTED_AVERAGE);Question a=exactScore(p,1);a.setWeight(9.0);answer(d,m,p,a,1.0);question(p,"boolean").setWeight(1.0);
                } else {
                    m.setAggregationRule(AggregationRule.WEIGHTED_AVERAGE);p.setWeight(3.0);Question a=exactScore(p,1);answer(d,m,p,a,1.0);question(p,"boolean");
                    Practice b=practice(m,"P2");b.setWeight(1.0);Question q=exactScore(b,1);answer(d,m,b,q,1.0);
                    if(in.has("childStates")) p.setMinimumIncludedCount(51.0);
                }
            }
            case "limits" -> {
                Question q=rationalInput(d,m,p,in.path("score").asText());
                var flag=new ChildStateGatingRule("any","computed","flagForReview");p.setChildStateGatingRules(List.of(flag));
                if(in.has("activeFloors")) {
                    var other=new ChildStateGatingRule("every","computed","flagForReview");p.setChildStateGatingRules(List.of(flag,other));
                    p.setScoreLimits(List.of(new ScoreLimit("floor",fraction(in.path("activeFloors").get(0).asText()),flag,null),
                        new ScoreLimit("ceiling",fraction(in.path("activeCeilings").get(0).asText()),other,null)));
                } else if(in.path("kind").asText().equals("both")) p.setScoreLimits(List.of(new ScoreLimit("both",fraction(in.path("floor").asText()),flag,null,fraction(in.path("ceiling").asText()))));
                else p.setScoreLimits(List.of(new ScoreLimit(in.path("kind").asText(),fraction(in.path("value").asText()),flag,null)));
            }
            case "dimensionDefaultMapping" -> {
                int n=in.path("levelCount").asInt();levels(n);
                d.setMappingRules(Stream.iterate(0,i->i+1).limit(n).map(i->mapping(i+1,fraction(in.path("minimumScores").get(i).asText()))).toList());
                double value=fraction(in.path("score").asText());Question q=exactScore(p,value);answer(d,m,p,q,value);
            }
            case "globalDefaultMapping" -> {
                levels(in.path("levelCount").asInt());Question q=rationalInput(d,m,p,in.path("score").asText());
            }
            default -> {
                String type=family.equals("notApplicable")?"boolean":family;Question q=question(p,type);Object answer=null;
                switch(family) {
                    case "likert" -> {q.setScalePointCount(in.path("scalePointCount").asInt());q.setScaleHighPointIsMaximum(in.path("scaleHighPointIsMaximum").asBoolean());answer=in.path("response").asInt();}
                    case "boolean" -> {q.setBooleanCorrectAnswer(in.path("booleanCorrectAnswer").asBoolean());answer=in.path("response").asBoolean();}
                    case "numeric", "percentage" -> {q.setRangeMin(in.path("rangeMin").asInt());q.setRangeMax(in.path("rangeMax").asInt());q.setRangeHighValueIsMaximum(in.path("rangeHighValueIsMaximum").asBoolean());answer=in.path("response").asInt();}
                    case "multiple_selection" -> {
                        List<Map<String,Object>> options=new ArrayList<>();int i=0;for(var raw:in.path("rawValues"))options.add(Map.of("id","O"+i,"label","Option"+i++,"rawValue",raw.asDouble()));
                        q.setSelectionOptions(new ObjectMapper().writeValueAsString(options));List<Integer> selected=new ArrayList<>();in.path("selectedIndexes").forEach(x->selected.add(x.asInt()));answer=selected;
                    }
                    case "multiple_choice" -> {
                        List<Map<String,Object>> options=new ArrayList<>();for(int i=0;i<in.path("scores").size();i++) options.add(Map.of("id",in.path("optionIds").get(i).asText(),"label","Option"+i,"score",in.path("scores").get(i).asDouble()));
                        q.setChoiceOptions(new ObjectMapper().writeValueAsString(options));answer=in.path("scores").get(in.path("choiceIndex").asInt()).asDouble();
                    }
                    case "open_answer" -> {levels(in.path("maximumLevel").asInt());answer="Text";}
                    case "notApplicable" -> {q.setAllowNotApplicable(true);q.setNotApplicableScore(fraction(in.path("configuredScore").asText()));answer=Map.of("notApplicable",true);}
                    default -> fail("Unexecuted family: "+family);
                }
                answer(d,m,p,q,answer);
                if(family.equals("open_answer")) calculated=ReflectionTestUtils.invokeMethod(service,"calculateScoringFromScores",Map.of(key(d,m,p,q),in.path("manualScore").asDouble()),1L,responses);
                if(family.equals("multiple_choice")) {
                    // Duplicate-scored options cannot be distinguished from their numeric score.
                    // Exercise the actual persisted identity, and make its independent expected ID
                    // observable through an answer condition in the full scoring pipeline.
                    var original=new com.master_thesis.maturity_assessment.assessments.models.QuestionEvaluation();
                    original.setQuestionId(q.getId());original.setResponseKey(key(d,m,p,q));
                    original.setResponse(new ObjectMapper().valueToTree(answer));original.setChoiceIndex(in.path("choiceIndex").asInt());
                    Map<String,Object> originalResponses=ReflectionTestUtils.invokeMethod(service,"responseValues",List.of(original),1L);
                    var when=new ObjectMapper().valueToTree(Map.of("kind","and","conditions",List.of(
                        Map.of("kind","children","quantifier","any","selection",Map.of("codes",List.of("D.M.P."+q.getCode())),
                            "where",Map.of("kind","and","conditions",List.of(Map.of("kind","comparison","field","answer","operator","==",
                                "right",Map.of("kind","literal","value",expected.path("answerIdentity").asText()))))))));
                    p.setConditionalGatingRules(List.of(new ConditionalGatingRule(1,when,"flagForReview")));
                    calculated=ReflectionTestUtils.invokeMethod(service,"calculateScoring",originalResponses,1L);
                }
            }
        }
        if(calculated==null)calculated=calculation();List<AssessmentElementResult> es=elements(calculated);
        String target=family.equals("completion")&&in.has("childIncludedCount")?"module":family.equals("globalDefaultMapping")?"global":family.equals("dimensionDefaultMapping")?"dimension":family.equals("aggregation")||family.equals("completion")||family.equals("limits")?"practice":"question";
        AssessmentElementResult actual=es.stream().filter(e->e.elementType().equals(target)).findFirst().orElseThrow();
        if(expected.path("score").isNull()) {assertNull(actual.normalizedScore(),id);assertNull(actual.exactScore(),id);}
        else {
            assertEquals(expected.path("score").path("value").asDouble(),actual.normalizedScore(),ERROR,id);
            String independentExact=expected.path("score").path("exact").asText();
            assertEquals(independentExact.contains("/")?independentExact:independentExact+"/1",actual.exactScore(),id+" exact rational");
        }
        if(expected.has("answerIdentity")) assertEquals("flagForReview",es.stream().filter(e->e.elementType().equals("practice")).findFirst().orElseThrow().state(),id+" selected option identity must match its answer condition");
        if(expected.has("state"))assertEquals(expected.path("state").asText(),actual.state(),id);
        if(expected.has("includedCount"))assertEquals(expected.path("includedCount").asDouble(),actual.includedCount(),ERROR,id);
        if(expected.has("coverage"))assertEquals(expected.path("coverage").asDouble(),actual.coverage(),ERROR,id);
        if(expected.has("level")){
            if(family.equals("globalDefaultMapping")){var assessment=new com.master_thesis.maturity_assessment.assessments.models.Assessment();ReflectionTestUtils.invokeMethod(service,"applyScoringSnapshot",assessment,calculated,model);assertEquals(expected.path("level").asInt(),assessment.getOverallMaturityLevelNumber(),id);}
            else {List<DimensionResult> ds=ReflectionTestUtils.invokeMethod(calculated,"dimensions");assertEquals(expected.path("level").asInt(),ds.get(0).getMaturityLevelNumber(),id);}
        }
        if(expected.has("answered"))assertEquals(100,actual.includedCount(),ERROR,id);
    }
    private Question rationalInput(Dimension d,Module m,Practice p,String text) {
        String[] parts=text.split("/");java.math.BigInteger numerator,denominator;
        if(parts.length==2){numerator=new java.math.BigInteger(parts[0]);denominator=new java.math.BigInteger(parts[1]);}
        else {var decimal=new java.math.BigDecimal(text);numerator=decimal.unscaledValue();denominator=java.math.BigInteger.TEN.pow(Math.max(0,decimal.scale()));}
        java.math.BigInteger gcd=numerator.gcd(denominator);numerator=numerator.divide(gcd);denominator=denominator.divide(gcd);
        assertTrue(numerator.signum()>=0 && numerator.compareTo(denominator)<=0 && denominator.compareTo(java.math.BigInteger.valueOf(Integer.MAX_VALUE))<=0,"raw numeric vector must fit accepted integer bounds");
        Question q=numeric(p,0,denominator.intValueExact(),true);answer(d,m,p,q,numerator.intValueExact());return q;
    }
    private double fraction(String text){String[] pair=text.split("/");return pair.length==2?new java.math.BigDecimal(pair[0]).divide(new java.math.BigDecimal(pair[1]),java.math.MathContext.DECIMAL128).doubleValue():Double.parseDouble(text);}
    private void levels(int n){model.setLevels(Stream.iterate(1,i->i+1).limit(n).map(i->{var l=new MaturityLevel();l.setNumber(i);l.setName("L"+i);return l;}).toList());}
    private Question exactScore(Practice p,double score) throws Exception {Question q=question(p,"multiple_choice");q.setChoiceOptions(new ObjectMapper().writeValueAsString(List.of(Map.of("id","A","label","Option","score",score))));return q;}
    private void buildTwoChildren(String scope,AggregationRule rule,double a,double b,double wa,double wb) {
        Dimension d=dimension("D1");Module m=module(d,"M1");Practice p=practice(m,"P1");Question q=numeric(p,0,100,true);answer(d,m,p,q,Math.round(a*100));
        if(scope.equals("practice")){p.setAggregationRule(rule);q.setWeight(wa);Question q2=numeric(p,0,100,true);q2.setWeight(wb);answer(d,m,p,q2,Math.round(b*100));}
        else if(scope.equals("module")){m.setAggregationRule(rule);p.setWeight(wa);Practice p2=practice(m,"P2");p2.setWeight(wb);Question q2=numeric(p2,0,100,true);answer(d,m,p2,q2,Math.round(b*100));}
        else if(scope.equals("dimension")){d.setAggregationRule(rule);m.setWeight(wa);Module m2=module(d,"M2");m2.setWeight(wb);Practice p2=practice(m2,"P2");Question q2=numeric(p2,0,100,true);answer(d,m2,p2,q2,Math.round(b*100));}
        else{model.setAggregationRule(rule);d.setWeight(wa);Dimension d2=dimension("D2");d2.setWeight(wb);Module m2=module(d2,"M2");Practice p2=practice(m2,"P2");Question q2=numeric(p2,0,100,true);answer(d2,m2,p2,q2,Math.round(b*100));}
    }
    private Dimension dimension(String c){var d=new Dimension();d.setDimensionId(c);d.setName(c);d.setWeight(1.0);d.setAggregationRule(AggregationRule.AVERAGE);d.setModules(new ArrayList<>());model.getDimensions().add(d);return d;}
    private Module module(Dimension d,String c){var m=new Module();m.setCode(c);m.setName(c);m.setWeight(1.0);m.setAggregationRule(AggregationRule.AVERAGE);m.setVisible(true);m.setPractices(new ArrayList<>());d.getModules().add(m);return m;}
    private Practice practice(Module m,String c){var p=new Practice();p.setId(nextId++);p.setCode(c);p.setName(c);p.setWeight(1.0);p.setAggregationRule(AggregationRule.AVERAGE);p.setQuestions(new ArrayList<>());m.getPractices().add(p);return p;}
    private Question question(Practice p,String type){var q=new Question();q.setId(nextId++);q.setCode("Q"+q.getId());q.setText(q.getCode());q.setType(type);q.setWeight(1.0);p.getQuestions().add(q);return q;}
    private Question numeric(Practice p,int min,int max,boolean high){var q=question(p,"numeric");q.setRangeMin(min);q.setRangeMax(max);q.setRangeHighValueIsMaximum(high);return q;}
    private void answer(Dimension d,Module m,Practice p,Question q,Object v){responses.put(key(d,m,p,q),v);}
    private String key(Dimension d,Module m,Practice p,Question q){return d.getDimensionId()+"_"+m.getCode()+"_"+p.getId()+"_"+q.getId();}
    private DimensionMappingRule mapping(int n,double s){var r=new DimensionMappingRule();r.setLevelNumber(n);r.setMinimumScore(s);return r;}
    private Object calculation(){return ReflectionTestUtils.invokeMethod(service,"calculateScoring",responses,1L);}
    private List<AssessmentElementResult> elements(Object c){return ReflectionTestUtils.invokeMethod(c,"elements");}
    private List<AssessmentElementResult> all(String t){return elements(calculation()).stream().filter(e->e.elementType().equals(t)).toList();}
    private AssessmentElementResult first(String t){return all(t).get(0);}
    private List<DimensionResult> dimensions(){return ReflectionTestUtils.invokeMethod(calculation(),"dimensions");}
}
