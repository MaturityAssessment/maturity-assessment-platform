#!/usr/bin/env python3
"""Bounded independent exact audit for the 2026-12-12 historical input capture.

Reads a private scoring-only capture; emits only numerical expected results and IDs.
Supported only for the rule shapes actually captured (asserts all other shapes).
Never calls production code or reads prior/initial aggregate scores as expected data.
Unproven legacy manual score units are a blocked row, never silently transformed.
"""
import argparse,hashlib,json
from collections import defaultdict
from fractions import Fraction as F
from pathlib import Path

def frac(v):return F(str(v))
def rec(v):return None if v is None else {'exact':str(v),'value':float(v)}
def normalized(q,r,n):
    if r is None:return None
    if r['manual_score'] is not None:
        assert r['validation_status'] in ('ACCEPTED','ADJUSTED')
        assert q['type']=='open_answer' or r['validation_status']=='ADJUSTED'
        assert not isinstance(r['response'],dict)  # No reviewed N/A in this fixed capture.
        v=frac(r['manual_score'])
        if q['type']=='open_answer':
            assert 1<=v<=n and v.denominator==1
            return (v-1)/(n-1)
        if not 0<=v<=1:raise ValueError('legacy objective manual score outside normalized units: question '+str(q['id']))
        return v
    answer=r['response']
    if isinstance(answer,dict) and answer.get('notApplicable') is True:return frac(q['not_applicable_score'])
    typ=q['type']
    if typ=='boolean':return F(bool(int(answer))==q['boolean_correct_answer'])
    if typ=='likert':
        v=F(int(answer)-1,q['scale_point_count']-1)
        return v if q['scale_high_point_is_maximum'] else 1-v
    if typ in ('numeric','percentage'):
        v=F(int(answer)-q['range_min'],q['range_max']-q['range_min'])
        return v if q['range_high_value_is_maximum'] else 1-v
    if typ=='multiple_choice':
        choices=json.loads(q['choice_options'])
        if r['choice_index'] is not None:return frac(choices[r['choice_index']]['score'])
        v=frac(answer);assert any(frac(c['score'])==v for c in choices)
        return v
    if typ=='open_answer':return None
    raise AssertionError('unencountered type '+typ)

def aggregate(children,method):
    included=[(s,w) for s,w in children if s is not None]
    if not included:return None
    vs=[s for s,w in included]
    if method=='AVERAGE':return sum(vs)/len(vs)
    if method=='WEIGHTED_AVERAGE':
        den=sum(w for s,w in included)
        return sum(s*w for s,w in included)/den if den else F(0)
    raise AssertionError('unencountered aggregation '+method)

def completion(children,method):
    if not children:return F(0),F(0)
    values=[F(0) if state=='withheld' else count for count,weight,state in children]
    count=sum(values)/len(values)
    total=sum(weight for childcount,weight,state in children)
    coverage=sum(value*child[1] for value,child in zip(values,children))/total if method=='WEIGHTED_AVERAGE' and total else count
    return count,coverage

def append_parent(elements,typ,id,value,children,method,**extra):
    count,coverage=completion(children,method)
    state='withheld' if value is None else 'computed'
    elements.append({'type':typ,'id':id,'score':rec(value),'state':state,'includedCount':rec(count),'coverage':rec(coverage),**extra})
    return count,coverage,state

def calculate(data):
    models={m['id']:m for m in data['models']};levels=defaultdict(list);ds=defaultdict(list);ms=defaultdict(list);ps=defaultdict(list);qs=defaultdict(list);rules=defaultdict(list);rs=defaultdict(dict)
    for r in data['levels']:levels[r['maturity_model_id']].append(r)
    for r in data['dimensions']:ds[r['maturity_model_id']].append(r)
    for r in data['modules']:ms[r['dimension_id']].append(r)
    for r in data['practices']:ps[r['module_id']].append(r)
    for r in data['questions']:qs[r['practice_id']].append(r)
    for r in data['mappingRules']:rules[r['dimension_id']].append(r)
    for r in data['responses']:rs[r['assessment_id']][r['question_id']]=r
    out=[]
    for a in data['assessments']:
        m=models[a['maturity_model_id']];n=len(levels[m['id']]);answers=rs[a['id']];elements=[];missing_required=[]
        try:
            # Refuse unrelated general-rule interpretation; captured historical versions have no active gates/limits.
            for owners in (ds[m['id']],*[ms[d['id']] for d in ds[m['id']]],*[ps[mod['id']] for d in ds[m['id']] for mod in ms[d['id']]]):
                for owner in owners:
                    assert not owner['child_state_gating_rules'] and not owner['conditional_gating_rules'] and not owner['score_limits']
                    assert not owner['minimum_coverage'] and not owner['minimum_included_count']
            dimension_values=[];dimension_metrics=[]
            for d in ds[m['id']]:
                module_values=[];module_metrics=[]
                for mod in ms[d['id']]:
                    assert mod['visible']
                    practice_values=[];practice_metrics=[]
                    for p in ps[mod['id']]:
                        local=qs[p['id']];bycode={q['code']:q for q in local};byid={q['id']:q for q in local};cache={}
                        def visible(q):
                            if q['id'] in cache:return cache[q['id']]
                            def predicate(node):
                                kind=node['kind']
                                if kind in ('and','or'):
                                    vals=[predicate(c) for c in node['conditions']]
                                    if kind=='and':return False if False in vals else None if None in vals else True
                                    return True if True in vals else None if None in vals else False
                                assert kind=='parent'
                                parent=bycode[node['code']];response=answers.get(parent['id'])
                                if not visible(parent) or response is None:return None
                                answer=response['response'];pred=node['predicate']
                                if pred['kind']=='answered':return True
                                assert pred['kind']=='in'
                                if parent['type']=='boolean':answer=bool(int(answer))
                                return answer in pred['values']
                            if q['branching_rule']:result=predicate(q['branching_rule']['when']) is True
                            elif q['depends_on_question_id'] is not None:
                                parent=byid[q['depends_on_question_id']];r=answers.get(parent['id']);condition=json.loads(q['dependency_condition']) if q['dependency_condition'] else {'type':'boolean','answers':[True]}
                                assert condition['type']=='boolean'
                                result=visible(parent) and r is not None and bool(int(r['response'])) in condition['answers']
                            else:result=True
                            cache[q['id']]=result;return result
                        question_values=[];question_metrics=[]
                        for q in local:
                            presented=visible(q)
                            response=answers.get(q['id'])
                            answered=response is not None and response['response'] is not None and (not isinstance(response['response'],str) or bool(response['response'].strip()))
                            if presented and q['required'] and not answered:missing_required.append(q['id'])
                            if not presented:
                                if q['hidden_score'] is None:continue
                                value=frac(q['hidden_score']);count=F(100);state='computed';source='default'
                            else:
                                value=normalized(q,response,n);count=F(100 if answered else 0)
                                state='computed' if value is not None else 'unscored' if answered else 'unanswered'
                                source='respondent' if answered else None
                            elements.append({'type':'question','id':q['id'],'score':rec(value),'state':state,'includedCount':rec(count),'coverage':rec(count),'visible':presented,'scoreSource':source})
                            question_values.append((value,frac(q['weight'])))
                            question_metrics.append((count,frac(q['weight']),state))
                        value=aggregate(question_values,p['aggregation_rule']);count,cov,state=append_parent(elements,'practice',p['id'],value,question_metrics,p['aggregation_rule']);practice_values.append((value,frac(p['weight'])));practice_metrics.append((count,frac(p['weight']),state))
                    value=aggregate(practice_values,mod['aggregation_rule']);count,cov,state=append_parent(elements,'module',mod['id'],value,practice_metrics,mod['aggregation_rule']);module_values.append((value,frac(mod['weight'])));module_metrics.append((count,frac(mod['weight']),state))
                value=aggregate(module_values,d['aggregation_rule']);level=None if value is None else max(r['level_number'] for r in rules[d['id']] if value>=frac(r['minimum_score']))
                count,cov,state=append_parent(elements,'dimension',d['id'],value,module_metrics,d['aggregation_rule'],level=level);dimension_values.append((value,frac(d['weight'])));dimension_metrics.append((count,frac(d['weight']),state))
            value=aggregate(dimension_values,m['aggregation_rule']);scaled=value*n if value is not None else None
            level=None if value is None else max(1,min(n,(scaled.numerator+scaled.denominator-1)//scaled.denominator))
            append_parent(elements,'global',a['id'],value,dimension_metrics,m['aggregation_rule'],percentage=rec(value*100) if value is not None else None,projected=rec(1+(n-1)*value) if value is not None else None,level=level)
            out.append({'assessmentId':a['id'],'modelId':m['id'],'version':m['version'],'inputSufficient':not missing_required,'numericalInputsSufficient':True,'reason':('Missing original required response: question '+','.join(map(str,missing_required))) if missing_required else None,'missingRequiredQuestionIds':missing_required,'elements':elements})
        except ValueError as ex:
            out.append({'assessmentId':a['id'],'modelId':m['id'],'version':m['version'],'inputSufficient':False,'numericalInputsSufficient':False,'reason':str(ex)})
    return out

def main():
    parser=argparse.ArgumentParser();parser.add_argument('private_input',type=Path);parser.add_argument('output',type=Path);args=parser.parse_args()
    raw=args.private_input.read_bytes();data=json.loads(raw);expected=calculate(data)
    # Prove this oracle has no dependency on prior aggregate, stored initialScore, or snapshot values.
    import copy
    poisoned=copy.deepcopy(data)
    for a in poisoned['assessments']:
        for k in ('overall_average','overall_percentage_score','overall_maturity_level','element_results','target_profile_comparison'):a[k]='poison'
    poisoned['dimensionResults']=['poison']
    for r in poisoned['responses']:r['initial_score']='poison'
    assert calculate(poisoned)==expected
    doc={'schemaVersion':1,'inputSha256':hashlib.sha256(raw).hexdigest(),'boundedOracle':'No gates/limits; only encountered AVERAGE/WEIGHTED_AVERAGE and boolean branch conditions. Legacy out-of-unit objective reviewer scores and absent visible required responses block repair. Partial known-input scores are retained only as candidate explanations. Prior aggregate/initial-score poison audit passed.','assessments':expected}
    args.output.write_text(json.dumps(doc,indent=2)+'\n')
    for a in expected:print(a['assessmentId'],a['elements'][-1] if a['inputSufficient'] else a['reason'])
if __name__=='__main__':main()
