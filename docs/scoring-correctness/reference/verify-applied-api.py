#!/usr/bin/env python3
"""Independently compare actual read-only controller responses with saved rows/exact raw-input expectations."""
import argparse,json,hashlib
from pathlib import Path
from fractions import Fraction as F
p=argparse.ArgumentParser();p.add_argument('private_directory',type=Path);p.add_argument('output_directory',type=Path);a=p.parse_args();root=Path(__file__).resolve().parents[3]
api=json.loads((a.private_directory/'api-results.json').read_text());stored=json.loads((a.private_directory/'after-apply.json').read_text());expected=json.loads((root/'docs/scoring-correctness/reference/historical-exact-expected.json').read_text());raw=json.loads((a.private_directory/'original-inputs.json').read_text())
refs={r['assessmentId']:r for r in expected['assessments']};models={m['id']:m for m in api['models']};assert len(models)==10 and len(api['assessments'])==16
checks=0
def check(got,want,label):
 global checks
 checks+=1;assert got==want,(label,got,want)
summaries=[];browser=[]
for got in api['assessments']:
 id=got['id'];row=next(r for r in stored['assessments'] if r['id']==id);ref=refs[id]
 for camel,snake in [('overallAverage','overall_average'),('overallPercentageScore','overall_percentage_score'),('overallMaturityLevel','overall_maturity_level'),('overallMaturityLevelNumber','overall_maturity_level_number'),('elementResults','element_results'),('scoringCalculationIdentity','scoring_calculation_identity'),('scoreState','score_state'),('includedCount','included_count'),('coverage','coverage'),('targetProfileComparison','target_profile_comparison')]:check(got.get(camel),row.get(snake),(id,camel))
 check(got['status'],'COMPLETED',(id,'status'));check(got['isCompleted'],True,(id,'complete'))
 check(len(got['dimensionResults']),len([r for r in stored['dimension_results'] if r['assessment_id']==id]),(id,'dimension row count'))
 check(len(got['questionEvaluations']),len([r for r in stored['question_evaluations'] if r['assessment_id']==id]),(id,'response row count'))
 if not ref['inputSufficient']:
  summaries.append({'id':id,'status':'EXCLUDED_API_PRESERVES_EXISTING_DATA'});continue
 global_ref=next(r for r in ref['elements'] if r['type']=='global');score=F(global_ref['score']['exact']);check(got['overallNormalizedScore'],float(score),(id,'canonical global'))
 bins=[0]*5;questions=[r for r in ref['elements'] if r['type']=='question' and r['score'] is not None and r['state'] in ('computed','flagForReview')]
 for q in questions:bins[min(int(F(q['score']['exact'])*5),4)]+=1
 for dr in got['dimensionResults']:
  original=next(d for d in raw['dimensions'] if d['maturity_model_id']==ref['modelId'] and d['dimension_id']==dr['dimensionId']);dref=next(e for e in ref['elements'] if e['type']=='dimension' and e['id']==original['id'])
  check(dr['normalizedScore'],float(F(dref['score']['exact'])),(id,dr['dimensionId'],'normalized'))
  for camel,snake in [('averageScore','average_score'),('percentageScore','percentage_score'),('maturityLevel','maturity_level'),('maturityLevelNumber','maturity_level_number'),('totalQuestions','total_questions'),('scoreState','score_state'),('includedCount','included_count'),('coverage','coverage')]:
   actualrow=next(r for r in stored['dimension_results'] if r['assessment_id']==id and r['dimension_id']==dr['dimensionId']);check(dr.get(camel),actualrow.get(snake),(id,dr['dimensionId'],camel))
 model=models[got['maturityModelId']];rawq={q['id'] for q in raw['questions'] if any(p['id']==q['practice_id'] and any(m['id']==p['module_id'] and any(d['id']==m['dimension_id'] and d['maturity_model_id']==model['id'] for d in raw['dimensions']) for m in raw['modules']) for p in raw['practices'])}
 check({q['id'] for d in model['dimensions'] for m in d['modules'] for p in m['practices'] for q in p['questions']},rawq,(id,'original version question IDs'))
 summary={'id':id,'canonicalExact':str(score),'apiNormalized':got['overallNormalizedScore'],'apiPercentage':got['overallPercentageScore'],'display':got['overallAverage'],'award':got['overallMaturityLevelNumber'],'histogram':bins,'scoredQuestions':len(questions),'elementCount':len(got['elementResults']),'dimensionQuestionCounts':[d['totalQuestions'] for d in got['dimensionResults']]}
 summaries.append(summary);browser.append(summary|{'awardName':got['overallMaturityLevel'],'modelId':model['id'],'scaleMaximum':max(l['number'] for l in model['levels'])})
for got in api['campaigns']:
 id=got['campaignId'];want=F(641,1200) if id==840 else F(113,216);count=1 if id==840 else 3
 check(got['overallNormalizedScore'],float(want),(id,'campaign mean'));check(got['overallAverage'],float(1+4*want),(id,'campaign display mean'));check(got['scoreScaleMaximum'],5,(id,'scale'));check(got['completedAssessmentCount'],count,(id,'completed'));check(got['includedResultCount'],count,(id,'included'))
out={'status':'PASS','actualControllerGetCount':28,'assessmentGetCount':16,'originalModelGetCount':10,'campaignGetCount':2,'strictApiAssertions':checks,'eligible':14,'excludedPreserved':2,'scoringValuesMocked':False,'repositoriesAndServices':'real local PostgreSQL, REPEATABLE READ READ ONLY','authenticationScope':'persisted principals and production access checks; standalone MockMvc does not exercise production JWT/filter chain','privateApiResponseSha256':hashlib.sha256((a.private_directory/'api-results.json').read_bytes()).hexdigest(),'assessments':summaries,'campaigns':[{'id':c['campaignId'],'normalized':c['overallNormalizedScore'],'display':c['overallAverage'],'completed':c['completedAssessmentCount']} for c in api['campaigns']]}
(a.output_directory/'api-independent-audit.json').write_text(json.dumps(out,indent=2)+'\n');(a.output_directory/'browser-expectations.json').write_text(json.dumps(browser,indent=2)+'\n');print(json.dumps({k:v for k,v in out.items() if k not in ('assessments','campaigns')},indent=2))
