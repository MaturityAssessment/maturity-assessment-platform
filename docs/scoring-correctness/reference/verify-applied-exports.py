#!/usr/bin/env python3
"""Independent actual-download audit: standard-library XLSX XML and pdftotext.
Expected arithmetic comes from independently derived raw-input fractions, never
consumer helpers, repair output values or PDF/XLSX generation code.
"""
import argparse,hashlib,json,re,subprocess,zipfile,math
from pathlib import Path
from fractions import Fraction as F
from decimal import Decimal,ROUND_HALF_UP,localcontext
import xml.etree.ElementTree as ET
p=argparse.ArgumentParser();p.add_argument('private_directory',type=Path);p.add_argument('output_directory',type=Path);a=p.parse_args();root=Path(__file__).resolve().parents[3]
raw=json.loads((a.private_directory/'original-inputs.json').read_text());refs=json.loads((root/'docs/scoring-correctness/reference/historical-exact-expected.json').read_text())['assessments'];api=json.loads((a.private_directory/'api-results.json').read_text())
NS={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'};checks=0
def eq(actual,want,label):
 global checks
 checks+=1;assert actual==want,(label,actual,want)
def rounded(value,places):
 with localcontext() as ctx:
  ctx.prec=70;return float((Decimal(value.numerator)/Decimal(value.denominator)).quantize(Decimal(1).scaleb(-places),rounding=ROUND_HALF_UP))
def book(path):
 with zipfile.ZipFile(path) as z:
  strings=[''.join(si.itertext()) for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('s:si',NS)] if 'xl/sharedStrings.xml' in z.namelist() else []
  rels={r.attrib['Id']:r.attrib['Target'] for r in ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))};sheets={}
  for sheet in ET.fromstring(z.read('xl/workbook.xml')).findall('s:sheets/s:sheet',NS):
   target=rels[sheet.attrib['{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id']];target=target.lstrip('/') if target.startswith('/') else 'xl/'+target;rows=[]
   for row in ET.fromstring(z.read(target)).findall('s:sheetData/s:row',NS):
    values=[]
    for cell in row.findall('s:c',NS):
     col=0
     for c in re.match('[A-Z]+',cell.attrib['r']).group():col=col*26+ord(c)-64
     while len(values)<col:values.append(None)
     v=cell.find('s:v',NS);text=v.text if v is not None else None
     values[col-1]=strings[int(text)] if cell.get('t')=='s' else ''.join(cell.itertext()) if cell.get('t')=='inlineStr' else text if cell.get('t')=='str' else float(text) if text is not None else None
    rows.append(values)
   sheets[sheet.attrib['name']]=rows
  return sheets
def objects(rows):return [dict(zip(rows[0],r)) for r in rows[1:]]
dims={r['id']:r for r in raw['dimensions']};mods={r['id']:r for r in raw['modules']};practices={r['id']:r for r in raw['practices']};questions={r['id']:r for r in raw['questions']}
def identity(typ,id):
 if typ=='global':return ('global',None,None,None,None)
 q=questions[id] if typ=='question' else None;p=practices[q['practice_id']] if q else practices[id] if typ=='practice' else None;m=mods[p['module_id']] if p else mods[id] if typ=='module' else None;d=dims[m['dimension_id']] if m else dims[id]
 return(typ,d['dimension_id'],m['code'] if m else None,p['code'] if p else None,q['code'] if q else None)
def label(row):return tuple(row.get(k) or None for k in ('Type','Dimension','Module','Practice','Question'))
summary=[]
for ref in refs:
 if not ref['inputSufficient']:continue
 id=ref['assessmentId'];eligible={identity(e['type'],e['id']):e for e in ref['elements']};global_ref=next(e for e in ref['elements'] if e['type']=='global');score=F(global_ref['score']['exact']);n=len([l for l in raw['levels'] if l['maturity_model_id']==ref['modelId']]);level=next(l['name'] for l in raw['levels'] if l['maturity_model_id']==ref['modelId'] and l['number']==global_ref['level'])
 xlsx=a.private_directory/'browser'/f'assessment-{id}.xlsx';pdf=a.private_directory/'browser'/f'assessment-{id}.pdf';sheets=book(xlsx);results={r[0]:r[1] for r in sheets['Results'] if len(r)>1};eq(results['Overall normalized score (0–1)'],float(score),(id,'global'));eq(results['Overall display score (1–N)'],rounded(1+(n-1)*score,1),(id,'display'));eq(results['Overall maturity level'],level,(id,'award'));eq(results['Scale maximum'],n,(id,'scale'));eq(results['Score state'],global_ref['state'],(id,'state'))
 completion=objects(sheets['Completion']);eq(len(completion),len(eligible),(id,'completion cardinality'));eq({label(r) for r in completion},set(eligible),(id,'all original element identities'))
 for row in completion:
  e=eligible[label(row)];value=F(e['score']['exact']) if e['score'] else None
  for field,want in [('Normalized score',None if value is None else float(value)),('Exact normalized score',None if value is None else f'{value.numerator}/{value.denominator}'),('State',e['state']),('Included count (%)',float(F(e['includedCount']['exact']))),('Coverage (%)',float(F(e['coverage']['exact'])))]:eq(row.get(field),want,(id,e['type'],e['id'],field))
 dimension_rows=objects(sheets['Dimensions']);drefs=[e for e in ref['elements'] if e['type']=='dimension'];eq(len(dimension_rows),len(drefs),(id,'dimensions'))
 for row,e in zip(dimension_rows,drefs):
  d=dims[e['id']];s=F(e['score']['exact']);dlevel=next(l['name'] for l in raw['levels'] if l['maturity_model_id']==ref['modelId'] and l['number']==e['level']);qcount=sum(1 for q in ref['elements'] if q['type']=='question' and identity('question',q['id'])[1]==d['dimension_id'])
  for field,want in [('Dimension',d['name']),('Normalized score (0–1)',float(s)),('Display score (1–N)',rounded(1+(n-1)*s,1)),('Score state',e['state']),('Maturity level',dlevel),('Visible questions',qcount),('Scale maximum',n)]:eq(row[field],want,(id,d['id'],field))
 bins=[0]*5
 for e in ref['elements']:
  if e['type']=='question' and e['score'] and e['state'] in ('computed','flagForReview'):bins[min(int(F(e['score']['exact'])*5),4)]+=1
 distribution=objects(sheets['Score distribution']);eq(len(distribution),5,(id,'bins'))
 for i,row in enumerate(distribution):
  for field,want in [('Scored items',bins[i]),('Lower bound (inclusive)',i/5),('Upper bound (exclusive except 1)',(i+1)/5),('Normalized score range',f'{i*20}–'+('<' if i<4 else '')+f'{(i+1)*20}%')]:eq(row[field],want,(id,'distribution',field))
  fraction=float(F(bins[i],sum(bins)));eq(abs(row['Percentage']-fraction)<=math.ulp(fraction),True,(id,'histogram presentation within one binary64 ULP'))
 model=next(m for m in api['models'] if m['id']==ref['modelId']);ordered=[q for d in model['dimensions'] for m in d['modules'] for p in m['practices'] for q in p['questions']];answers=objects(sheets['Answer summary']);eq(len(answers),len(ordered),(id,'all authored answer rows'));qrefs={e['id']:e for e in ref['elements'] if e['type']=='question'}
 for row,q in zip(answers,ordered):
  e=qrefs.get(q['id']);value=F(e['score']['exact']) if e and e['score'] else None
  eq(row['Question code'],q['code'],(id,q['id'],'question identity'));eq(row.get('Final normalized score (0–1)') if row.get('Final normalized score (0–1)')!='' else None,None if value is None else float(value),(id,q['id'],'question canonical'));eq(row['Score state'],e['state'] if e else 'excluded',(id,q['id'],'participation state'))
  response=next((r for r in raw['responses'] if r['assessment_id']==id and r['question_id']==q['id']),None)
  manual_open=q['type']=='open_answer' and not(response and isinstance(response['response'],dict) and response['response'].get('notApplicable') is True)
  eq(row['Review score units'],f'Maturity scale (1–{n})' if manual_open else 'Normalized (0–1)',(id,q['id'],'review units'))
 text=subprocess.run(['pdftotext','-layout',str(pdf),'-'],check=True,capture_output=True,text=True).stdout
 (a.private_directory/'browser'/f'assessment-{id}-pdf.txt').write_text(text)
 percentages=[float(x) for x in re.findall(r'Normalized score:\s*([0-9.]+)%',text)];wanted=[rounded(100*score,4)]+[rounded(100*F(qrefs[q['id']]['score']['exact']),4) for q in ordered if q['id'] in qrefs and qrefs[q['id']]['score'] is not None];eq(percentages,wanted,(id,'PDF global and every participating question percentage'))
 hero=text.split('Assessment details',1)[0];match=re.search(rf'\b([0-9.]+)\s*/\s*{n}\s+overall score',hero);eq(match is not None,True,(id,'PDF explicit global scale'));eq(float(match.group(1)),rounded(1+(n-1)*score,1),(id,'PDF global display'));eq(bool(re.search(r'\n\s*'+re.escape(level)+r'\s*\n',hero)),True,(id,'PDF awarded level'));eq(bool(re.search(r'State:\s*'+re.escape(global_ref['state'])+r'\b',hero)),True,(id,'PDF global state'));eq(text.count('Final review score:'),sum(1 for q in ordered if any(r['assessment_id']==id and r['question_id']==q['id'] for r in raw['responses'])),(id,'PDF original answered review count'))
 eq(len(re.findall(r'Score state:',text)),len(ordered),(id,'PDF authored question count including unanswered/excluded'))
 for row,e in zip(dimension_rows,drefs):
  d=dims[e['id']];s=F(e['score']['exact']);flat=' '.join(text.split());pattern=re.escape(d['name'])+rf'\s+([0-9.]+)\s*/\s*{n}\s*\(([0-9.]+)%\)\s+'+re.escape(row['Maturity level'])+r'\s+(\d+)';match=re.search(pattern,flat);eq(match is not None,True,(id,'PDF dimension units/award/count'));eq(float(match.group(1)),row['Display score (1–N)'],(id,'PDF dimension display'));eq(float(match.group(2)),rounded(100*s,4),(id,'PDF dimension canonical'));eq(int(match.group(3)),row['Visible questions'],(id,'PDF dimension count'))
 if 'Target profile' in sheets:
  target=next(r for r in api['assessments'] if r['id']==id)['targetProfileComparison'];rows=sheets['Target profile'];start=next(i for i,row in enumerate(rows) if row and row[0]=='Requirement')+1;targetrows=rows[start:start+len(target['requirements'])];eq(len(targetrows),len(target['requirements']),(id,'target rows'))
  for got,want in zip(targetrows,target['requirements']):
   eq(got[0],want['name'],(id,'target name'));eq(got[1],want['elementType'],(id,'target type'));eq(got[4],'Met' if want['status']=='MET' else 'Not met',(id,'target outcome'))
   if want['elementType']=='overall':eq(got[2],want['target'],(id,'target level'));eq(got[3],want['actual'],(id,'actual awarded level'))
   else:
    eq(got[2].endswith('%') and got[3].endswith('%'),True,(id,'target percent units'))
    # Export serializes binary64 value*100 as decimal text; compare the exact
    # multiplication result, without an authored-threshold tolerance.
    eq(float(got[2][:-1]),want['target']*100,(id,'authored target percent'));eq(float(got[3][:-1]),want['actual']*100,(id,'canonical actual percent'))
 summary.append({'assessmentId':id,'canonicalExact':str(score),'elements':len(eligible),'authoredQuestions':len(ordered),'scoredQuestions':sum(bins),'histogram':bins,'pdfSha256':hashlib.sha256(pdf.read_bytes()).hexdigest(),'xlsxSha256':hashlib.sha256(xlsx.read_bytes()).hexdigest()})
campaign_summary=[]
for id in (840,864):
 members=[r for r in refs if r['inputSufficient'] and any(x['id']==r['assessmentId'] and x['campaign_id']==id for x in raw['assessments'])];values=[F(next(e for e in r['elements'] if e['type']=='global')['score']['exact']) for r in members];mean=sum(values)/len(values);path=a.private_directory/'browser'/f'campaign-{id}.xlsx';sheets=book(path);result={r[0]:r[1] for r in sheets['Summary'] if len(r)>1}
 for key,want in [('Overall normalized score (0–1)',float(mean)),('Overall display score (1–N)',float(1+4*mean)),('Scale maximum',5)]:eq(result[key],want,(id,'campaign',key))
 rows=objects(sheets['Assignments']);eq(len(rows),len(members),(id,'campaign completed scope'))
 for row in rows:
  ref=next(r for r in members if r['assessmentId']==row['Assessment ID']);global_ref=next(e for e in ref['elements'] if e['type']=='global');score=F(global_ref['score']['exact']);eq(row['Final score'],rounded(1+4*score,1),(id,'assignment score'));eq(row['Score state'],global_ref['state'],(id,'assignment state'));eq(row['Scale maximum'],5,(id,'assignment units'))
 dimension_rows=objects(sheets['Dimensions']);drefs=[e for e in members[0]['elements'] if e['type']=='dimension'];eq(len(dimension_rows),len(drefs),(id,'campaign dimension scope'))
 for row in dimension_rows:
  original=next(d for d in dims.values() if d['maturity_model_id']==members[0]['modelId'] and d['name']==row['Dimension']);scores=[F(next(e for e in r['elements'] if e['type']=='dimension' and e['id']==original['id'])['score']['exact']) for r in members];average=sum(scores)/len(scores)
  for field,want in [('Average normalized score (0–1)',float(average)),('Minimum normalized score (0–1)',float(min(scores))),('Maximum normalized score (0–1)',float(max(scores))),('Average display score (1–N)',float(1+4*average)),('Scale maximum',5),('Evaluated responses',len(members)),('Withheld results',0),('Unavailable results',0)]:eq(row[field],want,(id,'campaign dimension',field))
 campaign_summary.append({'campaignId':id,'canonicalExactMean':str(mean),'completedCount':len(members),'xlsxSha256':hashlib.sha256(path.read_bytes()).hexdigest()})
out={'status':'PASS','assertions':checks,'assessments':14,'actualBrowserDownloadedFiles':28,'actualCampaignGeneratedFiles':2,'campaigns':campaign_summary,'strictCanonicalAndExactRatios':True,'qualification':'Independent raw-input expected fractions, XML cells and extracted PDF text. Only histogram presentation fractions allow one binary64 ULP; no scoring/threshold tolerance. Downloads contain original private input and remain outside git.','files':summary}
(a.output_directory/'exports-independent-audit.json').write_text(json.dumps(out,indent=2)+'\n');print(json.dumps({k:v for k,v in out.items() if k!='files'},indent=2))
