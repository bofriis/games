"""Assemble the standalone world edition from reviewed staging components.
No network or package dependencies. Prior image/geography payloads are retained.
"""
from pathlib import Path
import argparse, json, re, hashlib
root=Path(__file__).resolve().parents[3]
parser=argparse.ArgumentParser()
parser.add_argument('--components',type=Path,default=Path(__file__).with_name('components'))
parser.add_argument('--output',type=Path,default=root/'wargames1-openai-gpt6.1-xhigh.html')
args=parser.parse_args(); work=args.components
backup=Path(__file__).with_name('previous-space-version.html').read_text()
shell=(work/'shell.html').read_text()
json_text=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')
geopolitics=json.loads((work/'geopolitics-data.json').read_text())
space=json.loads((work/'space-data.json').read_text())
world=json.loads((work/'world-data.json').read_text())
research=json.loads((work/'research-data.json').read_text())
source_key=lambda s:s.get('id') or s.get('url') or s.get('title')
source_map={source_key(s):s for s in research['sources']}
for data in [geopolitics,space,world]:
 for source in data.get('sources',[]):source_map[source_key(source)]=source
research['sources']=list(source_map.values());research['worldContext']=world.get('methodology',[])
data={'geopolitics-data':geopolitics,'space-data':space,'research-data':research}
scripts=[]
for attrs,body in re.findall(r'<script\b([^>]*)>([\s\S]*?)</script>',backup,re.I):
 match=re.search(r'id=[\"\x27]([^\"\x27]+)',attrs);name=match[1] if match else 'app'
 if name=='strategic-core':
  scripts.append('<script id="world-data" type="application/json">'+json_text(world)+'</script>')
  scripts.append('<script id="world-data-core">globalThis.WoprWorldData=JSON.parse(document.getElementById("world-data").textContent);</script>')
 if name in ['earth-data','atmosphere-data','land-data','country-data']:
  pass
 elif name in data:body=json_text(data[name])
 else:body='\n'+(work/(name+'.js')).read_text().rstrip()+'\n'
 scripts.append('<script'+attrs+'>'+body+'</script>')
assert '</body>' in shell
result=shell.replace('</body>','\n'.join(scripts)+'\n</body>')
assert not re.search(r'__(?:WORLD|CORE|APP|SHELL|ASSETS)__',result)
args.output.write_text(result)
print(json.dumps({'output':str(args.output),'bytes':len(result.encode()),'sha256':hashlib.sha256(result.encode()).hexdigest(),'countries':len(geopolitics['countries']),'worldCounts':world.get('counts'),'references':len(research['sources'])},indent=2))
