// Repeatable post-contact climate/outcome compatibility checks. Pure Node VM;
// no browser, Worker, production HTML mutation or numerical integration needed.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
let checks=0;
const check=(condition,message)=>{assert.ok(condition,message);checks++;};
const AU=149597870.7,names=['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune'];
const planets=names.map((id,i)=>({id,name:id,kind:i<4?'rocky':'gas-giant',radiusKm:1000,massKg:1e24,
  positionKm:[AU*(i+1),0,0],velocityKmS:[0,10,0],renderAsNatural:true}));
planets[2].positionKm=[AU,0,0];
const sun={id:'sun',kind:'star',positionKm:[0,0,0],velocityKmS:[0,0,0],radiusKm:695700};
const all=[sun,...planets];
const states=Object.fromEntries(all.map(b=>[b.id,{...b,baselinePositionKm:b.positionKm.slice(),baselineVelocityKmS:b.velocityKmS.slice()}]));
const encounter={visible:true,visitorId:'chicxulub',currentTimeSeconds:50,currentBodies:states,
  simulation:{frameTimes:[0,100],reachedTimeSeconds:100,climate:{frameTemperatures:[288.15,288.15,290.15,289.15]},status:'completed'},
  impact:null,targetId:'earth',passageId:'impact'};
const elements=new Map();
const ids=['encounterClimateSection','encounterClimateEpoch','encounterClimateRadiation','encounterClimateProxyNote',
  'encounterEarthTemperature','encounterEarthDelta','encounterEarthReference','encounterEarthFlux','encounterEarthDistance',
  'encounterEarthThermal','encounterEarthThermalDetail','encounterEarthOzone','encounterEarthAssessment','encounterHudClimate',
  'encounterOutcome','encounterApproachReadout','encounterEventView'];
for(const id of ids)elements.set(id,{textContent:'',dataset:{}});
const rows=names.map(id=>{
  const cells={'[data-climate-temperature]':{textContent:''},'[data-climate-delta]':{textContent:''}};
  return {dataset:{climateBody:id},title:'',querySelector:selector=>cells[selector]};
});
const heading={textContent:''},badge={textContent:''};
elements.get('encounterClimateSection').querySelectorAll=()=>rows;
elements.get('encounterClimateSection').querySelector=selector=>selector.includes('h4')?heading:badge;
const context={encounter,Map,Math,Number,$:id=>elements.get(id),clamp:(x,a,b)=>Math.max(a,Math.min(b,x)),
  encounterTimeSeconds:time=>(time===undefined?encounter.currentTimeSeconds:time)-1000,
  formatEncounterTime:time=>'T '+time,formatKm:value=>value+' km',
  encounterTarget:()=>({id:'earth',name:'Earth',radiusKm:6371}),
  encounterVisitor:()=>({id:'chicxulub',name:'Asteroid',radiusKm:5}),
  bodyById:new Map([['earth',{name:'Earth'}],['mars',{name:'Mars'}]]),
  subtract3:(a,b)=>a.map((x,i)=>x-b[i]),length3:v=>Math.hypot(...v),dot3:(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0),
  updateEncounterButton:(node,label,disabled)=>{node.textContent=label;node.disabled=disabled;}};
vm.createContext(context);
for(const file of ['space-astra-climate-model-source.js','space-astra-climate-bridge-source.js',
  'space-astra-climate-ui-source.js','space-astra-encounter-outcome-ui-source.js']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,file),'utf8'),context,{filename:file});
}

let snapshot=context.encounterClimateSnapshot();
check(snapshot.ready&&!snapshot.postContact,'pre-contact branch preserved');
check(Math.abs(snapshot.earth.temperatureK-289.15)<1e-10&&Math.abs(snapshot.earth.deltaK-.5)<1e-10,'pre-contact thermal interpolation preserved');

// The old pre-contact Earth remains at 1 AU in currentBodies. The actual debris
// world is at 2 AU: this deliberately exposes stale-position regressions.
encounter.impact={contact:{timeSeconds:40,targetId:'earth',visitorId:'visitor'},
  snapshot:{timeSeconds:10,bodies:all.map(b=>b.id==='earth'?{...b,isRemnant:true,positionKm:[2*AU,0,0]}:b)}};
snapshot=context.encounterClimateSnapshot();
check(snapshot.postContact&&snapshot.ready&&snapshot.timeSeconds===50&&snapshot.signedTimeSeconds===-950,'post-contact actual snapshot epoch');
check(snapshot.planets.length===8&&snapshot.planets.every(p=>Number.isNaN(p.deltaK)&&Number.isNaN(p.baselineMeanProxyK)),'all eight rows have no reference deltas');
check(snapshot.earth.sunDistanceAU===2,'actual debris position rather than frozen old body state');
check(Math.abs(snapshot.earth.meanProxyK-288.15/Math.sqrt(2))<1e-8,'inverse-square flux/fourth-root temperature responds to actual distance');
check(Number.isNaN(snapshot.earth.temperatureK)&&Number.isNaN(snapshot.earth.referenceK)&&Number.isNaN(snapshot.earth.heatingRateKPerYear),'no continuing Earth lagged thermal/history claims');
context.updateEncounterClimateUI(snapshot);
check(elements.get('encounterEarthTemperature').textContent==='—'&&elements.get('encounterEarthDelta').textContent==='—','Earth current temperature and delta are cleared');
check(rows.every(row=>row.querySelector('[data-climate-delta]').textContent==='—'),'all post-contact UI deltas are unavailable');
check(heading.textContent==='Earth · climate unavailable'&&badge.textContent==='Post-contact','post-contact headings replace ocean-model label');
check(elements.get('encounterEarthReference').textContent.includes('unavailable'),'old reference initialization no longer displayed');
check(elements.get('encounterHudClimate').textContent==='Post-impact climate unavailable','HUD never retains pre-impact temperature');
check(!rows[0].title.includes('no-visitor proxy'),'row title has no old baseline claim');

encounter.impact.snapshot.bodies=all.filter(b=>b.id!=='earth');
snapshot=context.encounterClimateSnapshot();context.updateEncounterClimateUI(snapshot);
check(snapshot.earth.removed&&!snapshot.earth.available,'removed Earth remains explicitly unavailable');
check(snapshot.planets.filter(p=>p.id!=='earth').every(p=>p.available),'removed Earth does not suppress surviving planet proxies');
check(rows[2].querySelector('[data-climate-temperature]').textContent==='Unavailable','removed row clearly unavailable');
check(context.climateEarthAssessment(snapshot).code==='post-contact-removed','removed Earth cannot imply water or tolerable climate');
check(elements.get('encounterEarthDistance').textContent.includes('no longer a separate body'),'removed Earth distance unavailable');

encounter.impact.snapshot.bodies=all.filter(b=>b.id!=='sun');snapshot=context.encounterClimateSnapshot();
check(snapshot.planets.every(p=>!p.available),'absent Sun cannot invent source positions');
encounter.impact.snapshot.bodies=all;encounter.visitorId='white-dwarf';snapshot=context.encounterClimateSnapshot();
check(!snapshot.visitorRadiation.known&&snapshot.planets.every(p=>!p.radiationKnown),'unknown compact-object radiation remains incomplete');
encounter.visitorId='rogue-star';snapshot=context.encounterClimateSnapshot();
check(!snapshot.visitorRadiation.known&&snapshot.planets.every(p=>p.available),'consumed luminous visitor omits unknown luminosity without throwing');
encounter.impact.snapshot=null;snapshot=context.encounterClimateSnapshot();context.updateEncounterClimateUI(snapshot);
check(!snapshot.ready&&snapshot.postContact&&context.climateEarthAssessment(snapshot).code==='post-contact','initial contact-resolution never falls back to frozen pre-contact model');

encounter.visitorId='chicxulub';
encounter.simulation.collision={branch:'actual',ids:['earth','visitor'],timeSeconds:40};
encounter.currentBodies={earth:{...planets[2],radiusKm:6372}};encounter.currentTimeSeconds=100;
encounter.impact.snapshot={timeSeconds:60,bodies:all};
let details=context.encounterOutcomeDetails();
check(details.postContact&&details.targetContact&&details.event===null,'post-contact original-pair seek action is unavailable');
check(details.outcome.includes('contact reached')&&!details.outcome.includes('not reached'),'later clock cannot regress to contact-not-yet text');
check(details.approachText.includes('no longer defined'),'merged pair does not retain fake gap');
context.updateEncounterOutcomeUI();
check(elements.get('encounterEventView').disabled&&elements.get('encounterEventView').textContent==='First contact reached','old stream view button disabled with accurate label');
check(elements.get('encounterOutcome').dataset.outcome==='post-contact','outcome marks post-contact state');

encounter.impact.contact={timeSeconds:40,targetId:'mars',visitorId:'visitor'};
encounter.simulation.collision={branch:'actual',ids:['mars','visitor'],timeSeconds:40};details=context.encounterOutcomeDetails();
check(details.outcome.startsWith('Mars / Asteroid contact reached')&&!details.outcome.includes('Calculation stops'),'other-body first contact states continuing system');
encounter.impact=null;encounter.simulation.collision={branch:'actual',ids:['earth','visitor'],timeSeconds:40};
encounter.currentTimeSeconds=30;details=context.encounterOutcomeDetails();
check(!details.postContact&&details.event.kind==='contact'&&details.outcome.includes('has not reached'),'pre-contact future contact remains viewable');
encounter.currentTimeSeconds=50;details=context.encounterOutcomeDetails();
check(details.outcome.includes('has reached')&&!details.outcome.includes('not reached'),'actual clock beyond contact uses reached semantics');
encounter.currentBodies=states;encounter.simulation.collision=null;snapshot=context.encounterClimateSnapshot();context.updateEncounterClimateUI(snapshot);
check(heading.textContent==='Earth · estimated now'&&badge.textContent==='50 m ocean model','pre-contact labels restore after leaving debris mode');
console.log(JSON.stringify({status:'passed',checks,scope:'actual post-contact snapshot temperatures, source loss, removed planets, no stale reference/Earth thermal history, outcome clocks and original-stream seek guard'}));
