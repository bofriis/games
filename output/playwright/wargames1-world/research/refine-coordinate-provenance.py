import json,pathlib,re
T=pathlib.Path('/private/tmp/wopr-world');O=pathlib.Path(__file__).resolve().parent
w=json.loads((T/'world-data.json').read_text());g=json.loads((T/'geopolitics-data.json').read_text());s=json.loads((T/'space-data.json').read_text());values={'pse':('Ramallah',31.902945,35.206209),'vat':('Vatican City',41.903282,12.453387),'xkx':('Pristina',42.666710,21.165984)}
for d in [w,g]:
 for c in d['countries']:
  if c['id'] in values:
   n,lat,lon=values[c['id']];c['capital']={'name':n,'lat':round(lat,5),'lon':round(lon,5),'type':'administrative city anchor','coordinateSourceId':'world-natural-earth-cities','note':'Natural Earth city-centre reference; this does not adjudicate capital, sovereignty or boundary disputes.'}
  if c['id']=='taiwan':c['capital']['coordinateSourceId']='world-natural-earth-cities';c['capital']['note']='Approximate Taipei city-centre reference; the pre-existing visual anchor is retained.'
  if c['id'] not in {'usa','china','russia','iran','dprk','taliban','ukraine','denmark','sweden','norway','finland','iceland','estonia','latvia','lithuania','uk','france','germany','poland','italy','spain','canada','japan','southkorea','taiwan','netherlands','india'}:
   if 'notes' in c:c['notes']=[re.sub(r'(?<=[A-Za-z])(?=\d)|(?<=\d)(?=[A-Za-z])',' ',v) for v in c['notes']]
for r in w['regions']:
 if r.get('countryId') in values:
  c=next(c for c in w['countries'] if c['id']==r['countryId']);r['lat']=c['capital']['lat'];r['lon']=c['capital']['lon'];r['coordinateSourceId']='world-natural-earth-cities';r['coordinateNote']=c['capital']['note']
for d in [w,g,s]:
 for src in d['sources']:
  if src['id']=='world-natural-earth-cities':src['claim']='City-centre geometry for selected Arctic gateways and Ramallah, Vatican City, Pristina and Taipei. The simulator uses synthetic service cohorts, not the dataset population estimates.'
for name,d in [('world-data',w),('geopolitics-data',g),('space-data',s)]:
 (T/(name+'.json')).write_text(json.dumps(d,ensure_ascii=False,indent=2));(O/(name+'.json')).write_text(json.dumps(d,ensure_ascii=False,indent=2))
