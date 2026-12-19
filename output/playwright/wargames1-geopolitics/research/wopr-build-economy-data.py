import json, pathlib, hashlib, sys

BASE=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else '/private/tmp')
ROWS='''usa USA United States
china CHN China
russia RUS Russia
iran IRN Iran
dprk PRK North Korea
taliban AFG Afghanistan
ukraine UKR Ukraine
denmark DNK Denmark
sweden SWE Sweden
norway NOR Norway
finland FIN Finland
iceland ISL Iceland
estonia EST Estonia
latvia LVA Latvia
lithuania LTU Lithuania
uk GBR United Kingdom
france FRA France
germany DEU Germany
poland POL Poland
italy ITA Italy
spain ESP Spain
canada CAN Canada
japan JPN Japan
southkorea KOR South Korea
taiwan TWN Taiwan
netherlands NLD Netherlands'''
NATO=set('usa denmark sweden norway finland iceland estonia latvia lithuania uk france germany poland italy spain canada netherlands'.split())
EU=set('denmark sweden finland estonia latvia lithuania france germany poland italy spain netherlands'.split())
cache={}
for kind in ['gdp','population','rd','military','military-usd','renewable']:
    p=BASE/f'wopr-wb-{kind}.json'
    if p.exists(): cache[kind]=json.loads(p.read_text())
def obs(kind,iso,latest=False):
    if kind not in cache:return None,None
    raw=cache[kind]['response'][1]
    if iso=='NLD' and kind not in ['military-usd','renewable']:
        raw=json.loads((BASE/f'wopr-nld-{kind}.json').read_text())[1]
    found=[o for o in raw if o['countryiso3code']==iso and o['value'] is not None and int(o['date'])<=2024 and (latest or o['date']=='2024')]
    if not found:return None,None
    o=max(found,key=lambda o:int(o['date']))
    return o['value'],int(o['date'])

S=[]
def source(id,title,organization,url,date,claim,modelUse):
    S.append(dict(id=id,title=title,organization=organization,url=url,date=date,claim=claim,modelUse=modelUse))
for kind,title,claim,use in [
('gdp','GDP (current US$), 2024','Annual nominal output in current US dollars, drawn from national accounts.','Economic scale anchor; GDP is not government revenue or cash available for the campaign.'),
('population','Population, total, 2024','Population includes residents regardless of citizenship; WDI uses mid-year estimates.','Population scale and service-demand context, not exposed-person counts.'),
('rd','Research and development expenditure (% of GDP)','Economy-wide R&D includes business, government, higher education and private nonprofit sectors.','Research ecosystem context. A political allocation is a separate scenario input, not all measured R&D under government control.'),
('military','Military expenditure (% of GDP), 2024','SIPRI series as distributed by WDI. Military definitions and GDP denominator vintages can differ from NATO and current national publications.','Historical expenditure anchor, not a measured combat-power or threat score.'),
('military-usd','Military expenditure (current US$), 2024','SIPRI expenditure data distributed by WDI, converted at current exchange rates. Values are sourced directly, not recomputed from a mismatched GDP series.','Military-spending scale; expenditure is not an operational inventory or proof of effectiveness.'),
('renewable','Renewable electricity output (% of total electricity output)','Renewable generation share includes hydro, wind, solar, biomass, geothermal and ocean energy; it excludes nuclear and does not measure the whole energy system.','Historical electricity-mix context; not a climate-policy, reliability, or energy-independence score.')]:
    if kind in cache:
        source('wb-'+kind,title,'World Bank, World Development Indicators'+(' / SIPRI' if kind.startswith('military') else ' / IEA' if kind=='renewable' else ''),cache[kind]['url'],cache[kind]['response'][0].get('lastupdated'),claim,use)
        indicator={'gdp':'NY.GDP.MKTP.CD','population':'SP.POP.TOTL','rd':'GB.XPD.RSDV.GD.ZS','military':'MS.MIL.XPND.GD.ZS','military-usd':'MS.MIL.XPND.CD','renewable':'EG.ELC.RNEW.ZS'}[kind]
        S[-1]['metadataUrl']='https://databank.worldbank.org/metadataglossary/world-development-indicators/series/'+indicator
        if kind in ['gdp','population','rd','military']:
            S[-1]['additionalUrls']=['https://api.worldbank.org/v2/country/NLD/indicator/'+indicator+'?format=json&date=2015:2024&per_page=100&source=2']
source('tw-gdp','Statistical Yearbook 2024, Table 39: General situation of national income','Directorate-General of Budget, Accounting and Statistics, Taiwan','https://ws.dgbas.gov.tw/001/Upload/464/relfile/10924/232171/y039.pdf','2025','2024 nominal GDP is US$796,904 million (NT$25,592,854 million).','2024 GDP scale. US-dollar millions are multiplied by one million.')
source('tw-population','December 2024 household-registration statistics','Ministry of the Interior, Department of Household Registration, Taiwan','https://www.ris.gov.tw/info-liferay/app/channel/newsDetail/25010858?p=15','2025-01-10','Registered population at the end of December 2024 was 23,400,220.','Population context. This year-end registration measure differs from the WDI mid-year convention.')
source('tw-rd','Statistical Yearbook 2024, Table 18: Summary of R&D expenditure','DGBAS and National Science and Technology Council, Taiwan','https://ws.dgbas.gov.tw/001/Upload/464/relfile/10924/232175/y018.pdf','2025','2023 R&D expenditure was NT$937,306 million, equivalent to 3.97% of GDP in this yearbook vintage.','Verified published R&D ratio; later nominal totals are not silently substituted into this ratio.')
source('sipri-2026','SIPRI Military Expenditure Database, 1949–2025, version 1.2','Stockholm International Peace Research Institute','https://www.sipri.org/sites/default/files/SIPRI-Milex-data-1949-2025_v1.2.xlsx','2026','The 2024 Taiwan entry is US$15,232.751881853545 million and 1.9111311305882495% of GDP. It excludes military pensions and paramilitary spending; includes special procurement budgets.','Taiwan coverage absent from WDI. This 2026 SIPRI vintage differs from the SIPRI vintage distributed by the WDI endpoint.')
source('sipri-methods','SIPRI Military Expenditure: Sources and methods','Stockholm International Peace Research Institute','https://www.sipri.org/databases/milex/sources-and-methods',None,'Military expenditure is an input measure; spending alone does not establish capability. Current dollars use market exchange rates. Data may be revised and estimates vary in certainty.','Model limitation: money does not directly rank military effectiveness, readiness, or threat.')
source('nato-members','NATO member countries','NATO','https://www.nato.int/nato-welcome/index.html',None,'NATO has 32 member countries. Membership is distinct from bilateral cooperation, partner status and EU membership.','Alliance metadata checked at retrieval; membership does not guarantee a predetermined campaign response.')
source('eu-members','EU member countries','European Union','https://european-union.europa.eu/principles-countries-history/eu-countries_en',None,'The European Union has 27 member countries. Norway, Iceland and the United Kingdom are not EU members.','EU metadata. Europe is a geographic aggregation, not an additional country budget.')
source('iceland-no-army','Iceland and NATO','NATO','https://www.nato.int/en/about-us/nato-history/history-by-theme/my-country-and-nato/iceland-and-nato',None,'Iceland is a NATO member without military forces.','A sourced zero military-expenditure value must not create a conventional army through a missing-data fallback.')
C=[]
for line in ROWS.splitlines():
    id,iso,name=line.split(' ',2)
    c=dict(id=id,iso3=iso,name=name,alliances=(['nato'] if id in NATO else [])+(['eu']if id in EU else []),fieldSourceIds={},notes=[])
    for kind,key,ykey,latest in [('gdp','gdpUsd','gdpYear',False),('population','population','populationYear',False),('rd','rdPct','rdYear',True),('military','militaryPct','militaryYear',False),('military-usd','militaryExpenditureUsd','militaryUsdYear',False),('renewable','renewableElectricityPct','renewableElectricityYear',True)]:
        value,year=obs(kind,iso,latest)
        c[key]=value;c[ykey]=year
        if value is not None:c['fieldSourceIds'][key]=['wb-'+kind]
    if id=='taiwan':
        c.update(gdpUsd=796904000000,gdpYear=2024,population=23400220,populationYear=2024,rdPct=3.97,rdYear=2023,militaryPct=1.9111311305882495,militaryYear=2024,militaryExpenditureUsd=15232751881.853546,militaryUsdYear=2024,populationBasis='Year-end registered population')
        c['fieldSourceIds'].update(gdpUsd=['tw-gdp'],population=['tw-population'],rdPct=['tw-rd'],militaryPct=['sipri-2026'],militaryExpenditureUsd=['sipri-2026'])
        c['notes']+=['Taiwan population is year-end registered population; WDI observations elsewhere are mid-year estimates.','Military spending uses the 2026 SIPRI workbook vintage; other countries use the SIPRI series distributed by WDI. Taiwan excludes pensions and paramilitary spending.','R&D uses the verified 2023 published ratio, rather than combining newer numerator and GDP vintages.']
    else:c['populationBasis']='WDI mid-year resident-population estimate'
    if id=='iceland':
        c['noStandingMilitary']=True
        c['notes'].append('No military forces. WDI reports zero military US$ expenditure and no military share of GDP; zero is not missing. Coastguard, civilian protection and alliance cooperation are separate from a conventional army.')
    if id=='taliban':
        c['actorLabel']='Taliban authorities (Afghanistan)'
        c['notes'].append('These GDP and population statistics describe Afghanistan, not Taliban organization income or command over the entire national economy. Pre-2021 military figures are not a valid post-2021 baseline.')
    if id=='dprk':c['notes'].append('No comparable GDP, R&D or military-spending observation is available in the selected public series. Null means unknown, not zero or negligible capability.')
    if c['renewableElectricityYear'] is not None:
        c['notes'].append('Renewable-electricity generation share is historical ('+str(c['renewableElectricityYear'])+'), not a current political-policy or resilience measure.')
    c['rdPercentGDP']=c['rdPct']
    c['militaryPctYear']=c['militaryYear']
    if c['militaryYear'] is None and c['militaryUsdYear'] is not None:c['militaryYear']=c['militaryUsdYear']
    c['militaryStatus']='unavailable' if c['militaryExpenditureUsd'] is None else ('zero: no military forces' if c.get('noStandingMilitary') else 'SIPRI reported/estimated expenditure; estimate status varies')
    c['sourceIds']=sorted(set(sum(c['fieldSourceIds'].values(),[])+(['nato-members']if 'nato'in c['alliances']else[])+(['eu-members']if 'eu'in c['alliances']else[])+(['iceland-no-army']if id=='iceland'else[])))
    c['sources']=c['sourceIds'][:]
    c['missingFlags']=[k for k in ['gdpUsd','population','rdPct','militaryPct','militaryExpenditureUsd','renewableElectricityPct']if c[k]is None]
    c['missing']=c['missingFlags'][:]
    C.append(c)
out=dict(asOf='2026-10-07',baselineYear=2024,countries=C,sources=S,units={'gdpUsd':'current US dollars per calendar year','population':'persons','rdPct':'percent of GDP, 0–100','rdPercentGDP':'alias of rdPct','militaryPct':'percent of GDP, 0–100','militaryExpenditureUsd':'current US dollars per calendar year','renewableElectricityPct':'percent of total electricity generation, 0–100'},methodology=[
    'GDP, population and military inputs use a 2024 comparison baseline. R&D and renewable-electricity shares use the latest non-null observation no later than 2024 from the selected release; each value retains its own year.',
    'World Bank WDI source 2 is queried through its official API. Taiwan uses official Taiwanese statistics and SIPRI because it is absent from the selected WDI coverage. Netherlands uses equivalent individual-country requests.',
    'GDP is national annual output, not a treasury or spendable military budget. Government revenue, discretionary fiscal capacity, accumulated stocks, sanctions and purchasing-power differences are not measured here.',
    'Economy-wide R&D includes privately financed and performed research. R&D is not AI-specific and does not measure current AI leadership, deployment quality or government control.',
    'Military spending is an input, not an empirical capability score. Reported and estimated observations include different confidence levels. NATO and SIPRI definitions can differ; do not combine their figures as identical series.',
    'Direct SIPRI/WDI military dollar observations are retained. Recomputing them as WDI GDP × military percent can create a different result because denominators, exchange rates and release vintages differ.',
    'Nulls remain null. No DPRK GDP or post-2021 Afghan military spending is invented. Iceland military expenditure is a sourced zero and must remain distinct from missing data.',
    'Europe and NATO are aggregations of members, not additional treasuries. Aggregate each national budget once; membership itself does not specify automatic military decisions.',
    'All policy allocation shares, AI-domain strengths, future capability changes, growth/damage multipliers and campaign outcomes are scenario assumptions, not measurements inferred directly from these macro indicators.',
    'Renewable electricity share measures generation mix, including hydro and excluding nuclear. It does not imply clean-energy share across all fuels, grid resilience, or a political ideology.',
    '2024 values are a historical baseline retrieved in October 2026; they are not claims about 2026 spending, population, or capability. Source revisions can change historical values.'
])
assert len(C)==26 and len({c['id']for c in C})==26
assert all(c['gdpYear']in [2024,None]and c['populationYear']==2024 for c in C)
assert all(c['rdPct']==c['rdPercentGDP'] for c in C)
assert all(c[k]is None or 0<=c[k]<=100 for c in C for k in ['rdPct','militaryPct','renewableElectricityPct'])
assert all(c[k]is None or c[k]>=0 for c in C for k in ['gdpUsd','population','militaryExpenditureUsd'])
assert all(c['militaryExpenditureUsd']is None for c in C if c['id']in ['dprk','taliban'])
assert next(c for c in C if c['id']=='iceland')['militaryExpenditureUsd']==0
assert all(id in {s['id']for s in S}for c in C for id in c['sourceIds'])
p=BASE/'wopr-economy-data.json';p.write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n')
print(json.dumps({'path':str(p),'countries':len(C),'sources':len(S),'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'missing':{c['id']:c['missingFlags']for c in C if c['missingFlags']},'renewableCount':sum(c['renewableElectricityPct']is not None for c in C)},indent=2))
