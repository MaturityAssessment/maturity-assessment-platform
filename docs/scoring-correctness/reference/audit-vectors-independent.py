"""Independent inverse/characterization audit. Does not import generator or production code."""
import argparse,json,hashlib
from fractions import Fraction as Q
from collections import Counter
from pathlib import Path
parser=argparse.ArgumentParser();parser.add_argument('vectors',type=Path);args=parser.parse_args();raw=args.vectors.read_bytes();v=json.loads(raw)['cases']
assert len(v)==1155 and len({r['id'] for r in v})==1155
for row in v:
    x=row['input'];e=row['expected'];f=row['family'];s=Q(e['score']['exact']) if e['score'] else None
    if f=='likert':assert (s if x['scaleHighPointIsMaximum'] else 1-s)*(x['scalePointCount']-1)==x['response']-1
    elif f in ('numeric','percentage'):assert (s if x['rangeHighValueIsMaximum'] else 1-s)*(x['rangeMax']-x['rangeMin'])==x['response']-x['rangeMin']
    elif f=='boolean':assert s==int(x['booleanCorrectAnswer']==x['response'])
    elif f=='open_answer':assert s*(x['maximumLevel']-1)+1==x['manualScore']
    elif f=='notApplicable':assert s==Q(x['configuredScore']) and e['answered'] and e['coverage']==100
    elif f=='multiple_choice':assert s==Q(str(x['scores'][x['choiceIndex']])) and e['answerIdentity']==x['optionIds'][x['choiceIndex']]
    elif f=='multiple_selection':assert s*sum(x['rawValues'])==sum(x['rawValues'][i] for i in x['selectedIndexes'])
    elif f=='dimensionDefaultMapping':
        minima=list(map(Q,x['minimumScores']));assert all(minima[i]<minima[i+1] for i in range(len(minima)-1)) and minima[0]==0
        assert s==Q(x['score'])==Q(str(float(Q(x['score'])))),(row['id'],'input must equal actual authored decimal representation')
        level=e['level'];assert s>=minima[level-1] and (level==len(minima) or s<minima[level]),row
    elif f=='globalDefaultMapping':
        n=x['levelCount'];level=e['level'];assert level-1<s*n<=level or s==0 and level==1
    elif f=='aggregation':
        vals=list(map(Q,x['values']));m=x['method']
        if not vals:assert s is None and e['state']=='withheld';continue
        if m=='AVERAGE':assert sum(t-s for t in vals)==0
        elif m=='WEIGHTED_AVERAGE':
            ws=list(map(Q,x['weights']));assert sum(w*(t-s) for t,w in zip(vals,ws))==0
            if sum(ws)==0:assert s==0
        elif m=='MINIMUM':assert s in vals and all(s<=t for t in vals)
        elif m=='MAXIMUM':assert s in vals and all(s>=t for t in vals)
        elif m=='SUM':assert s==1 and sum(vals)>=1 or s<1 and s==sum(vals)
        elif m=='MEDIAN':
            ordered=sorted(vals);mid=len(vals)//2;assert s==ordered[mid] if len(vals)%2 else 2*s==ordered[mid-1]+ordered[mid]
        else:raise AssertionError(m)
    elif f=='limits':
        ordinary=Q(x['score'])
        if 'activeFloors'in x:assert max(map(Q,x['activeFloors']))>min(map(Q,x['activeCeilings'])) and s is None
        else:
            lo=Q(x['floor']) if x['kind']=='both' else Q(x['value']) if x['kind']=='floor' else Q(0)
            hi=Q(x['ceiling']) if x['kind']=='both' else Q(x['value']) if x['kind']=='ceiling' else Q(1)
            assert lo<=s<=hi and (s==ordinary or s==lo and ordinary<lo or s==hi and ordinary>hi)
    elif f=='completion':
        if 'questionWeights'in x:assert e['includedCount']==50 and e['coverage']==90 and x['questionScores']==['1',None]
        elif 'childStates'in x:assert e['includedCount']==50 and e['coverage']==25 and x['childScores']==[None,'1']
        else:assert e['includedCount']==75 and e['coverage']==62.5 and x['childScores']==['1','1']
        assert s==1
    else:raise AssertionError(f)
print('Independent inverse/characterization audit verified',len(v),'vectors',dict(Counter(r['family'] for r in v)))
print('SHA256',hashlib.sha256(raw).hexdigest())
