from pathlib import Path
import json,re,hashlib,subprocess,tempfile
root=Path(__file__).resolve().parents[3];out=Path(__file__).parent;target=root/'wargames1-openai-gpt6.1-xhigh.html';s=target.read_text();old=(out/'previous-geopolitics-version.html').read_text();checks=[]
def check(name,condition):
 checks.append({'name':name,'pass':bool(condition)})
 assert condition,name
def payload(text,id):return re.search(r'<script\b[^>]*\bid="'+id+r'"[^>]*>(.*?)</script>',text,re.S).group(1)
for attrs,code in re.findall(r'<script\b([^>]*)>(.*?)</script>',s,re.S):
 if 'type=' in attrs:continue
 with tempfile.NamedTemporaryFile(suffix='.js',mode='w')as f:
  f.write(code);f.flush();r=subprocess.run(['node','--check',f.name],capture_output=True)
  check('Syntax: '+(re.search(r'id="([^"]+)"',attrs).group(1)if'id='in attrs else'application'),r.returncode==0)
for id in ['earth-data','atmosphere-data','land-data','country-data']:
 check('Preserved embedded asset '+id,payload(s,id)==payload(old,id))
for id in ['campaign-core','strategic-globe']:
 check('Prior component unchanged '+id,payload(s,id).strip()==payload(old,id).strip())
normalize=lambda x:re.sub(r'const (actors|regionRows)=\[.*?\];\n','',x,flags=re.S).strip()
check('Original service algorithm unchanged beyond national metadata',normalize(payload(s,'strategic-core'))==normalize(payload(old,'strategic-core')))
g=json.loads(payload(s,'geopolitics-data'));oldg=json.loads(payload(old,'geopolitics-data'));sd=json.loads(payload(s,'space-data'));r=json.loads(payload(s,'research-data'))
check('Prior26 economic observations and assumptions preserved',[c for c in g['countries']if c['id']!='india']==oldg['countries'])
check('India is added once with dated sourced macro data',len(g['countries'])==27 and sum(c['id']=='india'for c in g['countries'])==1 and next(c for c in g['countries']if c['id']=='india')['rdYear']==2020)
check('All27 countries have explicitly assumed space indices',len(sd['countries'])==27 and all(c['valueStatus']=='designer prior, not measured ranking'for c in sd['countries']))
sources={x['id']for x in sd['sources']}
check('Country source references resolve',all(id in sources for c in sd['countries']for id in c['sourceIds']))
check('Space findings cite included source records',all(id in sources for x in sd['findings']for id in x['sourceIds']))
check('All baseline off-world human settlements are zero',all(c['initialHumanLunarSettlement']==0 and c['initialHumanMarsSettlement']==0 for c in sd['countries']))
ids=re.findall(r'\bid="([^"]+)"',s.split('<script id="atmosphere-data"')[0]);check('Static shell IDs are unique',len(ids)==len(set(ids)))
check('No assembly placeholders',not re.search(r'__(?:SPACE|CORE|APP|GEOPOLITICS|RESEARCH|ASSETS|COUNTRIES|GLOBE|CAMPAIGN)[A-Z_]*__',s))
check('Offline runtime has no external script/style dependency',not re.search(r'<script[^>]+src=|<link[^>]+(?:stylesheet|preload)',s))
result={'target':str(target),'htmlSHA256':hashlib.sha256(target.read_bytes()).hexdigest(),'bytes':target.stat().st_size,'passed':len(checks),'total':len(checks),'checks':checks,'allReferences':len(r['sources']),'spaceReferences':len(sd['sources'])};(out/'static-checks.json').write_text(json.dumps(result,indent=2));print(json.dumps({k:v for k,v in result.items()if k!='checks'},indent=2))
