#!/usr/bin/env python3
"""Independent reviewer derivation using expanded question coefficients.

Retained from the separate review agent; imports neither the reference calculator
nor any production scoring helper. Inputs are a private raw capture and its public
exact expected fixture. Scope is the encountered 2026-12-12 historical shapes.
"""
import argparse
parser=argparse.ArgumentParser()
parser.add_argument('private_input',type=__import__('pathlib').Path)
parser.add_argument('expected',type=__import__('pathlib').Path)
args=parser.parse_args()
import json
from fractions import Fraction as R
from collections import defaultdict
from pathlib import Path
D=json.loads(args.private_input.read_text());E=json.loads(args.expected.read_text())
models={m['id']:m for m in D['models']}; levels=defaultdict(list); dims=defaultdict(list);mods=defaultdict(list);pracs=defaultdict(list);questions=defaultdict(list)
for src,key,out in [('levels','maturity_model_id',levels),('dimensions','maturity_model_id',dims),('modules','dimension_id',mods),('practices','module_id',pracs),('questions','practice_id',questions)]:
    for x in D[src]:out[x[key]].append(x)
count=0
for a in D['assessments']:
    exp=next(e for e in E['assessments'] if e['assessmentId']==a['id']);rs={r['question_id']:r for r in D['responses'] if r['assessment_id']==a['id']};n=len(levels[a['maturity_model_id']]);scores={};polys={};weights={};metrics={};states={};participation={};blocked=False
    def expand(scope,entity,children):
        useful=[c for c in children if polys[c]];weights[entity]=R(str(scope.get('weight',1)));method=scope['aggregation_rule'];assert method in ('AVERAGE','WEIGHTED_AVERAGE')
        ws=[weights[c] if method=='WEIGHTED_AVERAGE' else R(1) for c in useful];den=sum(ws);p=defaultdict(R)
        for c,w in zip(useful,ws):
            for k,v in polys[c].items():p[k]+=v*w/den if den else R(0)
        polys[entity]=dict(p)
        state='computed' if useful else 'withheld';states[entity]=state
        contribution=[R(0) if states[c]=='withheld' else metrics[c][0] for c in children]
        count=sum(contribution)/len(children) if children else R(0)
        denominator=sum(weights[c] for c in children)
        coverage=sum(weights[c]*v for c,v in zip(children,contribution))/denominator if method=='WEIGHTED_AVERAGE' and denominator else count
        metrics[entity]=(count,coverage)
        out=next(e for e in exp.get('elements',[]) if (e['type'],e['id'])==entity) if exp.get('numericalInputsSufficient',exp['inputSufficient']) else None
        if out is not None:
            value=sum(scores[k]*v for k,v in p.items()) if p else None
            assert value==(R(out['score']['exact']) if out['score'] else None),(a['id'],entity,value,out)
            assert (out['state'],R(out['includedCount']['exact']),R(out['coverage']['exact']))==(state,count,coverage),(a['id'],entity,metrics[entity],out)
    for d in dims[a['maturity_model_id']]:
        for m in mods[d['id']]:
            assert m['visible']
            for p in pracs[m['id']]:
                local=questions[p['id']];qbycode={q['code']:q for q in local};qbyid={q['id']:q for q in local}
                def active(q):
                    if q['branching_rule']:
                        tree=q['branching_rule']['when'];assert tree['kind']=='and'
                        for c in tree['conditions']:
                            assert c['kind']=='parent';parent=qbycode[c['code']];r=rs.get(parent['id'])
                            if not active(parent) or r is None:return False
                            if c['predicate']['kind']=='in':
                                assert parent['type']=='boolean' and r['response'] in (0,1,True,False)
                                if bool(r['response']) not in c['predicate']['values']:return False
                            else:assert c['predicate']['kind']=='answered'
                        return True
                    elif q['depends_on_question_id'] is not None:
                        par=qbyid[q['depends_on_question_id']];r=rs.get(par['id']);assert json.loads(q['dependency_condition'])=={'type':'boolean','answers':[True]}
                        return active(par) and r is not None and r['response'] in (1,True)
                    return True
                for q in local:
                    r=rs.get(q['id']);v=None;key=('question',q['id']);weights[key]=R(str(q['weight']))
                    if not active(q):v=R(str(q['hidden_score'])) if q['hidden_score'] is not None else None
                    elif r is not None:
                        raw=r['response'];manual=r['manual_score'] if r['validation_status'] in ('ACCEPTED','ADJUSTED') else None
                        if manual is not None:
                            if q['type']=='open_answer':v=(R(str(manual))-1)/(n-1)
                            elif not 0<=manual<=1:blocked=True;continue
                            else:v=R(str(manual))
                        elif q['type']=='boolean':assert raw in (0,1);v=R(int(bool(raw)==q['boolean_correct_answer']))
                        elif q['type']=='likert':v=R(int(raw)-1,q['scale_point_count']-1);v=v if q['scale_high_point_is_maximum'] else 1-v
                        elif q['type'] in ('numeric','percentage'):v=R(int(raw)-q['range_min'],q['range_max']-q['range_min']);v=v if q['range_high_value_is_maximum'] else 1-v
                        elif q['type']=='multiple_choice':
                            opts=json.loads(q['choice_options']);v=R(str(opts[r['choice_index']]['score'])) if r['choice_index'] is not None else R(str(raw));assert any(R(str(o['score']))==v for o in opts)
                        else:assert q['type']=='open_answer'
                    if v is not None:scores[q['id']]=v
                    polys[key]={q['id']:R(1)} if v is not None else {}
                    participation[key]=active(q) or q['hidden_score'] is not None
                    answered=active(q) and r is not None
                    defaulted=not active(q) and q['hidden_score'] is not None
                    states[key]='unanswered' if not answered and not defaulted else 'unscored' if v is None else 'computed'
                    metrics[key]=(R(100 if answered or defaulted else 0),)*2
                    if exp.get('numericalInputsSufficient',exp['inputSufficient']):
                        out=next((e for e in exp['elements'] if (e['type'],e['id'])==key),None)
                        if not active(q) and q['hidden_score'] is None:assert out is None
                        else:
                            assert v==(R(out['score']['exact']) if out['score'] else None)
                            assert (out['state'],R(out['includedCount']['exact']),R(out['coverage']['exact']))==(states[key],*metrics[key])
                            assert out['visible']==active(q) and out['scoreSource']==('default' if defaulted else 'respondent' if answered else None)
                if blocked:break
                expand(p,('practice',p['id']),[('question',q['id']) for q in local if participation[('question',q['id'])]])
            if blocked:break
            expand(m,('module',m['id']),[('practice',p['id']) for p in pracs[m['id']]])
        if blocked:break
        expand(d,('dimension',d['id']),[('module',m['id']) for m in mods[d['id']]])
    if blocked:assert not exp.get('numericalInputsSufficient',exp['inputSufficient']);print(a['id'],'blocked: invalid adopted objective manual units');continue
    expand(models[a['maturity_model_id']],('global',a['id']),[('dimension',d['id']) for d in dims[a['maturity_model_id']]])
    count+=1
    final=sum(scores[k]*v for k,v in polys[('global',a['id'])].items())
    print(a['id'],'independently expanded global',final,'completion',metrics[('global',a['id'])])
assert count==15
print('Independent expanded-polynomial audit: 15 historical assessments and every intermediate score/state/completion/source agree; assessment26 blocked.')
