from pathlib import Path
import json,re,hashlib,subprocess,tempfile
root=Path(__file__).resolve().parents[3];out=Path(__file__).parent;target=root/'wargames1-openai-gpt6.1-xhigh.html';s=target.read_text();old=(out/'previous-space-version.html').read_text();checks=[]
def check(name,condition,detail=None):
 checks.append({'name':name,'pass':bool(condition),**({'detail':detail}if detail is not None else{})})
 if not condition:print('FAIL',name)
def payload(text,id):return re.search(r'<script\b[^>]*\bid="'+id+r'"[^>]*>(.*?)</script>',text,re.S).group(1)
for attrs,code in re.findall(r'<script\b([^>]*)>(.*?)</script>',s,re.S):
 if 'type=' in attrs:continue
 with tempfile.NamedTemporaryFile(suffix='.js',mode='w')as f:
  f.write(code);f.flush();r=subprocess.run(['node','--check',f.name],capture_output=True)
  check('Executable syntax: '+(re.search(r'id="([^"]+)"',attrs).group(1)if'id='in attrs else'application'),r.returncode==0,r.stderr.decode() if r.returncode else None)
for id in ['earth-data','atmosphere-data','land-data','country-data']:
 check('Preserved embedded geographic/texture payload: '+id,payload(s,id)==payload(old,id))
g=json.loads(payload(s,'geopolitics-data'));oldg=json.loads(payload(old,'geopolitics-data'));sd=json.loads(payload(s,'space-data'));oldsd=json.loads(payload(old,'space-data'));r=json.loads(payload(s,'research-data'));wd=json.loads(payload(s,'world-data'))
by={c['id']:c for c in g['countries']};check('Country economic IDs unique',len(by)==len(g['countries']))
check('Comprehensive economy roster contains197 country entries',len(by)==197,len(by))
fields=['gdpUsd','gdpYear','population','populationYear','militaryExpenditureUsd','militaryUsdYear','rdPct','rdYear','renewableElectricityPct','renewableElectricityYear','assumptions']
check('Previous27 economic observations and scenario assumptions retained',all(all(by.get(c['id'],{}).get(k)==c.get(k)for k in fields)for c in oldg['countries']))
check('All countries have an individual space profile',set(c['id']for c in sd['countries'])==set(by))
ss={c['id']:c for c in sd['countries']};check('Existing27 orbital roles and priors retained',all(all(ss[c['id']].get(k)==c.get(k)for k in ['assumptions','orbitalRoles','sharedOrbitalRoles'])for c in oldsd['countries']))
check('Public baseline contains no human Moon/Mars settlements',all(c.get('initialHumanLunarSettlement',0)==0 and c.get('initialHumanMarsSettlement',0)==0 for c in sd['countries']))
refs={x['id'] for x in r['sources']if 'id'in x};check('Source registry IDs unique',len(refs)==sum('id'in x for x in r['sources']))
check('Economic source references resolve',all(i in refs for c in g['countries']for i in c.get('sourceIds',[])))
check('Space source references resolve',all(i in refs for c in sd['countries']for i in c.get('sourceIds',[])))
check('World source references resolve',all(i in refs for group in ['countries','territories','polarRegions']for c in wd.get(group,[])for i in c.get('sourceIds',[])))
territories=wd.get('territories',[]);check('Greenland is separate geography with Denmark parent ledger',any(c.get('iso3')=='GRL' and c.get('parent')=='denmark' for c in territories))
check('Territorial parent IDs resolve or are explicitly unassigned',all(c.get('parent') is None or c['parent'] in by for c in territories))
check('North and south polar regions are present',len(wd.get('polarRegions',[]))>=2)
ids=re.findall(r'\bid="([^"]+)"',s.split('<script')[0]);check('Static shell IDs are unique',len(ids)==len(set(ids)))
check('No unresolved assembly placeholders',not re.search(r'__(?:WORLD|SPACE|CORE|APP|GEOPOLITICS|RESEARCH|ASSETS|COUNTRIES|GLOBE|CAMPAIGN)[A-Z_]*__',s))
check('Offline runtime has no remote script/style dependency',not re.search(r'<script[^>]+src=|<link[^>]+(?:stylesheet|preload)',s))
result={'target':str(target),'htmlSHA256':hashlib.sha256(target.read_bytes()).hexdigest(),'bytes':target.stat().st_size,'passed':sum(x['pass']for x in checks),'total':len(checks),'checks':checks,'countries':len(by),'worldCounts':wd.get('counts'),'references':len(r['sources']),'identifiedReferences':len(refs)};(out/'static-checks.json').write_text(json.dumps(result,indent=2));print(json.dumps({k:v for k,v in result.items()if k!='checks'},indent=2));raise SystemExit(0 if all(x['pass']for x in checks)else 1)
