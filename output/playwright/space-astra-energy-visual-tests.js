// Physical thermal estimate regressions; supersedes the v4 screen-glow tests.
const assert=require('node:assert/strict'),fx=require('./space-astra-debris-renderer-source.js');
let checks=0;const check=(v,m)=>{assert.ok(v,m);checks++;},near=(a,b,tol=1e-10)=>Math.abs(a-b)<=Math.max(1,Math.abs(b))*tol;
const model={bodies:{target:{id:'earth',kind:'rocky',radiusKm:6371},visitor:{kind:'rocky'}},validity:{newtonian:true},crater:{available:true},geometry:{relativeSpeedKmS:20},energy:{targetFrameJ:1e21}};
const frozen=JSON.stringify(model),m=fx.createImpactThermalModel(model,1e21);
check(m.available&&near(m.radiusKm,20),'published cube-root radius gives20km for1e21J');
check(near(m.peakSeconds,1),'initial expansion speed determines1s topeak');
check(near(m.radiatedBudgetJ,3e18),'0.3% radiative allocation');
check(near(m.coolingSeconds,3e18/(2*Math.PI*20000**2*5.670374419e-8*3000**4)),'Stefan-Boltzmann hemispherical characteristic time');
assert.deepEqual(m.radiatedRangeJ,[1e17,1e19]);checks++;
const capped=fx.createImpactThermalModel(model,1e17);check(capped.radiatedBudgetJ===1e17&&capped.effectiveEfficiency===.0001,'radiation cannot exceed dissipation');
for(const change of [m=>m.bodies.target.id='mars',m=>m.bodies.visitor.kind='star',m=>m.bodies.visitor.kind='compact',m=>m.bodies.target.kind='gas-giant',m=>m.validity.newtonian=false,m=>m.crater.available=false,m=>m.geometry.relativeSpeedKmS=15,m=>m.energy.targetFrameJ=1e30]){
 const input=structuredClone(model);change(input);check(!fx.createImpactThermalModel(input,1e30).available,'unmodeled regimes cannot reuse Earth fireball');
}
for(const e of [0,-1,NaN,Infinity])check(!fx.createImpactThermalModel(model,e).available,'invalid released budget unavailable');
const before=fx.sampleImpactThermal(m,.5),peak=fx.sampleImpactThermal(m,1),later=fx.sampleImpactThermal(m,1+m.coolingSeconds),cold=fx.sampleImpactThermal(m,1+40*m.coolingSeconds);
check(!before.emitting&&before.radiusKm===10&&before.radiatedSoFarJ===0,'opaque expansion before the radiation peak');
check(peak.emitting&&peak.temperatureK===3000&&peak.radiusKm===20&&near(peak.powerW,m.peakPowerW),'peak physical radius temperature and power');
check(later.emitting&&later.temperatureK<3000&&later.color.every((x,i)=>x<peak.color[i]),'visible spectrum cools and dims with physical time');
check(near(later.powerW/m.peakPowerW,Math.exp(-1)),'explicit exponential power curve');
check(!cold.emitting&&cold.radiatedSoFarJ<=m.radiatedBudgetJ,'cold infrared tail is not painted as visiblelight');
let integral=0,last=peak.powerW;const dt=m.coolingSeconds/1000;
for(let j=1;j<=30000;j++){const p=fx.sampleImpactThermal(m,1+j*dt);integral+=(last+p.powerW)*.5*dt;last=p.powerW;check(near(p.remainingBudgetJ+p.radiatedSoFarJ,m.radiatedBudgetJ),'energy partition stays conserved');}
check(near(integral,m.radiatedBudgetJ,1e-6),'numeric integral of emitted power matches allocatedradiation');
assert.deepEqual(fx.sampleImpactThermal(m,1+m.coolingSeconds),later);checks++;
check(JSON.stringify(model)===frozen,'input remains unchanged');
const view={viewProj:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],renderOrigin:[0,0,0],unitsPerKm:1e-5,cameraRight:[1,0,0],cameraUp:[0,1,0],cameraEye:[0,0,1],viewportWidth:1000,viewportHeight:800,pixelRatio:1};
const thermal={...peak,positionKm:[0,0,0],normal:[0,0,1]};
const event=j=>({id:'hit',timeSeconds:0,positionKm:[0,0,0],energy:{dissipatedJ:j}});
const frame=fx.buildDebrisRenderFrame({timeSeconds:1,bodies:[],thermal,events:[event(1e21)]},view);
check(frame.thermal[0].radius===20e-5&&near(frame.thermal[0].radiusPx,.1),'thermal extent uses physical radius even below onepixel');
check(frame.events[0].kind===1&&frame.events[0].radiusPx===6,'small fixed contactannotation, no energyglow');
assert.deepEqual(frame.events,fx.buildDebrisRenderFrame({timeSeconds:1,bodies:[],events:[event(1e36)]},view).events);checks++;
const twice=fx.buildDebrisRenderFrame({timeSeconds:1,bodies:[],thermal},{...view,viewProj:view.viewProj.map((x,i)=>i===0||i===5?x*2:x)});
check(near(twice.thermal[0].radiusPx,frame.thermal[0].radiusPx*2),'zoom changes projected size, never physicalsize');
const hidpi=fx.buildDebrisRenderFrame({timeSeconds:1,bodies:[],thermal},{...view,pixelRatio:2});
check(hidpi.thermal[0].radius===frame.thermal[0].radius&&hidpi.thermal[0].radiusPx===frame.thermal[0].radiusPx,'pixelRatio cannot inflate the physicalplume');
check(fx.buildDebrisRenderFrame({timeSeconds:0,bodies:[],thermal:{...thermal,emitting:false}},view).thermal.length===0,'opaque or faded thermalphase draws no luminousmesh');
check(fx.buildDebrisRenderFrame({timeSeconds:1,bodies:[],events:[{...event(1e21),timeSeconds:2}]},view).events.length===0,'no annotation before contact');
// Point-source photometry: distance falloff, cooling, fixed PSF and true occlusion.
const farView={...view,unitsPerKm:1,cameraEye:[0,0,1e10]};
const nearPoint=fx.debrisThermalOpticalPoint(thermal,[],farView);
const farPoint=fx.debrisThermalOpticalPoint(thermal,[],{...farView,cameraEye:[0,0,2e10]});
check(near(nearPoint.fluxWm2/farPoint.fluxWm2,4,1e-6),'unresolved thermal irradiance follows inverse-square distance');
const cooled=fx.debrisThermalOpticalPoint({...thermal,...later},[],farView);
check(cooled.color.every((v,i)=>v<nearPoint.color[i]),'optical brightness fades using the temperature spectrum');
const blocker={id:'planet',radiusKm:100,positionKm:[0,0,200]};
check(fx.debrisThermalOpticalPoint(thermal,[blocker],farView).fluxWm2===0,'foreground planet blocks unresolved radiation');
check(fx.debrisThermalOpticalPoint(thermal,[{...blocker,positionKm:[0,0,2e10]}],farView).fluxWm2>0,'body beyond camera does not occult');
const centreBody={id:'earth',radiusKm:6371,positionKm:[0,0,0]},farSite={...thermal,positionKm:[0,0,-6371],normal:[0,0,-1]};
check(fx.debrisThermalOpticalPoint(farSite,[centreBody],farView).fluxWm2===0,'far-side impact cannot shine through Earth at system scale');
const nearSite={...thermal,positionKm:[0,0,6371],normal:[0,0,1]};
check(fx.debrisThermalOpticalPoint(nearSite,[centreBody],farView).fluxWm2>0,'near-side emission remains visible');
const psfFrame=fx.buildDebrisRenderFrame({timeSeconds:1,bodies:[],thermal},{...view,cameraEye:[0,0,1000]});
check(psfFrame.opticalPoints.length===1&&psfFrame.opticalPoints[0].radiusPx===3,'unresolved optical PSF stays small and fixed');
const brighter=fx.buildDebrisRenderFrame({timeSeconds:1,bodies:[],thermal:{...thermal,radianceRGB:thermal.radianceRGB.map(v=>v*10)}},{...view,cameraEye:[0,0,1000]});
check(brighter.opticalPoints[0].radiusPx===psfFrame.opticalPoints[0].radiusPx,'brightness cannot enlarge the optical PSF');
console.log(JSON.stringify({status:'passed',checks,radiusKm:m.radiusKm,peakSeconds:m.peakSeconds,coolingSeconds:m.coolingSeconds,numericalRadiatedJ:integral}));
