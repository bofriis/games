'use strict';
// Read-only compact-contact regression audit. Production module remains unchanged.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(__dirname+'/space-astra-debris-engine-source.js','utf8');
const model=fs.readFileSync(__dirname+'/space-astra-impact-effects-model.js','utf8');
const G=6.67430e-20,S=1.98847e30,C=299792.458;
function context(){const c={};vm.createContext(c);vm.runInContext(model,c);vm.runInContext(source,c);return c;}
const actual=context(),reports=[];let assertions=0;
function check(condition,label){assert.ok(condition,label);assertions++;}
for(const spec of [{id:'pulsar',massKg:1.4*S,radiusKm:10,vinf:200},{id:'magnetar',massKg:1.4*S,radiusKm:10,vinf:300},{id:'white-dwarf',massKg:.6*S,radiusKm:7000,vinf:70},{id:'stellar-black-hole',massKg:10*S,radiusKm:29.5,vinf:100}]){
 const earth={id:'earth',name:'Earth',kind:'rocky',massKg:5.9722e24,radiusKm:6371.0084,positionKm:[1.5e8,0,0],velocityKmS:[0,30,0]};
 const separation=earth.radiusKm+spec.radiusKm,contactSpeed=Math.sqrt(spec.vinf**2+2*G*(spec.massKg+earth.massKg)/separation);
 const compact={id:'visitor',name:spec.id,kind:'compact',massKg:spec.massKg,radiusKm:spec.radiusKm,positionKm:[1.5e8+separation,0,0],velocityKmS:[-contactSpeed,30,0]};
 const input={bodies:[earth,compact],collision:{ids:['earth','visitor']}};
 const w=actual.createDebrisWorld(input),remnant=w.bodies[0],event=w.initialEvent;
 check(remnant.radiusKm===spec.radiusKm,'Compact remnant does not inflate with rocky volume');
 check(remnant.massKg===earth.massKg+compact.massKg,'All incoming mass retained');
 check(w.bodies.length===1&&event.fragmentIds.length===0,'No unsupported rocky compact-body fragments');
 check(w.snapshot.bookkeeping.momentumRelativeError<2e-15,'Linear momentum conserved');
 check(event.bookkeeping.centreOfMassPositionErrorKm<1e-7,'Barycentre retained');
 check(Number.isFinite(event.energy.dissipatedJ)&&event.energy.dissipatedJ>0,'Formal Newtonian unresolved energy remains finite and positive');
 check(!w.bodies.some(b=>b.id==='earth')&&remnant.id==='visitor','Compact survivor retained, consumed target absent');
 const oldR=Math.cbrt(earth.radiusKm**3+compact.radiusKm**3),m=earth.massKg,M=compact.massKg;
 const oldCost=-.6*G*(M+m)**2/oldR*1e6+.6*G*(M*M/compact.radiusKm+m*m/earth.radiusKm)*1e6+G*M*m/separation*1e6;
 check(oldCost>event.energy.centreOfMassJ*100,'Old volume-addition rule would exceed the collision energy');
 const exactFixedRadiusDelta=-.6*G*((2*M*m+m*m)/compact.radiusKm-m*m/earth.radiusKm)*1e6+G*M*m/separation*1e6;
 check(Math.abs((event.energy.signedPotentialChangeJ-exactFixedRadiusDelta)/exactFixedRadiusDelta)<1e-8,'Formal energy matches cancellation-resistant analytic delta for Earth mass');
 const moved=JSON.parse(JSON.stringify(input));for(const b of moved.bodies){b.positionKm=b.positionKm.map((x,k)=>x+[1e6,-3e6,2e6][k]);b.velocityKmS=b.velocityKmS.map((x,k)=>x+[30,-20,15][k]);}
 const wm=actual.createDebrisWorld(moved);
 check(wm.bodies[0].radiusKm===remnant.radiusKm&&Math.abs(wm.initialEvent.energy.dissipatedJ/event.energy.dissipatedJ-1)<1e-14,'Decision and local energy invariant under frame shift/boost');
 reports.push({id:spec.id,massRatio:m/M,contactSpeedKmS:contactSpeed,compactness:2*G*M/(spec.radiusKm*C*C),oldRadiusKm:oldR,oldCoalescenceWorkJ:oldCost,collisionEnergyJ:event.energy.centreOfMassJ,survivorRadiusKm:remnant.radiusKm,formalUnresolvedEnergyJ:event.energy.dissipatedJ});
}
 console.log(JSON.stringify({status:'passed',assertions,productionMutated:false,policy:'Fixed absorber radius, explicitly unresolved small-mass accretion',reports},null,2));
