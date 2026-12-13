#!/usr/bin/env python3
"""Read-only independent audit of private full-table captures after historical apply.
No database writes or production scoring imports. Private captures stay outside git.
"""
import argparse, hashlib, json
from pathlib import Path
from fractions import Fraction
p=argparse.ArgumentParser();p.add_argument('private_directory',type=Path);p.add_argument('output_directory',type=Path);a=p.parse_args()
root=Path(__file__).resolve().parents[3];report=json.loads((root/'docs/scoring-correctness/artifacts/historical-comparison.json').read_text())
load=lambda name:json.loads((a.private_directory/(name+'.json')).read_text())
before=load('after-migration');after=load('after-apply');rerun=load('after-rerun')
ids={1,2,3,4,5,20,27,28,539,540,542,560,561,562};records={r['id']:r for r in report['records']}
assert sorted(ids)==sorted(r['id'] for r in records.values() if r['status']=='REVIEWABLE')
assert after==rerun,'Rerun changed persisted rows/audits/timestamps'
assert set(before)==set(after)
for table in before:
 if table not in ('assessments','dimension_results','assessment_scoring_repairs'):assert before[table]==after[table],('Unrelated table changed',table)
for table,field in [('assessments','id'),('dimension_results','assessment_id')]:
 assert [r for r in before[table] if r[field] not in ids]==[r for r in after[table] if r[field] not in ids],('Out-of-scope change',table)
assert before['assessment_scoring_repairs'] is None
assert len(after['assessment_scoring_repairs'])==14
assert {r['assessment_id'] for r in after['assessment_scoring_repairs']}==ids
summaries=[];actual_report=json.loads(json.dumps(report));actual_records={r['id']:r for r in actual_report['records']}
for id in sorted(ids):
 old=next(r for r in before['assessments'] if r['id']==id);new=next(r for r in after['assessments'] if r['id']==id);expected=records[id]['after']
 changed=[k for k in old if old[k]!=new[k]];allowed=set(expected)-{'dimensions'}
 assert set(changed)<=allowed,(id,changed)
 for k in allowed:assert new.get(k)==expected[k],(id,k)
 dims=[r for r in after['dimension_results'] if r['assessment_id']==id]
 assert len(dims)==len(expected['dimensions'])
 for want in expected['dimensions']:
  got=next(r for r in dims if r['id']==want['id'])
  assert all(got[k]==v for k,v in want.items()),(id,want['dimension_id'])
  prior=next(r for r in before['dimension_results'] if r['id']==want['id'])
  assert all(got[k]==v for k,v in prior.items() if k not in want),(id,'dimension metadata')
 audit=next(r for r in after['assessment_scoring_repairs'] if r['assessment_id']==id)
 assert audit['before_result']==records[id]['before'] and audit['after_result']==expected
 assert audit['report_hash']==report['reportHash'] and audit['input_fingerprint']==records[id]['inputFingerprint'] and audit['rolled_back_at'] is None
 actual_records[id]['after']={k:new[k] for k in allowed}
 actual_records[id]['after']['dimensions']=[{k:r[k] for k in expected['dimensions'][0]} for r in sorted(dims,key=lambda r:r['dimension_id'])]
 global_result=next(e for e in new['element_results'] if e['elementType']=='global')
 summaries.append({'id':id,'beforePercentage':old['overall_percentage_score'],'afterPercentage':new['overall_percentage_score'],'canonicalExact':global_result['exactScore'],'beforeDisplay':old['overall_average'],'afterDisplay':new['overall_average'],'awardedLevel':new['overall_maturity_level_number'],'elementCount':len(new['element_results']),'dimensionCount':len(dims),'changedAssessmentFields':changed})
for cohort in actual_report['campaignComparisons']:
 scores=[Fraction(next(e for e in r['element_results'] if e['elementType']=='global')['exactScore']) for r in after['assessments'] if r['campaign_id']==cohort['campaignId'] and r['id'] in ids]
 mean=sum(scores)/len(scores)
 cohort['afterExactMean']=str(mean);cohort['afterNormalizedMean']=float(mean);cohort['afterProjectedMean']=float(1+(cohort['scoreScaleMaximum']-1)*mean)
# This report contains actual persisted fields, not proposed replacements. Its original
# reviewed report metadata is retained only for identity/scope checks by the separate oracle.
path=a.output_directory/'stored-results-for-independent-audit.json';path.write_text(json.dumps(actual_report,indent=2)+'\n')
out={'status':'PASS','database':report['database'],'historicalWritesApplied':True,'appliedIds':sorted(ids),'excludedIds':[21,26],'allExcludedAndOtherAssessmentRowsExactlyPreserved':True,'allOriginalResponsesAndReviewerDecisionsPreserved':True,'allUnrelatedTablesAndFrozenCampaignSnapshotsPreserved':True,'fullDatabaseApplyRerunUnchanged':True,'auditRows':14,'allAuditBeforeAfterFieldsAndDimensionIdsMatchReviewedReport':True,'all254PersistedElementsMatchReviewedAfter':sum(r['elementCount'] for r in summaries)==254,'assessments':summaries,'privateSnapshotSha256':{name:hashlib.sha256((a.private_directory/(name+'.json')).read_bytes()).hexdigest() for name in ('before','after-migration','after-apply','after-rerun')}}
(a.output_directory/'storage-and-idempotency.json').write_text(json.dumps(out,indent=2)+'\n');print(json.dumps({k:v for k,v in out.items() if k not in ('assessments','privateSnapshotSha256')},indent=2))
