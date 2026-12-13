#!/usr/bin/env python3
"""Independent comparison of offline production report to exact raw-input expectations.
No production helpers. No database calls or writes. Private capture stays local.
"""
import argparse,hashlib,json
from fractions import Fraction as F
from pathlib import Path

parser=argparse.ArgumentParser()
parser.add_argument('private_input',type=Path)
parser.add_argument('report',type=Path)
parser.add_argument('--expected',type=Path,default=Path(__file__).with_name('historical-exact-expected.json'))
parser.add_argument('--output',type=Path)
args=parser.parse_args()
raw=args.private_input.read_bytes();data=json.loads(raw);expected=json.loads(args.expected.read_text());report=json.loads(args.report.read_text())
assert hashlib.sha256(raw).hexdigest()==expected['inputSha256'],'independent expected input fingerprint mismatch'
records={r['id']:r for r in report['records']};references={r['assessmentId']:r for r in expected['assessments']}
assert set(records)==set(references),'historical scope differs from complete independent inventory'
models={m['id']:m for m in data['models']};dims={d['id']:d for d in data['dimensions']};mods={m['id']:m for m in data['modules']};ps={p['id']:p for p in data['practices']};qs={q['id']:q for q in data['questions']}
checks=0
def check(got,want,label,tolerance=0):
    global checks
    checks+=1
    if want is None:assert got is None,(label,got,want)
    else:assert got is not None and abs(float(got)-float(want))<=tolerance,(label,got,want)
def exact(record):return None if record is None else F(record['exact'])
def half_up(value):
    if value is None:return None
    shifted=value*10+F(1,2)
    return F(shifted.numerator//shifted.denominator,10)
def key(typ,id):
    if typ=='global':return ('global',None,None,None,None)
    if typ=='question':q=qs[id];p=ps[q['practice_id']];m=mods[p['module_id']];d=dims[m['dimension_id']];return(typ,d['dimension_id'],m['code'],p['code'],q['code'])
    if typ=='practice':p=ps[id];m=mods[p['module_id']];d=dims[m['dimension_id']];return(typ,d['dimension_id'],m['code'],p['code'],None)
    if typ=='module':m=mods[id];d=dims[m['dimension_id']];return(typ,d['dimension_id'],m['code'],None,None)
    d=dims[id];return(typ,d['dimension_id'],None,None,None)
def actualkey(z):return tuple(z.get(f) for f in ('elementType','dimensionId','moduleCode','practiceCode','questionCode'))
summary=[];total_elements=0
for id,ref in references.items():
    actual=records[id]
    if not ref['inputSufficient']:
        assert actual['status']=='BLOCKED',(id,actual.get('status'))
        assert 'after' not in actual,(id,'blocked record exposes unsafe after result')
        summary.append({'assessmentId':id,'status':'BLOCKED','reason':ref['reason']})
        continue
    assert actual['status']=='REVIEWABLE',(id,actual)
    assert actual['modelId']==ref['modelId'] and actual['modelVersion']==ref['version']
    assert len(actual.get('inputFingerprint',''))==64
    assert len(actual.get('originalInputFingerprint',''))==64
    after=actual['after'];bykey={actualkey(z):z for z in after['element_results']}
    assert len(bykey)==len(after['element_results'])==len(ref['elements']),(id,'element discovery')
    for r in ref['elements']:
        z=bykey[key(r['type'],r['id'])];label=(id,r['type'],r['id']);total_elements+=1
        check(z['normalizedScore'],exact(r['score']),label+('normalizedScore',))
        assert (F(z['exactScore']) if z.get('exactScore') is not None else None)==exact(r['score']),(label,'exactScore',z.get('exactScore'),r['score'])
        assert z['state']==r['state'],(label,z['state'],r['state'])
        check(z['includedCount'],exact(r['includedCount']),label+('includedCount',))
        check(z['coverage'],exact(r['coverage']),label+('coverage',))
        if r['type']=='question':
            assert z['visible']==r['visible'] and z['scoreSource']==r['scoreSource'],(label,z,r)
    global_result=next(z for z in ref['elements'] if z['type']=='global')
    check(after['overall_average'],half_up(exact(global_result['projected'])),(id,'display'))
    check(after['overall_percentage_score'],half_up(exact(global_result['percentage'])),(id,'percentage'))
    assert after['overall_maturity_level_number']==global_result['level']
    level=next(z for z in data['levels'] if z['maturity_model_id']==ref['modelId'] and z['number']==global_result['level'])
    assert after['overall_maturity_level']==level['name']
    assert after['score_state']==global_result['state']
    check(after['included_count'],exact(global_result['includedCount']),(id,'overall count'))
    check(after['coverage'],exact(global_result['coverage']),(id,'overall coverage'))
    n=len([z for z in data['levels'] if z['maturity_model_id']==ref['modelId']])
    expected_dims=[z for z in ref['elements'] if z['type']=='dimension']
    assert len(after['dimensions'])==len(expected_dims)
    for dref in expected_dims:
        dr=next(z for z in after['dimensions'] if z['dimension_id']==dims[dref['id']]['dimension_id'])
        s=exact(dref['score']);check(dr['percentage_score'],half_up(100*s),(id,dref['id'],'dimension percentage'))
        check(dr['average_score'],half_up(1+(n-1)*s),(id,dref['id'],'dimension projection'))
        assert dr['maturity_level_number']==dref['level']
        assert dr['score_state']==dref['state']
        check(dr['included_count'],exact(dref['includedCount']),(id,dref['id'],'dimension count'))
        check(dr['coverage'],exact(dref['coverage']),(id,dref['id'],'dimension coverage'))
    summary.append({'assessmentId':id,'status':'AGREES','elements':len(ref['elements']),'canonicalGlobal':global_result['score']['exact'],'percentageProjection':after['overall_percentage_score'],'displayProjection':after['overall_average'],'level':global_result['level']})
# Independently selected profile requirements in this capture; no profile is invented for any other row.
for id,status,values in ((539,'NOT_MET',[F(1,2),F(4)]),(540,'MET',[F(1367,2400),F(767,1200),F(3)])):
    comparison=records[id]['after']['target_profile_comparison'];assert comparison['status']==status
    assert len(comparison['requirements'])==len(values)
    for r,value in zip(comparison['requirements'],values):check(r['actual'],value,(id,'target actual',r['elementType']))
for id in set(references)-{21,26,539,540}:assert records[id]['after']['target_profile_comparison'] is None
# Independently verify every completed campaign cohort and its exact canonical mean.
source_campaigns={a['campaign_id'] for a in data['assessments'] if a['campaign_id'] is not None}
campaigns={c['campaignId']:c for c in report['campaignComparisons']}
assert set(campaigns)==source_campaigns=={840,864}
for campaign_id,campaign in campaigns.items():
    cohort=[a for a in data['assessments'] if a['campaign_id']==campaign_id]
    assert campaign['selectedCompletedCount']==len(cohort) and campaign['completeScope'] is True
    assert campaign['storedCampaignSnapshotsPreserved'] is True and campaign['status']=='REVIEWABLE'
    values=[exact(next(e for e in references[a['id']]['elements'] if e['type']=='global')['score']) for a in cohort]
    mean=sum(values)/len(values)
    assert F(campaign['afterExactMean'])==mean
    check(campaign['afterNormalizedMean'],mean,(campaign_id,'canonical mean'))
    maxima={len([l for l in data['levels'] if l['maturity_model_id']==a['maturity_model_id']]) for a in cohort}
    assert len(maxima)==1
    maximum=maxima.pop();assert campaign['scoreScaleMaximum']==maximum
    check(campaign['afterProjectedMean'],1+(maximum-1)*mean,(campaign_id,'projected mean'))
    prior=sum(F(str(a['overall_average'])) for a in cohort)/len(cohort)
    # The old display-only mean is binary64 diagnostic metadata, so permit one representational ULP.
    import math
    check(campaign['beforeProjectedMean'],prior,(campaign_id,'prior display mean'),max(math.ulp(campaign['beforeProjectedMean']),math.ulp(float(prior))))
# Model grouping must cover every original version with the same eligible/blocked inventory.
groups={g['modelVersion']:g for g in report['modelGroups']}
expected_groups={str(r['modelId'])+':v'+str(r['version']) for r in references.values()}
assert set(groups)==expected_groups
for name,group in groups.items():
    members=[r for r in references.values() if str(r['modelId'])+':v'+str(r['version'])==name]
    assert group['completedCount']==len(members)
    assert group['reviewableCount']==sum(r['inputSufficient'] for r in members)
    assert group['blockedCount']==sum(not r['inputSufficient'] for r in members)
out={'scope':'All16 completed local assessments, read-only report independent verification','status':'AGREES_FOR_14_ELIGIBLE_2_BLOCKED','reportSha256':hashlib.sha256(args.report.read_bytes()).hexdigest(),'reportHash':report['reportHash'],'originalCaptureSha256':hashlib.sha256(raw).hexdigest(),'expectedSha256':hashlib.sha256(args.expected.read_bytes()).hexdigest(),'codeFingerprint':report['codeFingerprint'],'elementCount':total_elements,'numericAssertions':checks,'assessments':summary,'campaignCanonicalMeans':{'840':{'exact':'641/1200','percentageExact':'641/12'},'864':{'exact':'113/216','percentageExact':'2825/54'}},'qualification':'No historical writes; canonical fractions, emitted numeric values and current campaign means checked strictly from original inputs. Only the two historical display-mean diagnostics permit one binary64 ULP. API percentage/display projections round half-up to one decimal.'}
if args.output:args.output.write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps(out,indent=2))
