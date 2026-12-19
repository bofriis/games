"""Scoped standalone-artifact checks for the satellite presentation change."""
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

before = Document((here / 'previous-world-version.html').read_text())
after = Document(target.read_text())
checks = []
def check(name, ok, **detail):
    checks.append(dict(name=name, passed=bool(ok), **detail))

check('Script roster and DOM IDs preserved', before.scripts.keys() == after.scripts.keys() and before.ids == after.ids)
check('DOM IDs unique', len(after.ids) == len(set(after.ids)))
changed = [k for k in before.scripts if before.scripts[k] != after.scripts[k]]
check('Only application and globe renderer scripts changed', set(changed) == {'app', 'strategic-globe'}, changed=changed)
with tempfile.TemporaryDirectory() as directory:
    tmp = Path(directory)
    for name, (attrs, body) in after.scripts.items():
        if attrs.get('type') == 'application/json':
            json.loads(body)
            check(name + ' JSON parses and is preserved', body == before.scripts[name][1])
        elif attrs.get('type') != 'text/plain':
            script = tmp / (name + '.js')
            script.write_text(body)
            result = subprocess.run(['node', '--check', str(script)], capture_output=True, text=True)
            check(name + ' executable syntax', result.returncode == 0, error=result.stderr.strip())
    for name in ['land-data', 'country-data', 'earth-data', 'atmosphere-data']:
        check(name + ' asset preserved', after.scripts[name] == before.scripts[name])
    rebuilt = tmp / 'rebuilt.html'
    subprocess.run(['python3', str(here.parent / 'wargames1-world/assemble-world.py'), '--components', str(here / 'components'), '--output', str(rebuilt)], check=True, capture_output=True)
    check('Durable components reproduce final HTML byte for byte', rebuilt.read_bytes() == target.read_bytes())

report = dict(sha256=hashlib.sha256(target.read_bytes()).hexdigest(), bytes=target.stat().st_size,
              checks=checks, passed=sum(c['passed'] for c in checks), failed=sum(not c['passed'] for c in checks))
(here / 'static-checks.json').write_text(json.dumps(report, indent=2) + '\n')
print(json.dumps({k:v for k,v in report.items() if k != 'checks'}, indent=2))
raise SystemExit(bool(report['failed']))
