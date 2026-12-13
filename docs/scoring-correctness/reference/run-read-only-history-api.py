#!/usr/bin/env python3
"""Local-only result verifier. Load local connection variables privately; never print credentials.
The Java harness restricts the target to local maturity-db and enforces JDBC READ ONLY.
"""
import os,pathlib,subprocess,sys
r=pathlib.Path(__file__).resolve().parents[3];p=pathlib.Path('/tmp/scoring-local-apply-2026-12-13');v={}
for line in (r/'backend/.env').read_text().splitlines():
 if '=' in line and not line.startswith('#'):
  k,x=line.split('=',1);v[k]=x.strip().strip('\"\'')
cp=str(r/'backend/target/classes')+':'+(r/'backend/target/scoring-classpath.txt').read_text().strip();classes=p/'api-classes';classes.mkdir(exist_ok=True)
subprocess.run(['javac','-cp',cp,'-d',str(classes),str(r/'docs/scoring-correctness/reference/ReadOnlyHistoricalApiCheck.java')],check=True)
e=dict(os.environ,SCORING_DB_URL=v.get('DB_URL')+'?options=-c%20default_transaction_read_only%3Don',SCORING_DB_USER=v.get('DB_USERNAME','postgres'),SCORING_DB_PASSWORD=v.get('DB_PASSWORD',''))
args=['java','-cp',str(classes)+':'+cp,'ReadOnlyHistoricalApiCheck',*sys.argv[1:]]
subprocess.run(args,env=e,check=True,cwd=r)
