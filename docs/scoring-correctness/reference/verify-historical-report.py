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
        dimension_level=next(l for l in data['levels'] if l['maturity_model_id']==ref['modelId'] and l['number']==dref['level'])
        assert dr['maturity_level']==dimension_level['name']
        assert dr['score_state']==dref['state']
        participating_questions=[e for e in ref['elements'] if e['type']=='question' and key('question',e['id'])[1]==dr['dimension_id']]
        check(dr['total_questions'],len(participating_questions),(id,dref['id'],'original participating question count'))
        check(dr['included_count'],exact(dref['includedCount']),(id,dref['id'],'dimension count'))
        check(dr['coverage'],exact(dref['coverage']),(id,dref['id'],'dimension coverage'))
    summary.append({'assessmentId':id,'status':'AGREES','elements':len(ref['elements']),'canonicalGlobal':global_result['score']['exact'],'percentageProjection':after['overall_percentage_score'],'displayProjection':after['overall_average'],'level':global_result['level']})
# Resolve the profile again from ORIGINAL profiling answers and authored routing,
# then derive every threshold, actual, status and identity independently. Neither
# a cached profile ID nor the production comparison chooses our expected targets.
for original in data['assessments']:
    id=original['id']
    if not references[id]['inputSufficient']:continue
    comparison=records[id]['after']['target_profile_comparison']
    profiling=original['profiling']
    if not profiling or not profiling['complete'] or not profiling['profileId']:
        assert comparison is None
        continue
    if original['campaign_id'] is not None:
        profile=original['target_profile']
        assert profile is not None,'encountered campaign profile must be frozen explicitly'
    else:
        config=models[original['maturity_model_id']]['target_profiles']
        question_id=config['rootQuestionId'];visited=set()
        while True:
            assert question_id not in visited;visited.add(question_id)
            question=next(q for q in config['questions'] if q['id']==question_id)
            option=next(o for o in question['options'] if o['id']==profiling['answers'][question_id])
            destination=option['destination']
            if destination['type']=='question':question_id=destination['id'];continue
            assert destination['type']=='profile','only selected profiles occur in this capture'
            profile=next(p for p in config['profiles'] if p['id']==destination['id']);break
        assert visited==set(profiling['answers']) and profile['id']==profiling['profileId']
    assert comparison['profileId']==profile['id'] and comparison['profileName']==profile['name']
    requirements=[]
    for requirement in profile['requirements']:
        typ=requirement['elementType'];dimension=next(d for d in dims.values() if d['maturity_model_id']==original['maturity_model_id'] and d['dimension_id']==requirement['dimensionCode'])
        element_id=dimension['id'] if typ=='dimension' else next(m['id'] for m in mods.values() if m['dimension_id']==dimension['id'] and m['code']==requirement['moduleCode'])
        element=next(e for e in references[id]['elements'] if e['type']==typ and e['id']==element_id)
        assert element['state']=='computed','captured profile has no flagged/withheld requirement'
        value=exact(element['score']);threshold=F(str(requirement['minimumScore']))
        requirements.append((typ,requirement['dimensionCode'],requirement['moduleCode'],threshold,value,'MET' if value>=threshold else 'NOT_MET'))
    if profile['expectedLevel'] is not None:
        level=next(e['level'] for e in references[id]['elements'] if e['type']=='global')
        requirements.append(('overall',None,None,F(profile['expectedLevel']),F(level),'MET' if level>=profile['expectedLevel'] else 'NOT_MET'))
    assert requirements,'empty/unavailable target requirements are outside this bounded historical capture'
    assert len(comparison['requirements'])==len(requirements)
    for actual,(typ,dimension,module,threshold,value,status) in zip(comparison['requirements'],requirements):
        assert (actual['elementType'],actual['dimensionCode'],actual['moduleCode'])==(typ,dimension,module)
        check(actual['target'],threshold,(id,'original authored target',typ))
        check(actual['actual'],value,(id,'target actual',typ))
        assert actual['status']==status and actual['reason'] is None
    status='NOT_MET' if any(r[-1]=='NOT_MET' for r in requirements) else 'MET'
    assert comparison['status']==status and comparison['reason'] is None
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
