import json,subprocess,hashlib,time,xml.etree.ElementTree as ET
from pathlib import Path
ROOT=Path('/tmp/scoring-mutations');B=ROOT/'backend'
BASE=B/'src/main/java/com/master_thesis/maturity_assessment'
A=BASE/'assessments/services/AssessmentService.java';S=BASE/'maturity_models/services/MaturityScoringService.java';C=BASE/'maturity_models/services/CanonicalScore.java';P=BASE/'campaigns/services/CampaignService.java';T=BASE/'maturity_models/services/TargetProfiles.java';I=BASE/'assessments/services/ScoringIdentity.java';R=BASE/'assessments/models/AssessmentElementResult.java'
ORIGINAL={p:p.read_text() for p in (A,S,C,P,T,I,R)}
ART=Path('/home/renato-desktop/maturity-assessment-platform/docs/scoring-correctness/artifacts/mutations');ART.mkdir(parents=True,exist_ok=True)
def sha(s):return hashlib.sha256(s.encode()).hexdigest()
def restore():
    for p,s in ORIGINAL.items():p.write_text(s)
def run(name,selection):
    log=ART/(name+'.log');command=['./mvnw','-q','-Dtest='+selection,'test'];started=time.time()
    reports=B/'target/surefire-reports'
    for p in reports.glob('TEST-*.xml'):p.unlink()
    with log.open('w') as f:r=subprocess.run(command,cwd=B,stdout=f,stderr=subprocess.STDOUT)
    info={'name':name,'command':'cd /tmp/scoring-mutations/backend && '+' '.join(command),'exitCode':r.returncode,'seconds':round(time.time()-started,3),'log':str(log.relative_to(ART.parent.parent)),'tests':0,'failures':0,'errors':0,'skipped':0,'detectors':[]}
    for p in reports.glob('TEST-*.xml'):
        t=ET.parse(p).getroot()
        for k in ('tests','failures','errors','skipped'):info[k]+=int(t.attrib[k])
        for case in t.findall('testcase'):
            for f in case.findall('failure')+case.findall('error'):info['detectors'].append({'test':case.attrib['name'],'message':f.attrib.get('message','')})
    print(json.dumps(info),flush=True);return info
ALL='ScoringContractTest,ScoringCampaignContractTest,CampaignServiceTest'
mutations=[
('averaging-awarded-levels',A,'ScoreNode global = aggregateNodes(dimensionNodes, model.getAggregationRule(), 1.0, 0.0, 0.0);','''ScoreNode global = aggregateNodes(dimensionNodes, model.getAggregationRule(), 1.0, 0.0, 0.0);
        if (global.exactScore() != null) global = new ScoreNode(CanonicalScore.aggregate(dimensions.stream().filter(d -> d.getMaturityLevelNumber() != null).map(d -> CanonicalScore.of(d.getMaturityLevelNumber()-1).divide(CanonicalScore.of(maxLevel-1))).toList(), List.of(), AggregationRule.AVERAGE), global.weight(), global.totalQuestions(), global.totalScore(), global.exactIncludedCount(), global.exactCoverage(), global.state());''','ScoringContractTest#dimensionMappingThresholdChangesCannotChangeNumericGlobal'),
('discarding-zero-scores',A,'child.score() != null && ("computed".equals(child.state())','child.score() != null && child.score() > 0 && ("computed".equals(child.state())','ScoringContractTest#booleanDirectionAndConfiguredNotApplicableZeroRemainScoredAndAnswered'),
('exclusive-dimension-threshold',C,'score.compareTo(of(rule.getMinimumScore())) >= 0','score.compareTo(of(rule.getMinimumScore())) > 0','ScoringContractTest#preciseDimensionMinimumUsesInclusiveBoundaryBeforeDisplayRounding'),
('premature-parent-rounding',A,'.clamp(CanonicalScore.of(bounds.floor()), CanonicalScore.of(bounds.ceiling()));','.clamp(CanonicalScore.of(bounds.floor()), CanonicalScore.of(bounds.ceiling()));\n        if (score != null) score = CanonicalScore.of(maturityScoringService.roundAndClampNormalized(score.value()));','ScoringContractTest#nestedUnequalCountsDoNotFlattenOrRound'),
('ignoring-linked-limit',A,': ScoreLimits.evaluate(scoreLimits, stateRules, conditionalRules, matchingStateRules::contains,',': ScoreLimits.evaluate(List.of(), stateRules, conditionalRules, matchingStateRules::contains,','ScoringContractTest#scoreLimitsUsePreciseBoundsAndParentsReadLimitedScores'),
('wrong-open-answer-scale',A,': score.subtract(CanonicalScore.ONE).divide(CanonicalScore.of(maxLevel - 1)).clamp(CanonicalScore.ZERO, CanonicalScore.ONE);',': score.clamp(CanonicalScore.ZERO, CanonicalScore.ONE);','ScoringContractTest#manualOpenScoreUsesModelMaturityScaleWhileObjectiveManualScoresAreNormalized'),
('ignoring-included-count-withholding',A,'|| includedCount.compareTo(CanonicalScore.of(threshold(minimumIncludedCount))) < 0','|| false','ScoringContractTest#minimumIncludedCountEqualityAndCascade'),
('collapsing-raw-ratio-to-double',A,'? exactQuestionScore(score, answers.get(key), info, maxLevel, defaulted, overrides.contains(key)) : null;','? CanonicalScore.of(exactQuestionScore(score, answers.get(key), info, maxLevel, defaulted, overrides.contains(key)).value()) : null;','ScoringContractTest#nestedIndependentThirdsMeetExactHalfMinimum'),
('campaign-averages-rounded-display',P,'response.setOverallAverage(mean.multiply(CanonicalScore.of(scaleMaximum - 1)).add(CanonicalScore.ONE).value());','response.setOverallAverage(included.stream().mapToDouble(Assessment::getOverallAverage).average().orElse(0));','ScoringCampaignContractTest#original560And561CampaignMeansUseCanonicalScoresBeforeProjection')]
results=[]
try:
    baseline=run('corrected-baseline',ALL);assert baseline['exitCode']==0,baseline
    for name,p,old,new,selection in mutations:
        restore();text=ORIGINAL[p];assert text.count(old)==1,(name,text.count(old));p.write_text(text.replace(old,new));result=run(name,selection)
        result['originalSourceSha256']=sha(ORIGINAL[p]);result['mutatedSourceSha256']=sha(p.read_text());result['source']=str(p.relative_to(B));
        result['killed']=result['exitCode']!=0 and result['failures']>0 and result['errors']==0
        results.append(result);assert result['killed'],result
finally:
    restore();final=run('restored-corrected',ALL)
    report={'isolation':'Only /tmp/scoring-mutations source/target edited; shared repository scoring files untouched.','sourceSha256':{str(p.relative_to(B)):sha(s) for p,s in ORIGINAL.items()},'baseline':locals().get('baseline'),'mutations':results,'restored':final,'allSourcesRestored':all(p.read_text()==s for p,s in ORIGINAL.items())}
    (ART/'results.json').write_text(json.dumps(report,indent=2)+'\n')
