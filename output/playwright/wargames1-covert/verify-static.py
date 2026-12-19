"""Standalone integrity, source resolution and preservation checks for covert scenarios."""
from pathlib import Path
from html.parser import HTMLParser
import hashlib, json, subprocess, tempfile

here = Path(__file__).resolve().parent
root = here.parents[2]
target = root / 'wargames1-openai-gpt6.1-xhigh.html'

class Document(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=False)
        self.scripts, self.ids, self.current = {}, [], None
        self.feed(text)
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if 'id' in a:
            self.ids.append(a['id'])
        if tag == 'script':
            self.current = [a.get('id', 'app'), a, '']
    def handle_data(self, data):
        if self.current:
            self.current[2] += data
    def handle_endtag(self, tag):
        if tag == 'script' and self.current:
            name, attrs, body = self.current
            self.scripts[name] = (attrs, body.strip())
            self.current = None

before = Document((here / 'previous-smooth-version.html').read_text())
after = Document(target.read_text())
checks = []
def check(name, ok, **detail):
    checks.append(dict(name=name, passed=bool(ok), **detail))

check('Existing script roster and DOM IDs preserved', before.scripts.keys() == after.scripts.keys() and set(before.ids) <= set(after.ids))
check('DOM IDs unique', len(after.ids) == len(set(after.ids)))
data = {}
with tempfile.TemporaryDirectory() as directory:
    tmp = Path(directory)
    for name, (attrs, body) in after.scripts.items():
        if attrs.get('type') == 'application/json':
            data[name] = json.loads(body)
            check(name + ' JSON parses', True)
        elif attrs.get('type') != 'text/plain':
            script = tmp / (name + '.js');script.write_text(body)
            result = subprocess.run(['node', '--check', str(script)], capture_output=True, text=True)
            check(name + ' executable syntax', result.returncode == 0, error=result.stderr.strip())
    for name in ['land-data', 'country-data', 'earth-data', 'atmosphere-data', 'geopolitics-core', 'space-data-core', 'space-data', 'space-core', 'space-view']:
        check(name + ' preserved byte for byte', after.scripts[name] == before.scripts[name])
    rebuilt = tmp / 'rebuilt.html'
    subprocess.run(['python3', str(here.parent / 'wargames1-world/assemble-world.py'), '--components', str(here / 'components'), '--output', str(rebuilt)], check=True, capture_output=True)
    check('Durable components reproduce final HTML byte for byte', rebuilt.read_bytes() == target.read_bytes())

old_world = json.loads(before.scripts['world-data'][1]);world=data['world-data']
check('All country identities, territory and polar geography preserved', all(world[k] == old_world[k] for k in ['countries', 'regions', 'territories', 'polarRegions', 'counts']))
old_countries = json.loads(before.scripts['geopolitics-data'][1])['countries'];countries=data['geopolitics-data']['countries']
observations_unchanged = all({k:v for k,v in a.items() if k not in ['notes','sourceIds','sources']} == {k:v for k,v in b.items() if k not in ['notes','sourceIds','sources']} for a,b in zip(old_countries,countries))
check('All197 economies and numerical capability priors preserved',len(countries)==len(old_countries)==197 and observations_unchanged)
check('Israel remains one national economy and one existing regional anchor',sum(c['id']=='isr' for c in countries)==1 and sum(r['actor']=='isr' for r in world['regions'])==1)
research=data['research-data'];ctx=research['covertContext'];sources={s.get('id'):s for s in research['sources'] if s.get('id')}
check('Seven new primary references resolve all five findings',len(ctx['sources'])==7 and len(ctx['findings'])==5 and all(i in sources for f in ctx['findings'] for i in f['sourceIds']))
check('Public context survives world export metadata',world['covertContext']==ctx)
check('References retain valid URLs and dated assessment context',all(s['url'].startswith('https://') and s.get('date') for s in ctx['sources']))
old_globe=before.scripts['strategic-globe'][1];globe=after.scripts['strategic-globe'][1]
def satellite_code(code):return code.split(' animate(time,force=false){',1)[1].split(' createGPU(){',1)[0]
check('Satellite fractional animation and bounded cached glyph methods preserved',satellite_code(old_globe)==satellite_code(globe))
old_app=before.scripts['app'][1];app=after.scripts['app'][1]
clock=lambda code:code.split('function satelliteDisplayTime(){',1)[1].split('function renderFrame()',1)[0]
check('Monotonic satellite presentation clock preserved',clock(old_app)==clock(app))
report=dict(sha256=hashlib.sha256(target.read_bytes()).hexdigest(),bytes=target.stat().st_size,checks=checks,passed=sum(c['passed'] for c in checks),total=len(checks))
(here/'static-checks.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({k:v for k,v in report.items() if k!='checks'},indent=2))
if report['passed']!=report['total']:
    print(json.dumps([c for c in checks if not c['passed']],indent=2))
    raise SystemExit(1)
