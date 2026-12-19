const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'space-astra-climate-ui-source.js'),'utf8');
const markup=fs.readFileSync(path.join(__dirname,'space-astra-climate-ui-markup.html'),'utf8');
const ids=[...markup.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
let checks=0,writes=0,opened=false,scrolled=false,focused=false;
const check=(condition,message)=>{assert.ok(condition,message);checks++;};
check(new Set(ids).size===ids.length,'isolated markup IDs are unique');
const elements=new Map(ids.map(id=>{let text='';return [id,{dataset:{},get textContent(){return text},set textContent(value){writes++;text=value}}]}));
const names=['Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune'];
const planets=names.map((name,index)=>({id:name.toLowerCase(),name,kind:index<4?'surface':'1bar',meanProxyK:288.15,baselineMeanProxyK:288.15,deltaK:0,solarFluxWm2:1361,visitorFluxWm2:0,radiationKnown:true}));
const rows=planets.map(planet=>{const cells={'[data-climate-temperature]':{textContent:''},'[data-climate-delta]':{textContent:''}};return {dataset:{climateBody:planet.id},querySelector(selector){return cells[selector]},title:''}});
elements.get('encounterClimateSection').querySelectorAll=()=>rows;
elements.get('encounterClimateSection').scrollIntoView=options=>{scrolled=options.block==='start'};
elements.get('encounterClimateHeading').focus=options=>{focused=options.preventScroll};
const context={$:id=>elements.get(id),Map,Math,Number,formatEncounterTime:value=>`T ${value} s`,setDetailsOpen:value=>{opened=value},requestAnimationFrame:callback=>callback()};
vm.createContext(context);vm.runInContext(source,context);
const base={ready:true,timeSeconds:100,signedTimeSeconds:-100,seeking:false,visitorRadiation:{known:true,luminositySolar:0,description:'Non-luminous visitor.'},planets,earth:{temperatureK:288.15,referenceK:288.15,deltaK:0,fluxRelativeEarth:1,sunDistanceAU:1,solarFluxWm2:1361,visitorFluxWm2:0,contact:false},model:{}};
function scenario(earth={},radiation={},extra={}){return {...base,...extra,earth:{...base.earth,...earth},visitorRadiation:{...base.visitorRadiation,...radiation}}}
const cases=[
  ['awaiting',null],['awaiting',{ready:false}],['small-departure',base],
  ['contact',scenario({contact:true},{known:false})],
  ['radiation-unknown',scenario({}, {known:false})],
  ['radiation-unknown',scenario({temperatureK:400,deltaK:110,fluxRelativeEarth:100}, {known:false})],
  ['strong-forcing',scenario({fluxRelativeEarth:2})],['strong-forcing',scenario({fluxRelativeEarth:.25})],
  ['extreme-heat',scenario({temperatureK:323.15,deltaK:35})],
  ['freezing-mean',scenario({temperatureK:273.15,deltaK:-15})],
  ['large-departure',scenario({temperatureK:293.15,deltaK:5})],
  ['large-departure',scenario({temperatureK:283.15,deltaK:-5})],
  ['moderate-departure',scenario({temperatureK:290.15,deltaK:2})],
  ['moderate-departure',scenario({temperatureK:286.15,deltaK:-2})],
  ['small-departure',scenario({temperatureK:289.15,deltaK:1})],
  ['unavailable',scenario({temperatureK:NaN})],['unavailable',scenario({temperatureK:0})],
  ['unavailable',scenario({fluxRelativeEarth:Infinity})],['unavailable',scenario({deltaK:NaN,referenceK:NaN})]
];
for(const [expected,snapshot] of cases){const a=context.climateEarthAssessment(snapshot);check(a.code===expected,`${expected}: ${a.code}`);check(a.ozone==='Not estimated: UV spectrum, ozone chemistry and shielding absent.','ozone has no fabricated estimate');check(!/\bsafe\b|habitable|survival probability|\d+\s*%/i.test(a.headline),'headline does not claim survival');}
const unknown=context.climateEarthAssessment(scenario({}, {},{planets:planets.map(p=>p.id==='earth'?{...p,radiationKnown:false}:p)}));check(unknown.code==='radiation-unknown','Earth-specific missing radiation dominates');
context.updateEncounterClimateUI(base);check(rows.length===8,'all eight rows');check(rows.every(row=>row.querySelector('[data-climate-temperature]').textContent==='15.0 °C'),'mean proxies render');check(elements.get('encounterEarthTemperature').textContent==='15.0 °C','Earth now renders separately');check(elements.get('encounterEarthDelta').textContent==='0.0 K','zero delta has no negative sign');
check(elements.get('encounterEarthDistance').textContent==='Earth–Sun 1.000 AU · Sun 1,361 W/m² + visitor 0 W/m²','actual distance and separate heating sources are visible');
check(context.climateEarthAssessment(base).headline==='Surface water thermally plausible','useful conditional thermal inference');
check(context.climateEarthAssessment(base).detail.startsWith("Assuming today's atmosphere and pressure"),'water inference states pressure/atmosphere assumption');
const previousWrites=writes;context.updateEncounterClimateUI(base);check(writes===previousWrites,'unchanged snapshot does not rewrite ID text');
context.updateEncounterClimateUI(scenario({}, {known:false},{planets:planets.map(p=>({...p,radiationKnown:false}))}));check(rows.every(row=>row.querySelector('[data-climate-temperature]').textContent.endsWith(' *')),'unknown row asterisks');check(elements.get('encounterEarthTemperature').textContent.endsWith(' *'),'unknown Earth asterisk');check(elements.get('encounterHudClimate').textContent.includes('Radiation unknown'),'HUD emphasizes unknown radiation');
context.updateEncounterClimateUI(scenario({}, {},{seeking:true}));check(elements.get('encounterClimateEpoch').textContent.includes('Loading selected time · showing T -100 s'),'pending seek identifies old displayed time');
context.updateEncounterClimateUI(scenario({contact:true}));check(elements.get('encounterEarthTemperature').textContent==='—','contact does not show post-impact temperature');
context.updateEncounterClimateUI(null);check(rows.every(row=>row.querySelector('[data-climate-temperature]').textContent==='—'),'clear removes stale temperatures');
context.openEncounterClimate();check(opened&&scrolled&&focused,'HUD action opens, scrolls, and focuses heading');
check(context.climateDeltaText(-.001)==='0.0 K','no negative zero delta');check(context.climateTemperatureText(Infinity)==='—','non-finite temperature omitted');
console.log(JSON.stringify({checks,status:'passed',scope:'pure assessment, eight-row DOM fixture, stale updates, seek, contact, unknown radiation, open action'}));
