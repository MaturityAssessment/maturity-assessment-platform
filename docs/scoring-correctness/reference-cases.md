# Independent reference calculations

Status: exact expected values and input capture complete; reference vectors are not by themselves executed production checks. Production results and commands belong in `verification.md`.

## Authority and independence

The current editor controls and [API definition contract](../../backend/docs/api/reference/maturity-models.md), [review-score contract](../../backend/docs/api/reference/assessments.md), and [completion/conditions/limits contract](../gating-rules.md) define the supported platform. The production scoring methods are the subject under test and were not imported, called, or used to generate these expectations.

`reference/calculate.py` reads only model 894's authored option configuration, explicit original `choiceIndex` identities and full hierarchy. It ignores `initialScore` and all `priorResults`. Exact `Fraction` arithmetic carries each child mean through every parent. The independent audit expands the hierarchy into each original question's coefficient and verifies the global sum separately. Poisoning every saved initial/aggregate output must leave the entire expected result unchanged. `reference/generate-rule-vectors.py` separately implements only the mathematical formulas documented below; it does not call the historical oracle or production code.

The local PostgreSQL capture used read-only transactions (`PGOPTIONS=-c default_transaction_read_only=on`). The committed [input](reference/model-894-assessments-560-562.json) omits all users, organizations, free-text justifications, reviewer notes, evidence and account data. Model text, stable option identities, numeric raw responses, rule configuration, hierarchy and previous numerical snapshots are retained. The [expected fixture](reference/model-894-expected.json) includes the input SHA-256, every question/practice/module/dimension/global exact score and all states/completion values. Do not silently regenerate expected data following a production failure; review the mathematics and input fingerprint first.

## Model 894 worked values

Every practice has one question. Dimension 1's modules contain 3 and 2 practices, dimension 2's contain 3 and 3, and dimension 3's contain 2 and 2. Means apply independently at each level. Flattening the 15 questions is incorrect because their global coefficients differ: D1's first-module questions have coefficient 1/18, its second-module questions 1/12; D2 questions 1/18; D3 questions 1/12.

The sequence in each module below is the original selected option's authored score, not a saved score snapshot.

| Assessment | Dimension | Module 1 question scores → module mean | Module 2 question scores → module mean | Dimension mean | Awarded level |
| --- | --- | --- | --- | --- | --- |
| 560 | D1 | 1, 1, 3/4 → 11/12 | 1, 1/2 → 3/4 | 5/6 | 5 |
| 560 | D2 | 3/4, 1, 1/2 → 3/4 | 1, 3/4, 3/4 → 5/6 | 19/24 | 4 |
| 560 | D3 | 3/4, 1 → 7/8 | 1, 1/2 → 3/4 | 13/16 | 5 |
| 561 | D1 | 0, 1, 1/4 → 5/12 | 1/4, 1/4 → 1/4 | 1/3 | 2 |
| 561 | D2 | 1/4, 1/2, 0 → 1/4 | 0, 1/2, 0 → 1/6 | 5/24 | 2 |
| 561 | D3 | 1/4, 0 → 1/8 | 1/2, 0 → 1/4 | 3/16 | 1 |
| 562 | D1 | 1, 0, 1/2 → 1/2 | 1/2, 1/4 → 3/8 | 7/16 | 3 |
| 562 | D2 | 3/4, 1/2, 3/4 → 2/3 | 1, 3/4, 1/4 → 2/3 | 2/3 | 4 |
| 562 | D3 | 1/2, 0 → 1/4 | 1, 1/4 → 5/8 | 7/16 | 3 |

| Assessment | Exact global score | Percentage | Exact projected display (1–5) | One-decimal display | Global level | Prior saved display / percentage |
| --- | --- | --- | --- | --- | --- | --- |
| 560 | (5/6 + 19/24 + 13/16)/3 = **13/16** | **81.25%** | 17/4 = 4.25 | 4.3 | 5 | 4.7 / 92.5% |
| 561 | (1/3 + 5/24 + 3/16)/3 = **35/144** | **24.305555…%** | 71/36 = 1.972222… | 2.0 | 2 | 1.7 / 17.5% |
| 562 | (7/16 + 2/3 + 7/16)/3 = **37/72** | **51.388888…%** | 55/18 = 3.055555… | 3.1 | 3 | 3.3 / 57.5% |

All 15 question scores in each assessment are present, including zero; every participating element is `computed`, with included count and coverage 100%. Dimension mappings are minimum thresholds [0, .2, .4, .6, .8]. Five-bin normalized score distribution uses [0,.2), [.2,.4), [.4,.6), [.6,.8), [.8,1]: 560 **[0,0,3,5,7]**, 561 **[6,5,3,0,1]**, 562 **[2,3,4,3,3]**. All totals are 15. No item maturity levels are authored, so no integer maturity-level bucket is inferred.

The previous 81.7% estimate averaged already rounded dimension snapshots. The independently calculated end-to-end expected result is 81.25%. The differences arise from aggregating numeric scores rather than levels and retaining repeating fractions through all hierarchy levels.

## Rule-family hand calculations and boundaries

[Rule vectors](reference/rule-vectors.json) contain 1,155 exact cases. They are mathematical reference material consumed by the production parameterized suite; actual discovery, executed assertion results and feature coverage are recorded separately.

| Family | Independent calculation and important cases |
| --- | --- |
| Boolean | Response equal to `booleanCorrectAnswer` scores 1, opposite scores 0. Both authored directions and both answers give four cases. Changing a reviewer score cannot change respondent-answer conditions. |
| Scale | N points: (point−1)/(N−1), reversed as 1−that value. N=4, point=2 → 1/3; reversed → 2/3. N=2 endpoints → 0/1; N=100, point=50 → 49/99. All sizes 2–100, endpoints and interior, both directions are represented (592 vectors). |
| Numeric/percentage | (answer−min)/(max−min), reversed as 1−that value. min=10,max=13,answer=11 → 1/3 or 2/3 reversed. min=−10,max=30,answer=−9 → 1/40 or 39/40. Inclusive endpoints 0 and 1; input validation rejects outside bounds. |
| Single choice | Options a=.4 and b=.4 produce identical scores but distinct answer identities. A condition selecting a does not match b. The explicitly selected identity controls answer comparisons, not score uniqueness or label. |
| Multiple selection | Raw values [2,3,5]; all eight subsets give scores 0,1/5,3/10,1/2,1/2,7/10,4/5,1. Empty selection is answered and scores zero. Duplicate-valued options retain distinct IDs. |
| Open/manual | A manual level L on model with N levels normalizes (L−1)/(N−1). N=5, L=3 → 1/2; N=12,L=6 →5/11. Boolean/choice/scale/numeric/percentage/multiple-selection adjustments are already normalized; projecting them again is wrong. Answered open text with no score is `unscored`, answered for completion but no numeric aggregation input. |
| N/A | Configured 0, .37, 1 score exactly that value and count as answered (100% question completion). N/A never silently removes its numeric configured score. |
| Means | [0,1/3,1] arithmetic mean4/9; weights[1,2,3] give(0+2/3+3)/6=11/18. Multiplying weights by a positive constant changes neither value nor coverage. Optional zero-weight question retains completion participation; [.25,1] weights[2,0] →.25. Only zero-weight scored optional inputs produce0 (the existing accepted fallback); all-zero completion coverage is equal-count coverage. |
| Other aggregators | [0,1/3,1]: MIN0,MAX1,MEDIAN1/3,SUM min(1,4/3)=1. [.1,.7] even MEDIAN .4; [.6,.6] SUM saturates1; [1/3] stays1/3. Each method applies at its authored parent. No usable child scores means aggregate `withheld`, not a fabricated zero. |
| Mapping/projection | Projection =1+(N−1)×normalized; levels are separate. Dimension minimum equality passes: five-level .2→level2, .2−1e−8→level1,.2+1e−8→level2. Global has no custom threshold control and retains its separate equal-width upper-inclusive rule ceil(N×score), zero→level1: .2→level1,.2+1e−8→level2. Both mappings use unrounded scores. Changing only dimension mapping thresholds cannot change numeric global score. |
| Completion/cascades | Questions weights9,1, only first answered at1: score1,count50%,coverage90%. Parent weights3,1 with child counts50/100 yields count75%,coverage62.5%. Withhold first child: remaining score1,count50%,coverage25%; measured child percentages remain inspectable. Equal minima pass. Coverage minimum applies only to weighted mean; count minimum applies to all methods. |
| State rules | Any/every/no computed/withheld selection over direct visible children. Empty selection: any=false,every=true,no=true. Flagged score behaves as computed for aggregation/state matching. Any matching withhold dominates flags, limits and score. Missing scores never compare as zero. |
| Conditions | Every clause on a selected child must match that same child; separate quantified clauses can match different children. Same-field numeric cross-child references read final scores after limits. Exact boolean/text/choice identity, numeric direction and explicit empty selections remain distinct. All comparisons with missing operands, including != and isNot, are false. Existing documented gate numeric tolerances apply only to that condition language (1e−9 score,1e−7 completion). |
| Limits | Only matching linked flag rules activate limits. Bounds [.35,.65] (`kind=both`) turn .2→.35,.5→.5,.9→.65. 1/3 with floor .3334→.3334 exactly; no rounding crosses the bound. Equal bounds .65→.65. Distinct matching rules floor.65 and ceiling.6 conflict→withheld; inactive bounds cannot conflict. Missing input stays withheld even under a floor. |
| Branching/visibility | Hidden question with default0 participates as computed score0,count/coverage100%,answer absent,answered=false. Without default it is absent. Hidden module removes its questions and defaults. Unavailable parent answer remains unknown through NOT; OR can succeed via another answered parent. Branching reads respondent answers, not reviewer scores/defaults. |
| Targets/campaigns | A normalized dimension/module score is compared with normalized target; equality meets. Withheld scores are absent. Overall expected level compares awarded integer level. Campaign numeric means use canonical results, so three original fixtures' canonical global mean = (13/16+35/144+37/72)/3 =113/216=52.314814…%, not the mean of rounded display scores. |

## Reference audit corrections

The independent reviewer rederived every historical question and parent using raw choice identities and expanded question coefficients. It caught an inaccurate comment saying every dimension had 3/2 children; the actual counts above were already used by the calculation, so no result changed. It also identified the initial oracle's global exact-boundary assumption as a product-semantic drift: global mapping has no editor threshold control and retains upper-inclusive bands, while authored dimension minima remain lower-inclusive. The oracle and vectors now explicitly distinguish the two. Historical inputs do not lie on those global boundaries, so all three historical values/levels were unchanged. A limit-equality reference case was clarified to use the editor's `both` control rather than imply two limits linked to the same rule.

The reviewer separately audited all 1,155 vectors by inverse equations, median characterizations and mapping inequalities. It also rederived every intermediate and final result for all fifteen mathematically calculable historical cases using independently expanded coefficient polynomials ([retained independent audit script](reference/audit-history-independent.py)), with agreement throughout. Assessment 26 was independently rejected for unproven legacy objective review units. A subsequent required-input audit also blocks repair of assessment 21: required visible percentage question 68 has no original response; its partial known-input candidate remains mathematically 1/2 with completion100/3%, but is not an eligible completed-result replacement. The capture has no manual N/A cases, only accepted/adjusted reviewed statuses, and boolean raw values 0/1; these checks establish the bounded historical oracle’s narrow assumptions for this capture rather than imply general coverage beyond them.

The exact-arithmetic implementation review exposed another oracle input-fidelity issue: dimension mapping vectors initially used an exact rational `k/N` while implicitly authoring a binary64 threshold `Double(k/N)`. Those differ for counts such as 6/7 or 5/6. The 198 dimension boundary vectors now carry explicit shortest-decimal `minimumScores`; the score at equality is that same exact authorable decimal, and below/above option scores are also canonicalized to their authorable decimal values. Sixteen constructed ±1e−8 decimals required one final serialization adjustment of at most one binary64 ULP. Awarded-level expectations were unchanged; this corrects the actual authored inputs rather than widening tolerances or weakening assertions. Global boundary vectors retain raw integer ratios against the separate equal-width band formula. Frozen vector SHA-256: `d0c7dd77a173a4eed60b364a4acf7267778626d3b258c1ac85ae1c305cfc8f68`.

## Comparison with supplied companion materials

The companion scoring profile supports binary64/no intermediate rounding, but its coverage formula is different, SUM was removed, its caps/floors apply in authored order, N/A policy differs, and it includes mapping/gating/evidence capabilities beyond the editor. These are not blanket replacement semantics. This correction retains SUM, the platform's direct-child percentage completion, scored N/A, linked flag-rule intervals with conflict withholding, and informational module/evidence badges. No new profile engine is authorized by these references.

## Reproduction

```sh
python3 docs/scoring-correctness/reference/calculate.py
python3 docs/scoring-correctness/reference/generate-rule-vectors.py
```

These commands regenerate exact mathematical expectations and run internal independence checks. They do not execute the production engine, lifecycle, persistence, browser, or export tests.
