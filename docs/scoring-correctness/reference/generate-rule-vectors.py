#!/usr/bin/env python3
"""Exact small-case reference vectors from authored controls/documented formulas.
No imports of production code, runtime outputs, persisted aggregate scores, or oracle calculate.py.
"""
from fractions import Fraction as F
from itertools import combinations
import json
from pathlib import Path

HERE=Path(__file__).resolve().parent
rows=[]
def case(id,family,inputs,score,**rest):
    rows.append({'id':id,'family':family,'input':inputs,'expected':{'score':None if score is None else {'exact':str(score),'value':float(score)},**rest}})
# Endpoints plus non-binary rational points for every authorable scale size.
for n in range(2,101):
    for high in (True,False):
        for point in sorted({1,n,(n+1)//2}):
            v=F(point-1,n-1)
            if not high:v=1-v
            case(f'scale-{n}-{point}-{high}','likert',{'scalePointCount':n,'scaleHighPointIsMaximum':high,'response':point},v)
for correct in (True,False):
    for answer in (True,False):
        case(f'boolean-{correct}-{answer}','boolean',{'booleanCorrectAnswer':correct,'response':answer},F(answer==correct))
for typ in ('numeric','percentage'):
    for lo,hi in ((0,100),(-10,30),(10,13)):
        for answer in sorted({lo,lo+1,hi-1,hi}):
            for high in (True,False):
                v=F(answer-lo,hi-lo)
                if not high:v=1-v
                case(f'{typ}-{lo}-{hi}-{answer}-{high}',typ,{'rangeMin':lo,'rangeMax':hi,'rangeHighValueIsMaximum':high,'response':answer},v)
for size in range(4):
    for chosen in combinations(range(3),size):
        raw=[2,3,5];v=F(sum(raw[i] for i in chosen),sum(raw))
        case(f'multiselection-{list(chosen)}','multiple_selection',{'rawValues':raw,'selectedIndexes':list(chosen)},v,answered=True)
for i in range(3):
    case(f'choice-identity-{i}','multiple_choice',{'optionIds':['a','b','c'],'scores':[0.4,0.4,1],'choiceIndex':i},[F(2,5),F(2,5),F(1)][i],answerIdentity=['a','b','c'][i])
for n in range(2,13):
    for level in sorted({1,n,(n+1)//2}):
        case(f'open-{n}-{level}','open_answer',{'maximumLevel':n,'manualScore':level},F(level-1,n-1))
for v in ('0','0.37','1'):
    case(f'na-{v}','notApplicable',{'notApplicable':True,'configuredScore':v},F(v),answered=True,includedCount=100,coverage=100)
# Aggregation input cases; zeros, repeating values, order, even/odd median, bounded SUM.
for idx,values in enumerate(([F(0),F(1,3),F(1)],[F(1,10),F(7,10)],[F(0),F(0)],[F(3,5),F(3,5)],[F(1,3)])):
    weights=[F(i+1) for i in range(len(values))]
    ordered=sorted(values);n=len(values)
    results={'AVERAGE':sum(values)/n,'WEIGHTED_AVERAGE':sum(x*w for x,w in zip(values,weights))/sum(weights),'MINIMUM':min(values),'MAXIMUM':max(values),'SUM':min(F(1),sum(values)),'MEDIAN':ordered[n//2] if n%2 else (ordered[n//2-1]+ordered[n//2])/2}
    for method,v in results.items():
        case(f'aggregate-{method}-{idx}','aggregation',{'method':method,'values':[str(x) for x in values],'weights':[str(w) for w in weights]},v)
case('weighted-zero-optional','aggregation',{'method':'WEIGHTED_AVERAGE','values':['1','1/4'],'weights':['0','2']},F(1,4))
case('weighted-only-zero-optional','aggregation',{'method':'WEIGHTED_AVERAGE','values':['1','1/4'],'weights':['0','0']},F(0))
for m in ('AVERAGE','WEIGHTED_AVERAGE','MINIMUM','MAXIMUM','SUM','MEDIAN'):
    case('empty-'+m,'aggregation',{'method':m,'values':[]},None,state='withheld')
# Mapping thresholds are exact decimal/rational values, presentation never changes them.
for n in range(2,13):
    # Authored thresholds are JSON doubles, represented by their shortest decimal strings.
    # In particular Double(5/6)=0.8333333333333334, not the exact rational 5/6.
    minima=[str(float(F(i,n))) for i in range(n)]
    for k in range(1,n):
        threshold=F(minima[k])
        for name,delta in (('below',F(-1,10**8)),('equal',F(0)),('above',F(1,10**8))):
            score=F(str(float(threshold+delta)))  # Exact shortest decimal accepted/stored for the authored option score.
            case(f'mapping-{n}-{k}-{name}','dimensionDefaultMapping',{'levelCount':n,'minimumScores':minima,'score':str(score)},score,level=k if delta<0 else k+1)
# Global mapping has no authored thresholds and preserves existing upper-inclusive bands.
for n in range(2,13):
    for k in range(1,n):
        threshold=F(k,n)
        for name,delta in (('below',F(-1,10**8)),('equal',F(0)),('above',F(1,10**8))):
            score=threshold+delta
            case(f'global-mapping-{n}-{k}-{name}','globalDefaultMapping',{'levelCount':n,'score':str(score)},score,level=k if delta<=0 else k+1)
    for score in (F(0),F(1)):
        case(f'global-endpoint-{n}-{score}','globalDefaultMapping',{'levelCount':n,'score':str(score)},score,level=1 if score==0 else n)
# Author-visible completion example and cascaded state treatment.
case('coverage-question-weight9-1','completion',{'questionWeights':[9,1],'questionScores':['1',None],'answered':[True,False],'method':'WEIGHTED_AVERAGE'},F(1),includedCount=50,coverage=90,state='computed')
case('coverage-parent3-1','completion',{'childIncludedCount':[50,100],'childScores':['1','1'],'childWeights':[3,1],'method':'WEIGHTED_AVERAGE'},F(1),includedCount=75,coverage=62.5,state='computed')
case('coverage-withheld-parent3-1','completion',{'childIncludedCount':[50,100],'childStates':['withheld','computed'],'childScores':[None,'1'],'childWeights':[3,1],'method':'WEIGHTED_AVERAGE'},F(1),includedCount=50,coverage=25,state='computed')
for ordinary in (F(1,5),F(1,2),F(9,10)):
    score=max(F(35,100),min(F(65,100),ordinary))
    case(f'limit-both-{ordinary}','limits',{'score':str(ordinary),'kind':'both','floor':'0.35','ceiling':'0.65','matching':True},score,state='flagForReview')
case('limit-precise-floor','limits',{'score':'1/3','kind':'floor','value':'0.3334','matching':True},F(1667,5000),state='flagForReview')
case('limit-conflict','limits',{'score':'0.5','activeFloors':['0.65'],'activeCeilings':['0.6'],'distinctMatchingLinkedRules':True},None,state='withheld')
case('limit-equal','limits',{'score':'0.5','kind':'both','floor':'0.65','ceiling':'0.65','matching':True},F(13,20),state='flagForReview')
(HERE/'rule-vectors.json').write_text(json.dumps({'schemaVersion':1,'derivation':'Exact fractions from documented editor formulas; these are reference vectors, not evidence that production tests ran.','cases':rows},indent=2)+'\n')
from collections import Counter
print('reference vectors:',len(rows),dict(Counter(r['family'] for r in rows)))
# Separately check characteristic invariants without using production calculators.
assert F(1,3) < F(3334,10000)
assert (F(7,10)+F(1,10))/2 == F(2,5)
assert (F(5,6)+F(19,24)+F(13,16))/3 == F(13,16)
print('exact arithmetic audit checks passed')
