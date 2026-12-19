import json,re,html,pathlib,colorsys,copy
ROOT=pathlib.Path('/Users/bofriis/Library/CloudStorage/Dropbox/workspace/games')
OUT=pathlib.Path(__file__).resolve().parent
TMP=pathlib.Path('/private/tmp/wopr-world')
load=lambda p:json.loads(p.read_text())
geom=load(OUT/'country-geometry.json'); geoBy={c['cca3']:c for c in geom}; wb={c['id']:c for c in load(OUT/'wb-countries.json')[1]}
legacyGeo=load(TMP/'geopolitics-data.json'); legacySpace=load(TMP/'space-data.json')
# Preserve exact initial27 records on reruns.
for n,d in [('legacy-geopolitics',legacyGeo),('legacy-space',legacySpace)]:
 p=OUT/(n+'.json')
 if not p.exists():p.write_text(json.dumps(d,ensure_ascii=False,indent=2))
legacyGeo=load(OUT/'legacy-geopolitics.json');legacySpace=load(OUT/'legacy-space.json')
legacyId={c['iso3']:c['id'] for c in legacyGeo['countries']}
memberCodes={c.upper() for c in re.findall(r'class="flags flags-([a-z]+)"',(OUT/'un-members.html').read_text())};assert len(memberCodes)==193
m49={}
for row in load(OUT/'m49-rows.json'):
 if row[1]=='World':m49[row[11]]={'region':row[3],'subregion':row[7] or row[5],'iso2':row[10],'name':row[8]}
roster=[c for c in geom if c['cca2'] in memberCodes or c['cca3'] in ['VAT','PSE','TWN','UNK']];assert len(roster)==197
idFor=lambda iso:legacyId.get(iso, 'xkx' if iso=='UNK' else iso.lower())
source=lambda id,title,url,claim:{'id':id,'title':title,'organization':title.split(' — ')[0],'url':url,'date':'2026-10-07','claim':claim,'modelUse':'Geographic identity, status or provenance; no inferred military capability or hostility.'}
sources=[
 source('world-un-members','United Nations — Member States','https://www.un.org/en/about-us/member-states','The member-state roster supplies193 national entries; membership is verified from the193 flag codes in the retrieved page.'),
 source('world-un-observers','United Nations — Non-member Observer States','https://www.un.org/en/about-us/non-member-states','Holy See and State of Palestine are non-member observer states.'),
 source('world-m49','UN Statistics Division — M49 regions and country codes','https://unstats.un.org/unsd/methodology/m49/overview/','Geographic regions, subregions and ISO codes; geography does not imply political affiliation.'),
 source('world-wb-capitals','World Bank — Country API metadata','https://api.worldbank.org/v2/country?format=json&per_page=500','Country economy identifiers and approximate capital-city coordinates, when available.'),
 source('world-geometry','mledoze/countries — CC0 geographic atlas','https://github.com/mledoze/countries','Community-maintained ISO geometry and regional-centre fallbacks. This is not authoritative geopolitical or military evidence.'),
 source('world-greenland','Danish Prime Minister’s Office — Greenland self-government','https://english.stm.dk/the-prime-ministers-office/the-unity-of-the-realm/greenland/','Greenland is self-governing within the Kingdom of Denmark, with its own institutions and responsibilities; Realm foreign, defence and security responsibilities remain distinct.'),
 source('world-antarctic-treaty','Antarctic Treaty Secretariat — The Antarctic Treaty','https://www.ats.aq/e/antarctictreaty.html','Antarctica is used for peaceful purposes; the treaty preserves positions on territorial claims without granting new sovereignty.'),
 source('world-arctic-council','Arctic Council — Arctic States','https://arctic-council.org/about/states/','Eight Arctic states have territory in the region. Jurisdictions and international law govern Arctic lands and waters; the Arctic is not a sovereign country.'),
 source('world-un-territories','United Nations — Non-Self-Governing Territories','https://www.un.org/dppa/decolonization/en/nsgt','Lists non-self-governing territories and administering powers, with Western Sahara and sovereignty-dispute caveats.'),
 source('world-nato','NATO — Member countries','https://www.nato.int/en/about-us/organization/nato-member-countries','Membership is an institutional fact; the model does not treat all members as a single economy or automatic active war party.'),
 source('world-eu','European Union — EU countries','https://european-union.europa.eu/principles-countries-history/eu-countries_en','Twenty-seven EU member countries retain separate national ledgers. EU membership is not an automatic military coalition.'),
]
NATO=set('ALB BEL BGR CAN HRV CZE DNK EST FIN FRA DEU GRC HUN ISL ITA LVA LTU LUX MNE NLD MKD NOR POL PRT ROU SVK SVN ESP SWE TUR GBR USA'.split())
EU=set('AUT BEL BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN IRL ITA LVA LTU LUX MLT NLD POL PRT ROU SVK SVN ESP SWE'.split())
def geography(c):
 m=m49.get(c['cca3'],{});r=m.get('region') or c['region'];sub=m.get('subregion') or c.get('subregion','');continent=('South America' if sub=='South America' else 'North America') if r=='Americas' else ('Antarctica' if c['cca3']=='ATA' else r)
 return continent,sub
specialCaps={'VAT':('Vatican City',41.9029,12.4534),'PSE':('Ramallah',31.9038,35.2034),'TWN':('Taipei',25.033,121.5654)}
def anchor(c):
 iso=c['cca3'];w=wb.get('XKX' if iso=='UNK' else iso,{})
 if iso in specialCaps:
  n,lat,lon=specialCaps[iso];return {'name':n,'lat':lat,'lon':lon,'type':'administrative city anchor','coordinateSourceId':'world-geometry','note':'Approximate city-centre anchor; this does not settle capital, sovereignty or boundary disputes.'}
 if w.get('latitude') and w.get('longitude'):
  return {'name':w.get('capitalCity') or c['name']['common'],'lat':float(w['latitude']),'lon':float(w['longitude']),'type':'capital or administrative reference','coordinateSourceId':'world-wb-capitals','note':'World Bank geographic reference, not a claim of exclusive capital status or a facility location.'}
 return {'name':c['name']['common']+' regional anchor','lat':c['latlng'][0],'lon':c['latlng'][1],'type':'regional centroid','coordinateSourceId':'world-geometry','note':'Country/territory centre fallback. It is not a verified capital or populated settlement.'}
countries=[]
for c in roster:
 iso=c['cca3'];continent,sub=geography(c);status='UN member state' if c['cca2'] in memberCodes else ('UN non-member observer state' if iso in ('VAT','PSE') else 'Separately represented economy; political recognition/status varies')
 name={'VAT':'Holy See / Vatican City','PSE':'State of Palestine','UNK':'Kosovo'}.get(iso,c['name']['common'])
 if iso in legacyId:name=next(x['name'] for x in legacyGeo['countries'] if x['id']==legacyId[iso])
 cc={'id':idFor(iso),'iso3':'XKX' if iso=='UNK' else iso,'iso2':c['cca2'],'name':name,'continent':continent,'subregion':sub,'status':status,'kind':'country','capital':anchor(c),'sourceIds':['world-un-members' if c['cca2'] in memberCodes else ('world-un-observers' if iso in ('VAT','PSE') else 'world-wb-capitals' if iso=='UNK' else 'world-geometry'),'world-m49'],'unMember':c['cca2'] in memberCodes,'nonMilitary':iso=='VAT','nonMilitaryStatus':'Civil-only scenario policy for this model; no estimate of guard or security resources.' if iso=='VAT' else None}
 if iso=='PSE':cc['notes']=['Economic observations use the World Bank West Bank and Gaza series; this is not a claim of uniform administrative control. Ramallah is an administrative visualization anchor, not adjudication of capital status.']
 if iso=='UNK':cc['notes']=['XKX is the World Bank economy code, not an officially assigned ISO3166-1 alpha3 code; representation does not adjudicate recognition.']
 countries.append(cc)
# Preserve prior roster order, then sort new entries by name.
countries.sort(key=lambda c:(0,list(legacyId.values()).index(c['id'])) if c['id'] in legacyId.values() else (1,c['name']))
byid={c['id']:c for c in countries}; byiso={c['iso3']:c for c in countries}
parents={
 'ABW':'NLD','AIA':'GBR','ALA':'FIN','ASM':'USA','ATF':'FRA','BLM':'FRA','SHN':'GBR','BMU':'GBR','BES':'NLD','BVT':'NOR','CCK':'AUS','COK':None,'CUW':'NLD','CXR':'AUS','CYM':'GBR','ESH':None,'FLK':'GBR','FRO':'DNK','GGY':'GBR','GIB':'GBR','GLP':'FRA','GRL':'DNK','GUF':'FRA','GUM':'USA','HKG':'CHN','HMD':'AUS','IMN':'GBR','IOT':None,'JEY':'GBR','MAC':'CHN','MAF':'FRA','MNP':'USA','MSR':'GBR','MTQ':'FRA','MYT':'FRA','NCL':'FRA','NFK':'AUS','NIU':None,'PCN':'GBR','PRI':'USA','PYF':'FRA','REU':'FRA','SGS':'GBR','SJM':'NOR','SPM':'FRA','SXM':'NLD','TCA':'GBR','TKL':'NZL','UMI':'USA','VGB':'GBR','VIR':'USA','WLF':'FRA'}
territories=[]
for c in geom:
 iso=c['cca3']
 if iso not in parents:continue
 continent,sub=geography(c);p=parents[iso];par=idFor(p) if p else None;status='Territory or special-status region; funding linked to '+byid[par]['name']+' in this model' if par else 'Special-status area; no sovereign military treasury assigned'
 if iso=='GRL':status='Self-governing Greenland within the Kingdom of Denmark; separate local institutions'
 elif iso=='FRO':status='Self-governing Faroe Islands within the Kingdom of Denmark'
 elif iso in ['GGY','JEY','IMN']:status='Crown Dependency; not part of the United Kingdom; UK-linked external responsibilities'
 elif iso in ['HKG','MAC']:status='Special Administrative Region of China'
 elif iso in ['COK','NIU']:status='Self-governing state in free association with New Zealand; no subordinate sovereignty assumed'
 elif iso=='ESH':status='Western Sahara; non-self-governing territory with unresolved status; no ownership assigned'
 elif iso=='IOT':status='Chagos Archipelago / British Indian Ocean Territory; sovereignty and treaty transition are contested; no ownership assigned'
 elif iso in ['FLK','SGS','GIB','MYT']:status+='; sovereignty is disputed'
 elif iso=='ATF':status='French southern islands; Antarctic claims are represented separately under the treaty framework'
 t={'id':iso.lower(),'iso3':iso,'iso2':c['cca2'],'name':{'IOT':'Chagos Archipelago','SGS':'South Georgia and South Sandwich Islands'}.get(iso,c['name']['common']),'parent':par,'fundingActor':par,'continent':continent,'subregion':sub,'status':status,'kind':'territory','anchor':anchor(c),'sourceIds':['world-m49','world-geometry'],'noncombat':par is None,'peaceful':par is None,'population':None,'populationYear':None,'gdpUsd':None,'gdpYear':None,'economicStatus':'Geographic service region only. No added national GDP, sovereign military budget or independent space program.'}
 if iso=='GRL':t['sourceIds'].append('world-greenland')
 if iso in ['ESH','FLK','GIB','NCL','PYF','ASM','GUM','AIA','BMU','VGB','CYM','MSR','PCN','SHN','TKL','TCA','VIR']:t['sourceIds'].append('world-un-territories')
 if iso=='SJM':t['notes']=['Svalbard and Jan Mayen are represented as one ISO atlas entry, not as a single autonomous jurisdiction.']
 if iso=='ATF':t['anchor']={'name':'Southern Indian Ocean island region','lat':-49.3,'lon':69.3,'type':'regional centroid','coordinateSourceId':'world-geometry','note':'Schematic southern-island reference, not an Antarctic sovereignty claim.'}
 territories.append(t)
polar=[
 {'id':'north_pole','name':'North Pole','lat':90,'lon':0,'continent':'Arctic','subregion':'Central Arctic Ocean','kind':'polar','status':'Geographic pole in the Arctic Ocean; no sovereign country or treasury assigned','parent':None,'peaceful':True,'noncombat':True,'sourceIds':['world-arctic-council']},
 {'id':'arctic_ocean','name':'Arctic Ocean','lat':82,'lon':120,'continent':'Arctic','subregion':'Arctic Ocean','kind':'polar','status':'Shared ocean environment with national jurisdictions and international law; no ownership of the whole ocean assigned','parent':None,'peaceful':True,'noncombat':True,'sourceIds':['world-arctic-council']},
 {'id':'antarctica','iso3':'ATA','iso2':'AQ','name':'Antarctica','lat':-78,'lon':0,'continent':'Antarctica','subregion':'Antarctica','kind':'polar','status':'Antarctic Treaty system: peaceful science and logistics; territorial claims not resolved by the simulation','parent':None,'peaceful':True,'noncombat':True,'sourceIds':['world-antarctic-treaty']},
 {'id':'south_pole','name':'South Pole','lat':-90,'lon':0,'continent':'Antarctica','subregion':'Antarctica','kind':'polar','status':'Geographic pole under the Antarctic Treaty framework; no sovereign country or treasury assigned','parent':None,'peaceful':True,'noncombat':True,'sourceIds':['world-antarctic-treaty']},
]
# Parse immutable opening actor/anchor rows from backed-up original JS.
corePath=OUT/'legacy-strategic-core.js'
if not corePath.exists():corePath.write_text((TMP/'strategic-core.js').read_text())
core=corePath.read_text(); actors=json.loads(re.search(r'const actors=(\[.*?\]);\n',core,re.S).group(1)); rows=json.loads(re.search(r'const regionRows=(\[.*?\]);\n',core,re.S).group(1))
for a in actors:
 c=byid[a['id']];a.update(continent=c['continent'],subregion=c['subregion'],iso3=c['iso3'],iso2=c['iso2'],status=c['status'])
for i,c in enumerate(countries):
 if c['id'] in {a['id'] for a in actors}:continue
 rgb=colorsys.hsv_to_rgb((i*.61803398875)%1,.42,.88);color='#'+''.join(f'{round(v*255):02x}' for v in rgb)
 actors.append({'id':c['id'],'name':c['name'],'short':c['iso2'],'type':'Country / economy','color':color,'domains':['information'] if c['nonMilitary'] else ['cyber','air','maritime','ground','electronic','information'],'alliances':(['nato'] if c['iso3'] in NATO else [])+(['eu'] if c['iso3'] in EU else []),'groups':[c['continent'].lower().replace(' ','_')],'defaultAgenda':'civil_resilience' if c['nonMilitary'] else 'balanced','nonMilitary':c['nonMilitary'],'note':'Common neutral scenario prior; source-dated economic scale shapes resources. Geographic inclusion does not imply hostility, force deployment or a measured capability ranking.','continent':c['continent'],'subregion':c['subregion'],'iso3':c['iso3'],'iso2':c['iso2'],'status':c['status']})
remaps={'brussels':'bel','dubai':'are','doha':'qat','riyadh':'sau','islamabad':'pak'}
regions=[]
def region(id,name,country,actor,lat,lon,**kwargs):
 return {'id':id,'name':name,'country':country,'actor':actor,'lon':lon,'lat':lat,'demandWeight':1,'population':1,'populationLabel':'One synthetic continuity cohort; not actual population','note':'Geographic anchor for seven fictional service networks; not a facility, population estimate or deployed force.',**kwargs}
for id,n,c,a,lon,lat in rows:
 a=remaps.get(id,a); cc=byid[a];regions.append(region(id,n,c,a,lat,lon,countryId=a,continent=cc['continent'],subregion=cc['subregion'],kind='country',status=cc['status']))
for c in countries:
 if any(r['actor']==c['id'] for r in regions):continue
 cap=c['capital'];regions.append(region('capital_'+c['id'],cap['name'],c['name'],c['id'],cap['lat'],cap['lon'],countryId=c['id'],continent=c['continent'],subregion=c['subregion'],kind='country',status=c['status'],coordinateSourceId=cap['coordinateSourceId'],coordinateNote=cap['note']))
for t in territories:
 cap=t['anchor'];regions.append(region('territory_'+t['id'],t['name'],t['name'],t['parent'],cap['lat'],cap['lon'],territoryId=t['id'],parent=t['parent'],fundingActor=t['parent'],continent=t['continent'],subregion=t['subregion'],kind='territory',status=t['status'],noncombat=t['noncombat'],peaceful=t['peaceful'],coordinateSourceId=cap['coordinateSourceId'],coordinateNote=cap['note']))
for p in polar:regions.append(region(p['id'],p['name'],p['name'],None,p['lat'],p['lon'],**{k:v for k,v in p.items() if k not in ['id','name','lat','lon']}))
method=[
 'Coverage contains193 UN member states, the Holy See and Palestine as observer states, plus separately modeled Taiwan and Kosovo economies. It is not a claim of197 universally recognized sovereign states.',
 'The ISO-style atlas covers all249 ISO3166-1 entries plus Kosovo. Antarctica is a peaceful environmental region, not a national actor. Kosovo uses World Bank XKX, not an official ISO-assigned alpha3 code.',
 'North America includes Central America and the Caribbean; South America is separate. M49 groupings are geographic conveniences and not political alliances.',
 'Capital or administrative coordinates use World Bank metadata where available. A few approximate city-centre overrides or regional centroids are labeled. Capitals are schematic service anchors, not facilities or force locations.',
 'Territories share a modeled funding actor where assigned. This is a simulation funding convention, not a claim that the parent GDP contains the territory economy or that local self-government lacks its own finances. No territory adds duplicate GDP, national treasury or sovereign space capacity.',
 'Free-associated Cook Islands and Niue, Western Sahara and Chagos have no sovereign military funding actor assigned in this extension. Governance and dispute notes remain visible; this model does not settle sovereignty.',
 'Arctic and Antarctic environmental continuity regions carry synthetic service cohorts, not permanent resident population or military economies. They do not launch attacks or undergo territorial conquest in the model.',
 'New countries use a common balanced agenda and explicitly uncalibrated AI/supply/space priors. Dated economic observations distinguish scale; defaults do not constitute assessed national capabilities, intentions, religions or political ideology.',
 'Existing27 detailed economic/AI/space profiles are preserved. New space profiles have no reviewed opening orbital roles; absence of a role means not assessed in this extension, not proof of no satellites or launch access.',
]
world={'asOf':'2026-10-07','schema':'wopr-world-1.0','countries':countries,'territories':territories,'polarRegions':polar,'actors':actors,'regions':regions,'sources':sources,'methodology':method,'counts':{'countries':len(countries),'unMembers':193,'observerStates':2,'additionalEconomies':2,'territories':len(territories),'polarRegions':len(polar),'actors':len(actors),'regions':len(regions),'atlasEntries':250}}
(TMP/'world-data.json').write_text(json.dumps(world,ensure_ascii=False,indent=2));(OUT/'world-roster.json').write_text(json.dumps(world,ensure_ascii=False,indent=2))
print(json.dumps(world['counts']));print('COUNTRY_ID_MAP', json.dumps({c['iso3']:c['id'] for c in countries}))
