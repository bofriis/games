from pathlib import Path
import re,json,hashlib,subprocess,tempfile
root=Path(__file__).resolve().parents[3]
p=root/'wargames1-openai-gpt6.1-xhigh.html'
text=p.read_text(); prior=(Path(__file__).parent/'previous-campaign-version.html').read_text()
checks=[]
def check(name,ok,detail=None):
 checks.append(dict(name=name,pass_=bool(ok),detail=detail))
 assert ok,name
scripts=re.findall(r'<script\b([^>]*)>(.*?)</script>',text,re.S)
for attrs,code in scripts:
 if 'type=' in attrs: continue
 with tempfile.NamedTemporaryFile(suffix='.js',mode='w') as f:
  f.write(code);f.flush();r=subprocess.run(['node','--check',f.name],capture_output=True,text=True)
  check('Executable syntax: '+attrs,r.returncode==0,r.stderr or None)
for sid in ['earth-data','atmosphere-data','land-data','country-data']:
 pattern=rf'<script\b[^>]*\bid="{sid}"[^>]*>(.*?)</script>'
 a=re.search(pattern,text,re.S);b=re.search(pattern,prior,re.S)
 if a and b:check('Embedded geographic asset preserved: '+sid,a.group(1)==b.group(1))
ids=re.findall(r'\bid="([^"]+)"',text.split('<script id="earth-data"')[0])
check('Static shell IDs unique',len(ids)==len(set(ids)))
check('No unresolved assembly placeholders',not re.search(r'__(?:ASSETS|COUNTRIES|GEOPOLITICS|RESEARCH|CORE|CAMPAIGN|GLOBE|APP)__',text))
check('No external runtime scripts or styles',not re.search(r'<script[^>]+src=|<link[^>]+(?:stylesheet|preload)',text))
g=json.loads(re.search(r'<script id="geopolitics-data" type="application/json">(.*?)</script>',text,re.S).group(1))
r=json.loads(re.search(r'<script id="research-data" type="application/json">(.*?)</script>',text,re.S).group(1))
check('26 national records without alliance duplication',len(g['countries'])==26 and not any(c['id'] in ('nato','eu') for c in g['countries']))
source_ids={s['id'] for s in g['sources']}
check('Every country reference source resolves',all(sid in source_ids for c in g['countries']for sid in c['sourceIds']))
check('Every numeric scenario prior is explicitly labelled',all('not measured' in c['assumptionStatus']for c in g['countries']))
check('Observed zero and unavailable data remain distinct',next(c for c in g['countries']if c['id']=='iceland')['militaryExpenditureUsd']==0 and next(c for c in g['countries']if c['id']=='dprk')['gdpUsd']is None)
report={'target':str(p),'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'size':p.stat().st_size,'passed':len(checks),'results':checks,'references':len(r['sources']),'economicAndPolicyReferences':len(g['sources'])}
(Path(__file__).parent/'static-checks.json').write_text(json.dumps(report,indent=2))
print(json.dumps({k:v for k,v in report.items() if k!='results'},indent=2))
