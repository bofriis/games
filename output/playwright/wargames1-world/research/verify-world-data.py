import json,pathlib,hashlib,math,re
T=pathlib.Path('/private/tmp/wopr-world');O=pathlib.Path(__file__).resolve().parent
load=lambda p:json.loads(p.read_text());w=load(T/'world-data.json');g=load(T/'geopolitics-data.json');s=load(T/'space-data.json');oldg=load(O/'legacy-geopolitics.json');olds=load(O/'legacy-space.json');checks=[]
def ck(name,ok,detail=None):
 checks.append({'name':name,'passed':bool(ok),'detail':detail})
 if not ok:print('FAIL',name,detail)
ids={c['id'] for c in w['countries']};gby={c['id']:c for c in g['countries']};sby={c['id']:c for c in s['countries']};aby={a['id']:a for a in w['actors']}
ck('Exactly197 unique country/economy actors',len(ids)==197 and len(w['actors'])==197 and len(gby)==197 and len(sby)==197)
ck('193 independently matched official UN flag codes',len([c for c in w['countries'] if c['unMember']])==193 and {c['iso2'].lower() for c in w['countries'] if c['unMember']}==set(re.findall(r'class="flags flags-([a-z]+)"',(O/'un-members.html').read_text())))
ck('Two observers and two separately represented economies',sum(c['status']=='UN non-member observer state' for c in w['countries'])==2 and all(x in ids for x in ['vat','pse','taiwan','xkx']))
ck('250 ISO-style atlas entries including all249 ISO areas and Kosovo',len(w['countries'])+len(w['territories'])+1==250 and len(w['territories'])==52)
ck('266 unique service anchors',len(w['regions'])==266 and len({r['id'] for r in w['regions']})==266)
ck('Every country has a service anchor',all(any(r.get('actor')==c for r in w['regions']) for c in ids))
ck('Valid geographical coordinates',all(isinstance(r['lat'],(float,int)) and math.isfinite(r['lat']) and abs(r['lat'])<=90 and math.isfinite(r['lon']) and abs(r['lon'])<=180 for r in w['regions']))
ck('All nonnull funding actors resolve',all(t['parent'] is None or t['parent'] in ids for t in w['territories']) and all(r['actor'] is None or r['actor'] in ids for r in w['regions']))
ck('Greenland local self-government and Denmark funding convention',next(t for t in w['territories'] if t['id']=='grl')['parent']=='denmark' and 'Self-governing' in next(t for t in w['territories'] if t['id']=='grl')['status'])
ck('Four peaceful polar regions without national treasuries',len(w['polarRegions'])==4 and all(p['parent'] is None and p['peaceful'] and p['noncombat'] for p in w['polarRegions']))
ck('Arctic gateway coverage for US Canada Russia Norway',all(any(r['actor']==x and r['lat']>60 for r in w['regions']) for x in ['usa','canada','russia','norway']))
ck('Six populated continental groups',all(any(c['continent']==x for c in w['countries']) for x in ['Africa','Asia','Europe','North America','South America','Oceania']))
ck('Existing27 economic/profile fields exactly preserved',all(all(gby[c['id']].get(k)==v for k,v in c.items()) for c in oldg['countries']))
ck('Existing27 space records exactly preserved',all(sby[c['id']]==c for c in olds['countries']))
ck('32 NATO and27 EU actors consistently sourced',sum('nato' in c.get('alliances',[]) for c in g['countries'])==32 and sum('eu' in c.get('alliances',[]) for c in g['countries'])==27 and all(set(gby[a]['alliances'])&{'nato','eu'}==set(aby[a]['alliances'])&{'nato','eu'} for a in ids))
new=[c for c in g['countries'] if c['id'] not in {x['id'] for x in oldg['countries']}]
fields={'gdp':('gdpUsd','gdpYear'),'population':('population','populationYear'),'military-pct':('militaryPct','militaryPctYear'),'military-usd':('militaryExpenditureUsd','militaryUsdYear'),'rd':('rdPct','rdYear'),'renewable':('renewableElectricityPct','renewableElectricityYear')}
for key,(field,year) in fields.items():
 raw=load(O/('wb-'+key+'.json'));d={}
 for r in raw[1]:
  if r['value'] is not None and int(r['date'])<=2024:
   iso=r['countryiso3code'];yr=int(r['date'])
   if iso not in d or yr>d[iso][1]:d[iso]=(r['value'],yr)
 ck('Every new '+field+' observation matches exact WDI value/year',all((c[field],c[year])==d.get(c['iso3'],(None,None)) for c in new))
ck('Missing observations remain null with flags',all((field in c['missingFlags'])==(c[field] is None) for c in new for field,_ in fields.values()))
ck('Observed zero military spending remains zero',gby['cri']['militaryExpenditureUsd']==0 and gby['pan']['militaryExpenditureUsd']==0 and gby['iceland']['militaryExpenditureUsd']==0)
ck('Verified no-standing-army restrictions',all(gby[x]['noStandingMilitary'] and aby[x]['nonMilitary'] for x in ['cri','pan','lie']))
ck('New missingGDP scales explicitly fictional and do not fill GDP',all(gby[x]['gdpUsd'] is None and gby[x]['gdpScaleFallbackUsd']>0 and 'NOT a GDP' in gby[x]['gdpScaleFallbackStatus'] for x in ['vat','eri']))
ck('166 unassessed programs no invented opening orbital roles',sum(c.get('coverageStatus')=='unassessed common default' for c in s['countries'])==166 and all(c.get('orbitalRoles')==[] for c in s['countries'] if c.get('coverageStatus')=='unassessed common default'))
ck('Four new reviewed program contexts present',all(sby[x]['coverageStatus']=='selected primary-source program context' for x in ['are','isr','aus','bra']))
ck('No public human Moon or Mars opening settlement',all(c.get('initialHumanLunarSettlement')==0 and c.get('initialHumanMarsSettlement')==0 for c in s['countries']))
ck('No sovereign space profiles or economies for territories',not any(t['id'] in gby or t['id'] in sby for t in w['territories']))
allsource={z['id'] for d in [w,g,s] for z in d['sources']};refs=[]
def walk(d):
 if isinstance(d,dict):
  for k,v in d.items():
   if k.endswith('SourceIds') or k=='sourceIds':
    if isinstance(v,list):refs.extend(v)
   elif k in ['sourceId','coordinateSourceId'] and isinstance(v,str):refs.append(v)
   else:walk(v)
 elif isinstance(d,list):
  for v in d:walk(v)
for d in [w,g,s]:walk(d)
# Existing aiEvidence references can live in older research-data; exclude preexisting unknowns.
oldrefs=list(refs);unknown=sorted(set(refs)-allsource);ck('Every new world source reference resolves',not [x for x in unknown if x.startswith('world-')],unknown)
ck('Shared Galileo ownership remains EU and creates no national roles',all(r['owner']=='European Union' for c in s['countries'] for r in c.get('sharedOrbitalRoles',[]) if r['program']=='galileo'))
ck('Runtime data has no script close injection',all('</script' not in (T/(n+'.json')).read_text().lower() for n in ['world-data','geopolitics-data','space-data']))
report={'passed':sum(c['passed'] for c in checks),'total':len(checks),'counts':w['counts'],'economicCoverage':w['economicCoverage'],'hashes':{n:hashlib.sha256((T/(n+'.json')).read_bytes()).hexdigest() for n in ['world-data','geopolitics-data','space-data']},'checks':checks}
(O/'world-data-checks.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:report[k] for k in ['passed','total','counts','hashes']},indent=2));assert report['passed']==report['total']
