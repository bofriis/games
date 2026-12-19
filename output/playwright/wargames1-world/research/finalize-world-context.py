import json,pathlib,copy,re
OUT=pathlib.Path(__file__).resolve().parent;TMP=pathlib.Path('/private/tmp/wopr-world');load=lambda p:json.loads(p.read_text())
w=load(TMP/'world-data.json');g=load(TMP/'geopolitics-data.json');s=load(TMP/'space-data.json')
def src(id,title,organization,url,claim,date='2026-10-07'):
 return {'id':id,'title':title,'organization':organization,'url':url,'date':date,'retrieved':'2026-10-07','claim':claim,'modelUse':'Public institutional/geographic context. Numerical scenario indices remain authored assumptions, not measured capabilities.'}
extra=[
 src('world-natural-earth-cities','Natural Earth populated places 1:50m v5.1.2','Natural Earth','https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-populated-places/','City-centre geometry for Anchorage, Iqaluit, Murmansk and Tromsø. The simulator uses synthetic service cohorts, not the dataset population estimates.'),
 src('world-costa-rica-no-army','Constitution of Costa Rica, Article12','Legislative Assembly of Costa Rica','https://asamblea.go.cr/sd/referencia_cedil/TA15-2025/02_CPCR.pdf','The constitution prohibits a permanent army; civil policing and exceptional national defense provisions remain distinct.'),
 src('world-panama-no-army','Constitution of Panama, Article310','Electoral Tribunal of Panama','https://constitucion.te.gob.pa/constitucion-vigente/','The constitution states that Panama will not have an army and provides for public police services.'),
 src('world-liechtenstein-no-army','Liechtenstein Facts and Figures','Government of Liechtenstein','https://www.regierung.li/files/attachments/20251125-broschuere-begegnung-mit-einem-kleinstaat-639080401433496309.pdf','Official history dates abolition of the Liechtenstein military to1868.'),
 src('world-crown-dependencies','Crown Dependencies: Jersey, Guernsey and Isle of Man','UK Ministry of Justice','https://www.gov.uk/government/publications/crown-dependencies-jersey-guernsey-and-the-isle-of-man','Crown Dependencies are self-governing dependencies of the Crown, not part of the United Kingdom.'),
 src('world-free-association','New Zealand relations with Cook Islands and Niue','New Zealand Ministry of Foreign Affairs and Trade','https://www.mfat.govt.nz/assets/OIA/OIA-2023/OIA-28505-US-recognition-of-Cook-Islands-and-Niue-30-March-2023.pdf','Cook Islands and Niue are self-governing states in free association with New Zealand.'),
 src('world-netherlands-kingdom','Charter for the Kingdom of the Netherlands','Royal House of the Netherlands','https://www.royal-house.nl/topics/legislation/charter-for-the-kingdom-of-the-netherlands','The Netherlands, Aruba, Curaçao and Sint Maarten are distinct constituent countries of the Kingdom.'),
 src('world-australia-territories','Australia’s territories','Australian Government Federal Register of Legislation','https://www.legislation.gov.au/help-and-resources/understanding-legislation/territories','Australia has external territories with distinct legislation and administrative status.'),
 src('world-us-insular','Territories and Insular Possessions, Title48','United States Government Publishing Office','https://www.govinfo.gov/content/pkg/USCODE-2024-title48/html/USCODE-2024-title48.htm','Federal statute distinguishes US territories and insular jurisdictions; atlas inclusion does not add another sovereign national treasury.'),
 src('world-chagos-context','Parliamentary correspondence on Chagos, May–June2026','UK Parliament Foreign Affairs Committee','https://committees.parliament.uk/publications/53607/documents/299323/default/','Contemporary official correspondence concerns the unsettled Chagos treaty process. This atlas leaves its sovereign funding actor unassigned, without deciding territorial claims.'),
 src('world-space-uae','Mohammed bin Rashid Space Centre and Emirates Mars Mission','UAE Space Agency','https://www.space.gov.ae/en/about-us/about-the-agency/mohammed-bin-rashid-space-centre','KhalifaSat was launched in2018; the Hope mission reached Mars orbit in2021. International launch/academic partnerships are not domestic launcher ownership.'),
 src('world-space-israel','Israel launches Ofek13','Israel Space Agency','https://www.space.gov.il/en/news-space/133854','The official launch report describes an Israeli satellite launched using Shavit. This anchors domestic orbital-launch context, not a current fleet inventory or performance estimate.','2023-03-29'),
 src('world-space-australia','NASA Deep Space Network','NASA','https://www.nasa.gov/communicating-with-missions/dsn/','The Canberra complex supports NASA’s international deep-space communication network. Hosting/operating a partner facility is not ownership of all supported spacecraft.'),
 src('world-space-brazil','CBERS: China–Brazil Earth Resources Satellites','Brazil INPE','https://www.gov.br/inpe/pt-br/programas/cbers','INPE documents jointly developed Earth-observation satellites and Chinese launch services. Partnership does not imply an automatic military alliance or wholly Brazilian launch ownership.'),
]
for collection in [w['sources'],g['sources'],s['sources']]:
 ids={z['id'] for z in collection}
 for z in extra:
  if z['id'] not in ids:collection.append(z);ids.add(z['id'])
noArmy={'cri':'world-costa-rica-no-army','pan':'world-panama-no-army','lie':'world-liechtenstein-no-army'}
for coll in [w['countries'],w['actors'],g['countries']]:
 for c in coll:
  if c['id'] not in noArmy:continue
  c['nonMilitary']=True;c['noStandingMilitary']=True;c['defaultAgenda']='civil_resilience';c['nonMilitaryStatus']='No standing army; civil policing, emergency response and external defense relationships are distinct.'
  if 'domains' in c:c['domains']=['information']
  if 'sourceIds' in c and noArmy[c['id']] not in c['sourceIds']:c['sourceIds'].append(noArmy[c['id']])
  if 'sources' in c and noArmy[c['id']] not in c['sources']:c['sources'].append(noArmy[c['id']])
  if 'notes' in c:c['notes'].append('No standing army is assigned in this model. This does not imply absent police, border, public-security or external defense arrangements.')
for c in g['countries']:
 if c['id'] in ['vat','eri']:
  c['gdpScaleFallbackUsd']=100000000 if c['id']=='vat' else c['population']*1000
  c['gdpScaleFallbackStatus']='Explicit fictional scale for game credits only, NOT a GDP observation or estimate. Holy See uses100million USD-equivalent scale; Eritrea uses sourced population×assumed1000 USD-equivalent scale per person.'
  c['notes'].append(c['gdpScaleFallbackStatus'])
for t in w['territories']:
 more=[]
 if t['iso3'] in ['GGY','JEY','IMN']:more=['world-crown-dependencies']
 if t['iso3'] in ['COK','NIU']:more=['world-free-association']
 if t['iso3'] in ['ABW','CUW','SXM','BES']:more=['world-netherlands-kingdom'];t['status']=('Constituent country of the Kingdom of the Netherlands; separate autonomous institutions' if t['iso3']!='BES' else 'Caribbean Netherlands public bodies; local administrations within the Netherlands')
 if t['parent']=='aus':more=['world-australia-territories']
 if t['parent']=='usa':more=['world-us-insular']
 if t['iso3']=='IOT':more=['world-chagos-context']
 for z in more:
  if z not in t['sourceIds']:t['sourceIds'].append(z)
 for r in w['regions']:
  if r.get('territoryId')==t['id']:r['status']=t['status']
actorMap={'Iqaluit':'canada','Tromso':'norway','Murmansk':'russia','Anchorage':'usa'}; names={'Iqaluit':'Iqaluit · Canadian Arctic','Tromso':'Tromsø · Norwegian Arctic','Murmansk':'Murmansk · Russian Arctic','Anchorage':'Anchorage · Alaska'};idmap={'Iqaluit':'arctic_iqaluit','Tromso':'arctic_tromso','Murmansk':'arctic_murmansk','Anchorage':'arctic_anchorage'}
for city in load(OUT/'arctic-places.json'):
 k=city['nameascii'];a=actorMap[k];c=next(x for x in w['countries'] if x['id']==a)
 if any(r['id']==idmap[k] for r in w['regions']):continue
 w['regions'].append({'id':idmap[k],'name':names[k],'country':c['name'],'actor':a,'lon':round(float(city['longitude']),5),'lat':round(float(city['latitude']),5),'demandWeight':1,'population':1,'populationLabel':'One synthetic Arctic service cohort; not actual population','countryId':a,'continent':c['continent'],'subregion':'Arctic and subarctic gateway','groups':['arctic'],'kind':'country','status':'Civilian Arctic/subarctic regional service anchor within '+c['name'],'sourceIds':['world-natural-earth-cities'],'coordinateSourceId':'world-natural-earth-cities','note':'Rounded Natural Earth city-centre point for fictional regional service/logistics exposure. It identifies no military site, actual force or resident count.'})
w['counts']['regions']=len(w['regions']);w['counts']['arcticSupplementalAnchors']=4
context={
 'are':({'launch':.22,'reusability':.04,'industry':.4,'deepSpace':.58,'tracking':.45,'infrastructure':.4},'world-space-uae',['leo'],'Public context includes KhalifaSat Earth observation and Hope Mars science. Missions rely on international launch and academic partnerships; no human Mars settlement is inferred.'),
 'isr':({'launch':.55,'reusability':.04,'industry':.52,'deepSpace':.22,'tracking':.48,'infrastructure':.42},'world-space-israel',['leo'],'Public context includes Shavit orbital launch and Ofek satellites. Numeric levels are authored assumptions, not classified or measured readiness.'),
 'aus':({'launch':.15,'reusability':.04,'industry':.38,'deepSpace':.32,'tracking':.7,'infrastructure':.48},'world-space-australia',[],'Canberra hosts part of NASA’s Deep Space Network. This supports a contextual tracking prior; no sovereign deep-space spacecraft or NASA fleet is copied to Australia.'),
 'bra':({'launch':.2,'reusability':.03,'industry':.38,'deepSpace':.12,'tracking':.4,'infrastructure':.32},'world-space-brazil',['leo'],'Brazil participates in the CBERS Earth-observation program with China. The model uses one synthetic service/access role, not duplicate ownership of the program or a military alliance.'),
}
for c in s['countries']:
 if c['id'] not in context:continue
 pri,source,roles,note=context[c['id']];c.update(pri);c['assumptions']=copy.deepcopy(pri);c['sourceIds']=[source];c['notes']=[note,'Public achievements motivate dimensions but do not establish these numerical priors or a complete current spacecraft inventory.'];c['valueStatus']='contextual designer prior, not measured ranking';c['coverageStatus']='selected primary-source program context';c['evidenceStatus']='Official program achievements or institutional relationships; all numerical coefficients remain scenario assumptions.';c['orbitalRoles']=roles;c['roleSourceIds']=[source] if roles else [];c['orbitalRoleSourceIds']=[source] if roles else [];c['orbitalRoleNotes']=[note]
# Keep methodology accurate after the four additional contextual profiles.
for obj in [w,s]:
 for k in ['methodology','limits']:
  if k not in obj:continue
  obj[k]=[text.replace('170 newly included space programs','166 newly included space programs').replace('170 additional profiles share','166 additional profiles share').replace('Original27 contextual profiles retain their reviewed priors;166 additional profiles','Original27 contextual profiles retain their reviewed priors; four additional programs have selected primary-source context and166 additional profiles').replace('New space profiles have no reviewed opening orbital roles','Most new space profiles have no reviewed opening orbital roles') for text in obj[k]]
w['methodology'].append('Four supplemental Arctic/subarctic city anchors use Natural Earth geometry for US Alaska, northern Canada, northern Russia and Norway. They use existing national funding; their synthetic cohorts add no economic treasury or demographic estimate.')
w['methodology'].append('UAE, Israel, Australia and Brazil have selected official space-program context and authored priors; the other166 new space profiles remain explicitly unassessed common defaults. No complete global satellite inventory is claimed.')
# Fix overly compressed prose produced by build strings, without touching legacy record values.
for obj in [w,g,s]:
 for key in ['methodology','limits','assumptions']:
  if isinstance(obj.get(key),list):obj[key]=[re.sub(r'(?<=[A-Za-z])(?=\d)|(?<=\d)(?=[A-Za-z])',' ',v) if isinstance(v,str) else v for v in obj[key]]
 for z in obj.get('sources',[]):
  if z['id'].startswith('world-'):
   for key in ['claim','title']:z[key]=re.sub(r'(?<=[A-Za-z])(?=\d)|(?<=\d)(?=[A-Za-z])',' ',z[key])
for name,obj in [('world-data',w),('geopolitics-data',g),('space-data',s)]:
 (TMP/(name+'.json')).write_text(json.dumps(obj,ensure_ascii=False,indent=2));(OUT/(name+'.json')).write_text(json.dumps(obj,ensure_ascii=False,indent=2))
print('FINAL',w['counts'],'sources',len(w['sources']),len(g['sources']),len(s['sources']))
