package com.master_thesis.maturity_assessment.campaigns.services;

import com.master_thesis.maturity_assessment.assessments.models.*;
import com.master_thesis.maturity_assessment.assessments.repository.DimensionResultRepository;
import com.master_thesis.maturity_assessment.assessments.services.ModuleContributionService;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.campaigns.dto.CampaignResultsResponse;
import com.master_thesis.maturity_assessment.campaigns.models.*;
import com.master_thesis.maturity_assessment.campaigns.repository.*;
import com.master_thesis.maturity_assessment.maturity_models.models.*;
import com.master_thesis.maturity_assessment.maturity_models.services.TargetProfiles;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.test.util.ReflectionTestUtils;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Independent campaign/target arithmetic. This class mocks storage, not numerical calculations. */
class ScoringCampaignContractTest {
    CampaignService service;CampaignRepository campaigns;CampaignParticipantRepository participants;
    DimensionResultRepository dimensions;Campaign campaign;User actor;
    @BeforeEach void setup() {
        campaigns=mock(CampaignRepository.class);participants=mock(CampaignParticipantRepository.class);dimensions=mock(DimensionResultRepository.class);
        service=new CampaignService(campaigns,participants,null,dimensions,null,null,null,null,null,null,null,null,null);
        ReflectionTestUtils.setField(service,"contributions",mock(ModuleContributionService.class));
        actor=new User();actor.setId(7L);actor.setRole(com.master_thesis.maturity_assessment.auth.models.UserRole.CURATOR);var organization=new com.master_thesis.maturity_assessment.organizations.Organization();organization.setId(1L);actor.setOrganization(organization);actor.setOrganizationAccess(com.master_thesis.maturity_assessment.organizations.OrganizationAccess.ACTIVE);campaign=new Campaign();campaign.setId(11L);
        var model=new MaturityModel();model.setLevels(java.util.stream.IntStream.rangeClosed(1,5).mapToObj(i->{var l=new MaturityLevel();l.setNumber(i);l.setName("L"+i);return l;}).toList());campaign.setMaturityModel(model);
        when(campaigns.findByIdAndCreatedById(11L,7L)).thenReturn(Optional.of(campaign));
    }
    @Test void original560And561CampaignMeansUseCanonicalScoresBeforeProjection() {
        // Originals independently derived from raw options:560=13/16;561=35/144.
        Assessment a=assessment(560,"computed",13.0/16,"13/16",4.3),b=assessment(561,"computed",35.0/144,"35/144",2.0);
        DimensionResult da=dimension(a,"computed",5.0/6,"5/6",4.3),db=dimension(b,"computed",1.0/3,"1/3",2.3);
        var result=results(List.of(a,b),List.of(da,db));
        // (13/16+35/144)/2=19/36;1+4*19/36=28/9, not(4.3+2)/2=3.15.
        assertEquals(19.0/36,result.getOverallNormalizedScore(),1e-14);assertEquals(28.0/9,result.getOverallAverage(),1e-14);
        var d=result.getDimensions().getFirst();
        // D1 mean(5/6+1/3)/2=7/12;display10/3, not(4.3+2.3)/2=3.3.
        assertEquals(7.0/12,d.getAverageNormalizedScore(),1e-14);assertEquals(10.0/3,d.getAverageScore(),1e-14);
        assertEquals(7.0/3,d.getMinScore(),1e-14);assertEquals(13.0/3,d.getMaxScore(),1e-14);
        assertEquals(2,d.getResponseCount());assertEquals(2,result.getIncludedResultCount());
    }
    @Test void flagsRetainNumericalParticipationAndStateWhileWithheldScoresAreExcluded() {
        Assessment flagged=assessment(1,"flagForReview",0.5,"1/2",3),computed=assessment(2,"computed",1,"1",5),withheld=assessment(3,"withheld",1,"1",99);
        var result=results(List.of(flagged,computed,withheld),List.of(dimension(flagged,"flagForReview",0.5,"1/2",3),dimension(computed,"computed",1,"1",5),dimension(withheld,"withheld",1,"1",99)));
        assertEquals(0.75,result.getOverallNormalizedScore());assertEquals(4,result.getOverallAverage());
        assertEquals(2,result.getIncludedResultCount());assertEquals(1,result.getWithheldResultCount());assertEquals(0,result.getUnavailableResultCount());
        var d=result.getDimensions().getFirst();assertEquals(2,d.getResponseCount());assertEquals(0.75,d.getAverageNormalizedScore());assertEquals(4,d.getAverageScore());assertEquals(1,d.getWithheldResultCount());
        var participant=result.getParticipants().stream().filter(p->p.getAssessmentId()==1).findFirst().orElseThrow();
        assertEquals("flagForReview",participant.getScoreState());assertEquals(3,participant.getOverallScore());assertEquals(0.5,participant.getDimensions().getFirst().getNormalizedScore());
        assertNull(result.getParticipants().stream().filter(p->p.getAssessmentId()==3).findFirst().orElseThrow().getOverallScore());
    }
    @Test void zeroCanonicalScoreRemainsAnIncludedCampaignResult() {
        Assessment zero=assessment(1,"computed",0,"0",1),one=assessment(2,"computed",1,"1",5);
        var result=results(List.of(zero,one),List.of(dimension(zero,"computed",0,"0",1),dimension(one,"computed",1,"1",5)));
        assertEquals(0.5,result.getOverallNormalizedScore());assertEquals(3,result.getOverallAverage());assertEquals(2,result.getIncludedResultCount());
        var d=result.getDimensions().getFirst();assertEquals(0,d.getMinNormalizedScore());assertEquals(1,d.getMaxNormalizedScore());assertEquals(2,d.getResponseCount());
    }
    @ParameterizedTest @CsvSource({
        "499999999999999999999999999999/1000000000000000000000000000000,NOT_MET",
        "1/2,MET",
        "500000000000000000000000000001/1000000000000000000000000000000,MET"})
    void targetComparesExactSnapshotWhenDistinctValuesShareOneDouble(String exact,String expectedStatus) {
        var element=snapshot("dimension","computed",0.5,exact);
        var comparison=TargetProfiles.compare(config(),new AssessmentProfiling(true,Map.of(),"p","Profile"),List.of(element),3);
        assertEquals(expectedStatus,comparison.status());assertEquals(expectedStatus,comparison.requirements().getFirst().status());
        assertEquals(0.5,comparison.requirements().getFirst().actual());
    }
    @Test void targetFlagPolicyRemainsReviewRequiredDespiteNumericalParticipation() {
        var result=TargetProfiles.compare(config(),new AssessmentProfiling(true,Map.of(),"p","Profile"),List.of(snapshot("dimension","flagForReview",1,"1")),5);
        assertEquals("NOT_EVALUATED",result.status());assertEquals("REVIEW_REQUIRED",result.requirements().getFirst().reason());assertNull(result.requirements().getFirst().actual());
    }
    private TargetProfileConfiguration config() {return new TargetProfileConfiguration(1,null,List.of(),List.of(new TargetProfileConfiguration.TargetProfile("p","Profile",null,List.of(new TargetProfileConfiguration.Requirement("dimension","D",null,0.5)),null)));}
    private Assessment assessment(long id,String state,double normalized,String exact,double display) {
        var a=new Assessment();a.setId(id);a.setStatus(AssessmentStatus.COMPLETED);a.setScoreState(state);a.setOverallAverage(display);a.setOverallPercentageScore(normalized*100);a.setOverallMaturityLevel("L"+(normalized==1?5:3));
        a.setElementResults(new ArrayList<>(List.of(snapshot("global",state,normalized,exact))));
        var p=new CampaignParticipant();p.setId(id);p.setInvitationStatus(CampaignInvitationStatus.ACCEPTED);p.setAcceptedRound(1);p.setAssessment(a);a.setCampaignParticipant(p);return a;
    }
    private DimensionResult dimension(Assessment assessment,String state,double normalized,String exact,double display) {
        var d=new DimensionResult();d.setDimensionId("D");d.setDimensionName("D");d.setAverageScore(display);d.setPercentageScore(normalized*100);d.setScoreState(state);d.setAssessment(assessment);
        assessment.getElementResults().add(snapshot("dimension",state,normalized,exact));return d;
    }
    private AssessmentElementResult snapshot(String type,String state,double normalized,String exact) {return new AssessmentElementResult(type,type.equals("global")?null:"D",null,null,null,null,"Reference",state,normalized,100,100,null,null,exact.contains("/")?exact:exact+"/1");}
    private CampaignResultsResponse results(List<Assessment> assessments,List<DimensionResult> rows) {
        when(participants.findWithAssessmentByCampaignId(11L)).thenReturn(assessments.stream().map(Assessment::getCampaignParticipant).toList());
        when(dimensions.findByCampaignIdAndAssessmentStatus(11L,AssessmentStatus.COMPLETED)).thenReturn(rows);return service.getCampaignResults(11L,actor);
    }
}
