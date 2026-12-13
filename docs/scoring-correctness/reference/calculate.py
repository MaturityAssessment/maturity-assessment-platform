#!/usr/bin/env python3
"""Independent exact reference for captured model 894. Never imports production code.

Inputs are only authored hierarchy/choice scores and original option indexes.
Stored initialScore and priorResults are intentionally never read in calculate().
This is a deliberately bounded oracle, not a second general production engine.
"""
from collections import Counter
from fractions import Fraction as F
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
INPUT = HERE / 'model-894-assessments-560-562.json'
OUTPUT = HERE / 'model-894-expected.json'


def fraction(value):
    return F(str(value))


def record(value):
    return {'exact': str(value), 'value': float(value)}


def mean(values):
    assert values
    return sum(values, F(0)) / len(values)


def calculate(data):
    model = data['model']
    assert model['aggregationRule'] == 'AVERAGE'
    n = len(model['levels'])
    results = []
    for assessment in data['assessments']:
        answers = {r['questionId']: r for r in assessment['responses']}
        elements = []
        ds = []
        qs = []
        for dimension in model['dimensions']:
            ms = []
            for module in dimension['modules']:
                assert module['visible']
                ps = []
                for practice in module['practices']:
                    pqs = []
                    for question in practice['questions']:
                        assert question['type'] == 'multiple_choice'
                        answer = answers[question['id']]
                        assert answer['manualScore'] is None
                        choices = json.loads(question['choiceOptions'])
                        index = answer['choiceIndex']
                        assert isinstance(index, int) and 0 <= index < len(choices)
                        value = fraction(choices[index]['score'])
                        # Raw numeric response must agree with explicit identity; initialScore is ignored.
                        assert fraction(answer['response']) == value
                        path = '.'.join((dimension['code'], module['code'], practice['code'], question['code']))
                        elements.append({'type':'question','questionId':question['id'],'code':path,'selectedOptionId':choices[index]['id'],'score':record(value),'state':'computed','includedCount':100,'coverage':100})
                        pqs.append(value)
                        qs.append(value)
                    assert practice['aggregationRule'] == 'AVERAGE'
                    assert not practice['scoreLimits'] and not practice['childStateGatingRules'] and not practice['conditionalGatingRules']
                    pv = mean(pqs)
                    elements.append({'type':'practice','code':'.'.join((dimension['code'],module['code'],practice['code'])),'score':record(pv),'state':'computed','includedCount':100,'coverage':100})
                    ps.append(pv)
                assert module['aggregationRule'] == 'AVERAGE'
                mv = mean(ps)
                elements.append({'type':'module','code':'.'.join((dimension['code'],module['code'])),'score':record(mv),'state':'computed','includedCount':100,'coverage':100})
                ms.append(mv)
            assert dimension['aggregationRule'] == 'AVERAGE'
            dv = mean(ms)
            level = max(rule['levelNumber'] for rule in dimension['mappingRules'] if dv >= fraction(rule['minimumScore']))
            elements.append({'type':'dimension','code':dimension['code'],'score':record(dv),'percentage':record(100*dv),'displayExact':record(1+(n-1)*dv),'levelNumber':level,'state':'computed','includedCount':100,'coverage':100})
            ds.append(dv)
        global_score = mean(ds)
        # Global has no authorable thresholds: preserve its historical equal-width upper-inclusive bands.
        # ceil(N*s) for positive s, with zero explicitly assigned level 1.
        scaled = global_score*n
        global_level = max(1,min(n,(scaled.numerator+scaled.denominator-1)//scaled.denominator))
        elements.append({'type':'global','code':'global','score':record(global_score),'percentage':record(100*global_score),'displayExact':record(1+(n-1)*global_score),'levelNumber':global_level,'state':'computed','includedCount':100,'coverage':100})
        # Five equal-width normalized-score bins; last includes 1, every zero is counted.
        histogram = [0]*5
        for q in qs:
            histogram[min(4,int(q*5))] += 1
        results.append({'assessmentId':assessment['id'],'elements':elements,'questionScoreCounts':dict(sorted((str(k),v) for k,v in Counter(qs).items())),'normalizedScoreDistribution5Bins':histogram,'scoredQuestionCount':len(qs)})
    return results


def audit(data, expected):
    # Separate closed-form calculation expands every module mean into question coefficients.
    # Model 894 direct-child practice counts D1 [3,2], D2 [3,3], D3 [2,2]; three equally weighted dimensions.
    for source, result in zip(data['assessments'],expected):
        answers={a['questionId']:a for a in source['responses']}
        weighted = F(0)
        for d in data['model']['dimensions']:
            for m in d['modules']:
                for p in m['practices']:
                    for q in p['questions']:
                        v=fraction(json.loads(q['choiceOptions'])[answers[q['id']]['choiceIndex']]['score'])
                        weighted += v/F(len(data['model']['dimensions'])*len(d['modules'])*len(m['practices'])*len(p['questions']))
        assert weighted == F(result['elements'][-1]['score']['exact'])
        assert sum(result['normalizedScoreDistribution5Bins']) == 15
    # Poison every forbidden old output to prove the expected result does not depend on it.
    import copy
    poisoned=copy.deepcopy(data)
    for a in poisoned['assessments']:
        a['priorResults']={'poison':'must never be used'}
        for r in a['responses']:
            r['initialScore']='poison'
    assert calculate(poisoned)==expected


def main():
    raw=INPUT.read_bytes()
    data=json.loads(raw)
    expected=calculate(data)
    audit(data,expected)
    doc={'schemaVersion':1,'inputSha256':hashlib.sha256(raw).hexdigest(),'derivation':'Exact fractions from original authored option identity; bottom-up direct-child means. Independently checked by expanded question coefficients; production snapshots poisoned without changing results.','assessments':expected}
    OUTPUT.write_text(json.dumps(doc,indent=2)+'\n')
    for a in expected:
        print(a['assessmentId'],[(e['code'],e['score']['exact'],e.get('levelNumber')) for e in a['elements'] if e['type'] in ('dimension','global')],a['normalizedScoreDistribution5Bins'])
    print('Independent expanded-coefficient and forbidden-output poison audits: PASS')

if __name__=='__main__':main()
