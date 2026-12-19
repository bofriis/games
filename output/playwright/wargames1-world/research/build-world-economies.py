import json,pathlib,copy
ROOT=pathlib.Path('/Users/bofriis/Library/CloudStorage/Dropbox/workspace/games'); OUT=pathlib.Path(__file__).resolve().parent; TMP=pathlib.Path('/private/tmp/wopr-world')
load=lambda p:json.loads(p.read_text())
world=load(TMP/'world-data.json'); g=load(OUT/'legacy-geopolitics.json');sp=load(OUT/'legacy-space.json');oldids={c['id'] for c in g['countries']};byid={c['id']:c for c in world['countries']};actorby={a['id']:a for a in world['actors']}
indicators={'gdp':('gdpUsd','gdpYear','NY.GDP.MKTP.CD'),'population':('population','populationYear','SP.POP.TOTL'),'military-pct':('militaryPct','militaryPctYear','MS.MIL.XPND.GD.ZS'),'military-usd':('militaryExpenditureUsd','militaryUsdYear','MS.MIL.XPND.CD'),'rd':('rdPct','rdYear','GB.XPD.RSDV.GD.ZS'),'renewable':('renewableElectricityPct','renewableElectricityYear','EG.ELC.RNEW.ZS')}
urls=load(OUT/'world-bank-urls.json'); latest={};newsrc=[]
for key,(field,year,code) in indicators.items():
 raw=load(OUT/('wb-'+key+'.json')); assert raw[0]['pages']==1 and len(raw[1])==raw[0]['total']
 d={}
 for r in raw[1]:
  if r['value'] is None:continue
  iso=r['countryiso3code']; yr=int(r['date'])
  if yr<=2024 and (iso not in d or yr>d[iso]['year']):d[iso]={'value':r['value'],'year':yr}
 latest[key]=d
 newsrc.append({'id':'world-wb-'+key,'title':raw[1][0]['indicator']['value']+' — global WDI observations','organization':'World Bank, World Development Indicators','url':urls[key],'date':raw[0]['lastupdated'],'retrieved':'2026-10-07','claim':'Latest non-null observation in the2015–2024 window, retaining each country/field observation year. API includes aggregates; only explicitly matched country codes enter the model.','modelUse':'Economic context and explicitly compressed scenario scale; no direct combat, government cash or reliability measurement.','metadataUrl':'https://databank.worldbank.org/metadataglossary/world-development-indicators/series/'+code})
assumptions={'sovereignAI':.35,'importReliance':.65,'energySecurity':.7,'chipAccess':.65,'cloudAccess':.7,'medicineImportReliance':.5,'tradeOpenness':.55,'assurance':.6,'budgetEnvelopePct':20}
for c in g['countries']:
 geo=byid[c['id']]
 for k in ('iso2','continent','subregion','status','kind','capital'):c[k]=geo[k]
for geo in world['countries']:
 if geo['id'] in oldids:continue
 a=actorby[geo['id']];c={k:copy.deepcopy(geo[k]) for k in ('id','iso3','iso2','name','continent','subregion','status','kind','capital')}
 c.update(alliances=a['alliances'],groups=a['groups'],fieldSourceIds={},sourceIds=[],sources=[],notes=list(geo.get('notes',[])),assumptions=copy.deepcopy(assumptions),assumptionStatus='Common designer-selected prior for newly included countries; not a country-specific measured AI, cyber, supply or defense capability estimate.',assumptionRanges={k:[0,100] if k=='budgetEnvelopePct' else [0,1] for k in assumptions},defaultAgenda=a['defaultAgenda'],nonMilitary=a['nonMilitary'],noStandingMilitary=a['nonMilitary'],politicalContext='Balanced development is an editable neutral scenario default. No national ideology, religion, hostility, alliance or ambition is inferred from geography or economic size.',politicalContextStatus='Scenario default, not an attributed government policy.',aiMeasures=[],policySourceIds=[],populationBasis='World Bank WDI resident-population reference; not used as city casualty or troop counts.',coverageStatus='Global extension: dated economic references and common uncalibrated scenario priors; no individual capability or political-intent assessment.')
 for key,(field,year,_) in indicators.items():
  row=latest[key].get(c['iso3']);c[field]=row['value'] if row else None;c[year]=row['year'] if row else None;c['fieldSourceIds'][field]=['world-wb-'+key];c['sourceIds'].append('world-wb-'+key)
  if row and row['year']<2024:c['notes'].append(f'{field} is a {row["year"]} observation, not a2024 or current estimate.')
 c['rdPercentGDP']=c['rdPct'];c['militaryYear']=c['militaryUsdYear'];c['militaryStatus']='WDI/SIPRI reported or estimated expenditure; reference-year and national reporting scope may vary.' if c['militaryExpenditureUsd'] is not None else 'Unknown in the selected WDI2015–2024 release window; not zero.'
 c['missingFlags']=[field for field,_,_ in indicators.values() if c[field] is None];c['missing']=list(c['missingFlags'])
 if a['alliances']:c['sourceIds']+=['world-'+x for x in a['alliances'] if x in ['nato','eu']]
 c['sourceIds']+=geo['sourceIds'];c['sourceIds']=list(dict.fromkeys(c['sourceIds']));c['sources']=list(c['sourceIds']);g['countries'].append(c)
sourceids={s['id'] for s in g['sources']}
for s in world['sources']+newsrc:
 if s['id'] not in sourceids:g['sources'].append(s);sourceids.add(s['id'])
g['rosterCount']=len(g['countries']);g['asOf']='2026-10-07'
g['methodology']+=['Global expansion adds170 country/economy records with latest non-null WDI observations from2015–2024, individually dated. Earlier27 researched country observations and priors are preserved, so vintage differences remain explicit rather than silently revised.','All additional country AI/supply/political coefficients begin from the same neutral scenario default. Economic size and observed whole-economy R&D affect the existing compressed game scale; this is not an intelligence estimate of military effectiveness.','Territorial regional GDP/population observations, if present in the atlas, are informational and are not added to their funding actor GDP. Greenland has local self-government; shared campaign funding is solely a ledger convention.']
g['assumptions']+=['Newly added world actors use common, editable, uncalibrated capability and political priors. Inclusion does not imply hostility or active warfare. Missing data remains null, not zero; any engine fallback is an explicitly hypothetical game scale.']
spDefaults={'launch':.02,'reusability':0,'industry':.12,'deepSpace':.02,'tracking':.1,'infrastructure':.08}
for c in world['countries']:
 if c['id'] in oldids:continue
 shared=[]
 if 'eu' in actorby[c['id']]['alliances']:
  shared=[{'domain':'meo','program':'galileo','owner':'European Union','role':'shared EU-program participation/access; not independent national constellation','sourceIds':['space-galileo-owner','space-galileo-orbit','world-eu']}]
 sp['countries'].append({'id':c['id'],'name':c['name'],'assumptions':copy.deepcopy(spDefaults),**spDefaults,'valueStatus':'common conservative designer prior; not measured national ranking','evidenceStatus':'Country-specific space capability is not assessed in this expansion. Common low priors enable funded development, not a claim that existing real programs have low capability.','coverageStatus':'unassessed common default','coalitionPartner':None,'partnershipStatus':None,'sourceIds':['world-un-members'] if c['unMember'] else c['sourceIds'],'notes':['No country-specific space program inventory or achievement review was performed for this new actor. Opening sovereign orbital roles are left empty rather than inventing assets; this does not claim the country has no satellites, launch activity or partnerships.','The common numerical prior is a game initialization assumption. Economic resources, paid research and logistics drive subsequent progression.'],'latestVerifiedAchievementInThisPack':None,'initialHumanLunarSettlement':0,'initialHumanMarsSettlement':0,'orbitalRoles':[],'roleSourceIds':[],'orbitalRoleSourceIds':[],'orbitalRoleNotes':['No opening role assessed in this extension.'],'sharedOrbitalRoles':shared})
sp['asOf']='2026-10-07';sp['methodology']+=['The new global roster has197 space profiles. Original27 contextual profiles retain their reviewed priors;170 additional profiles share a common conservative, unassessed default and no invented opening sovereign orbital roles. This absence is not evidence of absent real space capability.','New EU member profiles receive shared EU-owned Galileo metadata; this neither clones sovereign satellites nor creates a separate funding pool.']
sp['limits'].append('The expanded world roster is geographically comprehensive, but170 newly included space programs are explicitly unassessed. It is not a comprehensive empirical ranking of all national space capabilities.')
spSourceIds={s['id'] for s in sp['sources']}
for s in world['sources']:
 if s['id'] not in spSourceIds:sp['sources'].append(s);spSourceIds.add(s['id'])
# Territory reference numbers remain separate and informational.
for t in world['territories']:
 for key,(field,year,_) in indicators.items():
  if field not in ['gdpUsd','population']:continue
  row=latest[key].get(t['iso3']);t[field]=row['value'] if row else None;t[year]=row['year'] if row else None
  if row:t['sourceIds'].append('world-wb-'+key)
for s in newsrc:world['sources'].append(s)
world['economicCoverage']={'countries':197,'newCountries':170,'legacyCountriesPreserved':27,'sourceObservationWindow':'2015–2024','releaseDate':'2026-07-13','retrieved':'2026-10-07','nonNullByField':{field:sum(c[field] is not None for c in g['countries']) for field,_,_ in indicators.values()},'unknownByField':{field:[c['id'] for c in g['countries'] if c[field] is None] for field,_,_ in indicators.values()}}
for name,d in [('geopolitics-data',g),('space-data',sp),('world-data',world)]:
 (TMP/(name+'.json')).write_text(json.dumps(d,ensure_ascii=False,indent=2));(OUT/(name+'.json')).write_text(json.dumps(d,ensure_ascii=False,indent=2))
print(json.dumps(world['economicCoverage'],indent=2));print('sources',len(g['sources']),len(sp['sources']),len(world['sources']))
