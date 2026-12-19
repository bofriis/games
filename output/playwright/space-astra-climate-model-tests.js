const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const m=require('./space-astra-climate-model-source.js');
const {CLIMATE_PLANETS:planets,CLIMATE_CONSTANTS:c,climateVisitorRadiation:radiation,climatePlanetEstimate:estimate,climateIntegrateSlice:integrate}=m;
const earth=planets.find(p=>p.id==='earth'),AU=c.auKm,DAY=86400;
let checks=0;const check=(value,message)=>{assert.ok(value,message);checks++;};
const near=(actual,expected,tolerance,message)=>check(Math.abs(actual-expected)<=tolerance,`${message}: ${actual} vs ${expected}`);
const origin=[0,0,0],planet=[AU,0,0],visitor=[2*AU,0,0];
for(const profile of planets){
 const normal=estimate(profile,[profile.aAU*AU,0,0],origin,null,'halley');
 near(normal.meanProxyK,profile.referenceK,1e-10,`${profile.id} fixed reference calibration`);
 check(profile.kind===(['jupiter','saturn','uranus','neptune'].includes(profile.id)?'1bar':'surface'),`${profile.id} temperature level explicit`);
}
const normal=estimate(earth,planet,origin,visitor,'halley'),nearSun=estimate(earth,[AU/2,0,0],origin,null,'halley');
near(normal.totalFluxWm2,1361,1e-10,'one AU receives1361W/m²');
near(normal.absorbedWm2,1361*.706/4,1e-10,'sphere and Bond albedo energy balance');
near(nearSun.totalFluxWm2/normal.totalFluxWm2,4,1e-12,'inverse-square irradiation');
near(nearSun.equilibriumK/normal.equilibriumK,Math.sqrt(2),1e-12,'fourth-root radiative temperature');
check(normal.equilibriumK>254&&normal.equilibriumK<256&&normal.meanProxyK===288.15,'radiating and calibrated surface temperature stay distinct');
const secondSun=estimate(earth,planet,origin,visitor,'rogue-star');
near(secondSun.totalFluxWm2,2722,1e-10,'two equal-distance Suns add flux');
near(estimate(earth,planet,origin,visitor,'rogue-star',false).totalFluxWm2,1361,1e-10,'visitor-free reference excludes second source');
for(const id of ['white-dwarf','pulsar','magnetar','stellar-black-hole']){
 const model=estimate(earth,planet,origin,[AU+1,0,0],id);
 check(radiation(id).luminositySolar===null&&!model.radiationKnown&&model.visitorFluxWm2===0,`${id} unspecified radiation remains explicit at close range`);
}
check(radiation('rogue-star').known&&radiation('halley').luminositySolar===0,'stellar assumption and negligible small-body emission distinguished');
for(const p of planets.filter(p=>p.kind==='1bar')){
 const cold=estimate(p,[1e9*AU,0,0],origin,null,'halley');
 const qref=(1-p.albedo)*1361/p.aAU**2/4;
 near(cold.meanProxyK,p.referenceK*(p.internalWm2/(qref+p.internalWm2))**.25,1e-9,`${p.id} internal heat floor survives stellar removal`);
 check(cold.equilibriumK<.02,`${p.id} stellar-only equilibrium excludes internal heat`);
}
function trajectory(times,stateAt,initial,visitorId='rogue-star'){
 const bodies=[{id:'sun'},{id:'earth'},{id:'visitor'}],frameStates=new Float64Array(times.length*36);
 for(let f=0;f<times.length;f++)for(let branch=0;branch<2;branch++){
  const objects=stateAt(times[f],branch);
  for(let body=0;body<3;body++)frameStates.set(objects[body],f*36+branch*18+body*6);
 }
 return {input:{bodies,visitorIndex:2,climateVisitorId:visitorId,...(initial?{climateInitialState:initial}:{})},result:{frameTimes:new Float64Array(times),frameStates}};
}
const fixed=(time,branch)=>[[0,0,0,0,0,0],[AU,0,0,0,0,0],[2*AU,0,0,0,0,0]];
const run=t=>integrate(t.input,t.result);
const stationary=run(trajectory([0,100*DAY],fixed,null,'halley'));
near(stationary.finalState[0],288.15,1e-10,'nominal slab is an exact fixed point');
near(stationary.finalState[1],288.15,1e-10,'reference slab is the same fixed point');
const warming=run(trajectory([0,30*DAY,365.25*DAY],fixed));
check(warming.finalState[0]>warming.frameTemperatures[2]&&warming.frameTemperatures[2]>288.15,'surface warms continuously across persistent additional flux');
near(warming.finalState[1],288.15,1e-10,'reference does not absorb visitor radiation');
check(warming.finalState[0]<secondSun.meanProxyK,'one-year surface lags the sustained-heating proxy');
const separated=(t,branch)=>[[branch?0:-AU,0,0,0,0,0],[AU,0,0,0,0,0],[2*AU,0,0,0,0,0]];
const changingSun=run(trajectory([0,100*DAY],separated,null,'halley'));
check(changingSun.finalState[0]<288.15,'actual Sun displacement changes the physical Earth-to-Sun heating');
near(changingSun.finalState[1],288.15,1e-10,'reference uses its own Sun/Earth positions');
// Independent implicit analytic solution of C Tdot=Q-kT^4 for constant Q.
const q=normal.absorbedWm2*2,k=c.sigma*c.earthEffectiveEmissivity,eq=(q/k)**.25;
const primitive=x=>.25*Math.log((1+x)/(1-x))+.5*Math.atan(x);
const goal=primitive(288.15/eq)+q*365.25*DAY/(c.earthHeatCapacityJm2K*eq);
let lo=288.15,hi=eq*(1-1e-13);for(let i=0;i<100;i++){const mid=(lo+hi)/2;if(primitive(mid/eq)<goal)lo=mid;else hi=mid;}
near(warming.finalState[0],(lo+hi)/2,1e-6,'constant heating matches independent separated-variable solution');
const removed=(t,b)=>[[1e24,0,0,0,0,0],[0,0,0,0,0,0],[0,AU,0,0,0,0]];
const cooling=run(trajectory([0,30*DAY],removed,[400,400],'halley'));
const coolingExact=400/(1+3*k/c.earthHeatCapacityJm2K*400**3*30*DAY)**(1/3);
near(cooling.finalState[0],coolingExact,1e-6,'stellar removal matches exact nonlinear cooling');
near(cooling.finalState[1],coolingExact,1e-6,'both branches obey the same cooling equation');
const flyby=(t,branch)=>[[0,0,0,0,0,0],[AU,0,0,0,0,0],[AU+.03*AU,400*(t-DAY),0,0,400,0]];
const denseTimes=Array.from({length:97},(_,i)=>i*DAY/48);
const pulse=run(trajectory(denseTimes,flyby)),coarsePulse=run(trajectory([0,2*DAY],flyby));
near(coarsePulse.finalState[0],pulse.finalState[0],1e-4,'geometric bound resolves a heating pulse inside a sparse Hermite interval');
const split=48,first=run(trajectory(denseTimes.slice(0,split+1),flyby));
const second=run(trajectory(denseTimes.slice(split).map(t=>t-DAY),(t,b)=>flyby(t+DAY,b),first.finalState));
near(second.finalState[0],pulse.finalState[0],1e-9,'restarted actual thermal history agrees with uninterrupted history');
near(second.finalState[1],pulse.finalState[1],1e-9,'restarted reference thermal history remains independent');
check(first.finalState[0]>first.finalState[1],'temperature already reacts during the inbound half');
const restarted=run(trajectory(denseTimes.slice(split).map(t=>t-DAY),(t,b)=>flyby(t+DAY,b),first.finalState));
near(restarted.finalState[0],second.finalState[0],0,'cold replay is deterministic and does not heat twice');
const initial=new Float64Array([300,280]),zero=trajectory([0],fixed,initial);
const unchanged=run(zero);check(unchanged.frameTemperatures.length===2&&unchanged.finalState[0]===300&&unchanged.finalState[1]===280,'zero-duration slice preserves the paired initial state');
unchanged.finalState[0]=123;near(initial[0],300,0,'thermal result never mutates caller checkpoint');
for(const bad of [[0,288],[NaN,288],[288],[-1,288]]){
 assert.throws(()=>run(trajectory([0,1],fixed,bad)),/initial state/);checks++;
}
assert.throws(()=>estimate(earth,origin,origin,null,'halley'),/centre/);checks++;
assert.throws(()=>estimate(earth,planet,origin,planet,'rogue-star'),/nonzero/);checks++;
assert.throws(()=>run(trajectory([0,2,1],fixed)),/increasing/);checks++;
assert.throws(()=>run(trajectory([1,2],fixed)),/start at zero/);checks++;
const hot=run(trajectory([0,3600],fixed,[10000,10000],'halley'));
check(Array.from(hot.finalState).every(v=>Number.isFinite(v)&&v>288.15&&v<10000),'extreme initial heat cools stably without negative/clamped Kelvin');
const benchmark=trajectory(Array.from({length:512},(_,i)=>i*1000),flyby);
let started=performance.now();const output=run(benchmark),wallMs=performance.now()-started;
check(output.frameTemperatures.length===1024&&Array.from(output.frameTemperatures).every(Number.isFinite),'512-frame worker batch returns finite paired temperatures');
const report={checks,sourceSHA256:crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'space-astra-climate-model-source.js'))).digest('hex'),earth:{heatCapacityJm2K:c.earthHeatCapacityJm2K,effectiveEmissivity:c.earthEffectiveEmissivity},constantHeating:{numericK:warming.finalState[0],analyticK:(lo+hi)/2},pulse:{actualK:pulse.finalState[0],referenceK:pulse.finalState[1],sparseErrorK:coarsePulse.finalState[0]-pulse.finalState[0]},benchmark:{frames:512,wallMs}};
fs.writeFileSync(path.join(__dirname,'space-astra-climate-model-test-report.json'),JSON.stringify(report,null,2)+'\n');console.log(`${checks} climate model assertions passed`);console.log(JSON.stringify(report));
