import urllib.request,json,pathlib,concurrent.futures,time
out=pathlib.Path(__file__).resolve().parent
indicators={'gdp':'NY.GDP.MKTP.CD','population':'SP.POP.TOTL','military-pct':'MS.MIL.XPND.GD.ZS','military-usd':'MS.MIL.XPND.CD','rd':'GB.XPD.RSDV.GD.ZS','renewable':'EG.ELC.RNEW.ZS'}
urls={k:f'https://api.worldbank.org/v2/country/all/indicator/{v}?format=json&date=2015:2024&per_page=20000&source=2' for k,v in indicators.items()}
(out/'world-bank-urls.json').write_text(json.dumps(urls,indent=2))
def fetch(item):
 k,u=item
 for i in range(3):
  try:
   data=urllib.request.urlopen(u,timeout=90).read(); d=json.loads(data); assert len(d)==2 and isinstance(d[1],list), str(d)[:100]
   (out/('wb-'+k+'.json')).write_bytes(data);return {'field':k,'bytes':len(data),'rows':len(d[1]),'metadata':d[0]}
  except Exception as e:
   if i==2:return {'field':k,'error':str(e)}
   time.sleep(1)
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
 report=list(ex.map(fetch,urls.items()));print(json.dumps(report,indent=2));(out/'fetch-report.json').write_text(json.dumps(report,indent=2))
