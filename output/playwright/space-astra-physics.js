/* Dependency-free regression checks for the Encounter Lab's physical model. */
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '../../space-openai-6.0-astra-ultra.html'), 'utf8');
const names = ['stumpff','keplerState','centralContactTime','propagateCentralOrbit','hyperbolicTimeFromAnomaly','solveHyperbolicAnomaly','encounterLocalState','encounterMutualState','encounterBodyGM','configureEncounterGeometry','encounterImpulseAt','encounterLineOriginKm','describeOsculatingOrbit','calculateGravityResponses'];
const source = names.map(name => {
 const start = html.indexOf('    function ' + name + '(');
 assert.ok(start > 0, name + ' exists');
 const end = html.indexOf('\n    function ', start + 10);
 return html.slice(start, end);
}).join('\n');
const dot3=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const length3=v=>Math.hypot(...v);
const scale3=(v,k)=>v.map(x=>x*k);
const subtract3=(a,b)=>a.map((v,i)=>v-b[i]);
const add3=(a,b)=>a.map((v,i)=>v+b[i]);
const cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const normalize3=v=>scale3(v,1/length3(v));
const mu=1.3271244004127942e20, au=149597870700;
let target={id:'earth',radiusKm:6371.0084,physicalPositionKm:[149597870.7,0,0]};
let visitor={id:'test',radiusKm:1,massKg:1e12};
const context={Math,Number,console,dot3,length3,scale3,add3,subtract3,cross3,normalize3,copy3:v=>[...v],clamp:(v,min,max)=>Math.max(min,Math.min(max,v)),TAU:Math.PI*2,DEG:Math.PI/180,
 GRAVITATIONAL_CONSTANT:6.67430e-11,SOLAR_GM_M3_S2:mu,ENCOUNTER_BODY_GM:{},PLANETARY_GM_KM3_S2:{earth:398600.435507},BODY_UNITS_PER_KM:.34/6371.0084,
 encounter:{speedKmS:5.9,periapsisRadii:6,inclinationDeg:20,headingDeg:45,path:new Float32Array(96*3)},encounterTarget:()=>target,encounterVisitor:()=>visitor,updateEncounterPosition:()=>{},encounterBodyVelocityMS:()=>[0,0,0]};
vm.createContext(context);vm.runInContext(source,context);
let assertions=0;
const check=(value,message)=>{assert.ok(value,message);assertions++;};
const close=(actual,expected,tolerance,label)=>check(Math.abs(actual-expected)<=Math.max(1,Math.abs(expected))*tolerance,`${label}: ${actual} vs ${expected}`);
const circularSpeed=Math.sqrt(mu/au), period=2*Math.PI*Math.sqrt(au**3/mu);
for(const periods of [.25,.5,1,10,100]){
 const state=context.keplerState([au,0,0],[0,circularSpeed,0],mu,period*periods);
 check(state.valid,`circular ${periods} valid`);
 close(length3(state.positionM),au,1e-9,'circular radius');
 close(length3(state.velocityMS),circularSpeed,1e-9,'circular speed');
 close(state.positionM[0]/au,Math.cos(2*Math.PI*periods),1e-8,'circular x');
 close(state.positionM[1]/au,Math.sin(2*Math.PI*periods),1e-8,'circular y');
}
for(const eccentricity of [0,.2,.8,.99,1,1.000001,1.5,20]){
 const q=au, speed=Math.sqrt(mu*(1+eccentricity)/q);
 const propagated=context.propagateCentralOrbit([q,0,0],[0,speed,0],mu,3652.56,695700e3,128);
 check(propagated.valid,`eccentricity ${eccentricity}: valid`);
 check(propagated.energyError<1e-8,`eccentricity ${eccentricity}: energy conservation ${propagated.energyError}`);
 check(propagated.angularMomentumError<1e-8,`eccentricity ${eccentricity}: angular momentum ${propagated.angularMomentumError}`);
 check(!propagated.collision,`eccentricity ${eccentricity}: no collision`);
}
// An eccentric ellipse whose next perihelion passes through the solar surface.
const a=au, e=.999, apo=a*(1+e), speedApo=Math.sqrt(mu*(1-e)/apo);
const hit=context.propagateCentralOrbit([apo,0,0],[0,speedApo,0],mu,365.256,695700e3,128);
check(hit.valid,'solar collision conic converges');check(hit.collision,'future solar collision detected');
close(length3(hit.positionM),695700e3,1e-7,'future solar collision terminates at surface');
check(hit.contactTimeSeconds>0 && hit.contactTimeSeconds<period/2,'collision on inbound branch');
// Same orbit, short horizon must not claim collision yet.
check(!context.propagateCentralOrbit([apo,0,0],[0,speedApo,0],mu,30,695700e3,64).collision,'short horizon before collision');
// Vary speed, mass and periapsis across comet/stellar ranges.
for(const massKg of [1e9,1e15,1.9e27,1.98847e31]) for(const speedKmS of [1,5.9,1000]) for(const periapsisRadii of [.01,.5,3,10000]){
 visitor={id:'test',radiusKm:massKg>1e30?29.5:1,massKg};
 Object.assign(context.encounter,{speedKmS,periapsisRadii});context.configureEncounterGeometry();
 const c=context.encounter.conic;
 check(c.eccentricity>1,'unbound hyperbola');
 close(c.impactParameterKm**2,c.periapsisKm**2+2*c.muKm3S2*c.periapsisKm/speedKmS**2,1e-12,'focused b');
 for(const time of [c.startTime,c.endTime,0]){
  const st=context.encounterLocalState(time),r=length3(st.positionKm),v2=dot3(st.velocityKmS,st.velocityKmS);
  const en=v2/2-c.muKm3S2/r;
  // Near-parabolic cases cancel large kinetic and potential energies: use their physical scale.
  close(en-speedKmS**2/2,0,Math.max(v2/2,c.muKm3S2/r)*2e-7,'hyperbolic energy');
  close(length3(cross3(st.positionKm,st.velocityKmS)),c.impactParameterKm*speedKmS,2e-7,'hyperbolic angular momentum');
 }
 if(c.collision)close(length3(context.encounterLocalState(c.endTime).positionKm),c.contactDistanceKm,2e-7,'finite surface contact');
 else {
  const kick=length3(context.encounterImpulseAt(target).impulseMS);
  check(kick<=2*speedKmS*1000,'finite-mass recoil bounded by twice relative arrival speed');
 }
}

// Continuous finite-mass recoil: no artificial kick at periapsis.
const vectorClose=(actual,expected,tolerance,label)=>check(length3(subtract3(actual,expected)) <= Math.max(1e-300,length3(expected))*tolerance,`${label}: relative vector error ${length3(subtract3(actual,expected))/Math.max(1e-300,length3(expected))}`);
const earthGM=context.PLANETARY_GM_KM3_S2.earth;
const earthMass=earthGM*1e9/context.GRAVITATIONAL_CONSTANT;
for(const massKg of [1e9,1e15,earthMass,1.9e27]){
 visitor={id:'test',radiusKm:1,massKg};
 Object.assign(context.encounter,{speedKmS:20,periapsisRadii:20});context.configureEncounterGeometry();
 const c=context.encounter.conic, duration=c.endTime-c.startTime;
 const initial=context.encounterLocalState(c.startTime);
 const visitorGM=context.GRAVITATIONAL_CONSTANT*massKg/1e9;
 const start=context.encounterMutualState(c.startTime);
 check(length3(start.targetOffsetKm)===0,'target starts at its freely drifting baseline');
 check(length3(start.targetDeltaVelocityKmS)===0,'target starts with zero added velocity');
 close(start.massFraction,visitorGM/(visitorGM+earthGM),1e-14,'correct visitor mass fraction');
 let previousInboundAcceleration=0;
 for(const fraction of [0,.1,.25,.5,.75,1]){
  const seconds=c.startTime+duration*fraction;
  const m=context.encounterMutualState(seconds),r=length3(m.relativePositionKm);
  const acceleration=length3(m.targetAccelerationKmS2);
  vectorClose(subtract3(m.visitorOffsetKm,m.targetOffsetKm),m.relativePositionKm,1e-12,'visitor-target separation is exact relative orbit');
  vectorClose(m.targetAccelerationKmS2,scale3(normalize3(m.relativePositionKm),visitorGM/r**2),1e-12,'target force points toward visitor and obeys inverse square');
  vectorClose(m.visitorAccelerationKmS2,scale3(normalize3(m.relativePositionKm),-earthGM/r**2),1e-12,'visitor force points toward target');
  const forceScale=earthGM*acceleration;
  check(length3(add3(scale3(m.targetAccelerationKmS2,earthGM),scale3(m.visitorAccelerationKmS2,visitorGM)))<forceScale*1e-12,'mutual forces balance');
  const momentumScale=earthGM*length3(m.targetDeltaVelocityKmS);
  check(length3(add3(scale3(m.targetDeltaVelocityKmS,earthGM),scale3(m.visitorDeltaVelocityKmS,visitorGM)))<=Math.max(1e-300,momentumScale)*1e-12,'total momentum is conserved');
  if(fraction<=.5){check(acceleration>=previousInboundAcceleration*(1-1e-12),'attraction strengthens continuously during inbound leg');previousInboundAcceleration=acceleration;}
  if(fraction>0&&fraction<.5){
   check(length3(m.targetOffsetKm)>0,'target is displaced before periapsis');
   check(length3(m.targetDeltaVelocityKmS)>0,'target already has velocity recoil before periapsis');
  }
  if(fraction>0&&fraction<1){
   const dt=duration*1e-5;
   const before=context.encounterMutualState(seconds-dt),after=context.encounterMutualState(seconds+dt);
   const numericalVelocity=scale3(subtract3(after.targetOffsetKm,before.targetOffsetKm),1/(2*dt));
   const numericalAcceleration=scale3(subtract3(after.targetDeltaVelocityKmS,before.targetDeltaVelocityKmS),1/(2*dt));
   vectorClose(numericalVelocity,m.targetDeltaVelocityKmS,2e-6,'offset derivative equals continuous target velocity');
   vectorClose(numericalAcceleration,m.targetAccelerationKmS2,2e-6,'velocity derivative equals Newtonian target acceleration');
  }
 }
 const exit=context.encounterMutualState(c.endTime);
 const asymptoticRecoil=length3(context.encounterImpulseAt(target).impulseMS)/1000;
 check(Math.abs(length3(exit.targetDeltaVelocityKmS)-asymptoticRecoil)>asymptoticRecoil*1e-6,'finite-exit recoil is distinguished from asymptotic recoil');
 vectorClose(exit.targetDeltaVelocityKmS,scale3(subtract3(context.encounterLocalState(c.endTime).velocityKmS,initial.velocityKmS),-exit.massFraction),1e-13,'exit recoil matches actual finite relative-velocity change');
 check(length3(exit.targetDeltaVelocityKmS)>0,'finite-exit recoil is nonzero');
}
// Zero and tiny visitor mass are stable, and first-contact bounds are preserved.
visitor={id:'test',radiusKm:1,massKg:0};Object.assign(context.encounter,{speedKmS:20,periapsisRadii:20});context.configureEncounterGeometry();
const zero=context.encounterMutualState(0);
check(length3(zero.targetOffsetKm)===0&&length3(zero.targetDeltaVelocityKmS)===0&&length3(zero.targetAccelerationKmS2)===0,'zero visitor mass leaves target unchanged');
visitor={id:'test',radiusKm:1,massKg:1e15};Object.assign(context.encounter,{periapsisRadii:.5});context.configureEncounterGeometry();
const contact=context.encounterMutualState(context.encounter.conic.endTime);
const afterContact=context.encounterMutualState(context.encounter.conic.endTime+1e6);
close(length3(contact.relativePositionKm),target.radiusKm+visitor.radiusKm,1e-10,'mutual integration stops at physical first contact');
vectorClose(afterContact.visitorOffsetKm,contact.visitorOffsetKm,1e-14,'visitor cannot penetrate target after contact');
vectorClose(afterContact.targetOffsetKm,contact.targetOffsetKm,1e-14,'target recoil holds at contact without invented aftermath');
check(contact.elapsedSeconds>0&&length3(contact.targetOffsetKm)>0,'target has already moved when first contact occurs');

// Projection must start from the computed finite-exit displacement, not jump back.
const earth={id:'earth',radiusKm:6371.0084,physicalPositionKm:[au/1000,0,0],periodDays:365.256};
const sun={id:'sun',radiusKm:695700,physicalPositionKm:[0,0,0]};
target=earth;visitor={id:'test',radiusKm:1,massKg:1e15};
Object.assign(context,{
 state:{simDay:0},lastSimulatedDay:0,bodyById:new Map([['earth',earth],['sun',sun]]),
 SYSTEM_RESPONSE_PLANETS:[earth],RESPONSE_PATH_SAMPLES:32,LIGHT_SPEED_M_S:299792458,
 primaryPhysicalPositionAtDay:body=>body.physicalPositionKm,
 primaryVelocityMS:body=>body.id==='sun'?[0,0,0]:[0,0,circularSpeed],
 trajectoryKilometres:samples=>samples?samples.map(p=>scale3(p,.001)):[],
 gravityResponseKey:()=>`test:${target.id}`
});
Object.assign(context.encounter,{targetId:'earth',speedKmS:20,periapsisRadii:20,horizonDays:30});
context.configureEncounterGeometry();
const finiteExit=context.encounterMutualState(context.encounter.conic.endTime);
const response=context.calculateGravityResponses()[0];
check(response.perturbedTrackKm.length>1,'finite-exit target projection exists');
vectorClose(response.initialOffsetKm,finiteExit.targetOffsetKm,1e-14,'projection stores exact finite-exit target offset');
vectorClose(response.perturbedTrackKm[0],add3(response.baselineTrackKm[0],finiteExit.targetOffsetKm),1e-14,'projection initial position is continuous with flyby exit');
vectorClose(response.relativeImpulseMS,subtract3(scale3(finiteExit.targetDeltaVelocityKmS,1000),context.encounter.sunImpulseMS),1e-12,'projection uses finite target velocity with stated Sun frame correction');
check(response.responseInitialState==='finite passage exit','finite-exit projection is identified');

// Strong residual visitor gravity cannot be dropped at the finite display boundary.
visitor={id:'test',radiusKm:69911,massKg:1.9e27};
Object.assign(context.encounter,{targetId:'earth',speedKmS:1,periapsisRadii:25});
context.configureEncounterGeometry();
const strong=context.encounter.conic, strongExit=context.encounterMutualState(strong.endTime);
close(strong.exitFocusingRatio,2*strong.muKm3S2/(length3(strongExit.relativePositionKm)*strong.speedInfinityKmS**2),1e-12,'exit focusing diagnostic matches actual exit radius');
check(strong.exitFocusingRatio>.1,'slow massive visitor retains significant gravity at exit');
const withheld=context.calculateGravityResponses();
check(withheld.every(r=>r.deltaVMS===null&&r.shiftKm===null&&r.perturbedTrackKm.length===0),'all false post-exit projections withheld');
check(withheld.every(r=>r.orbitLabel==='Visitor gravity remains significant at exit'),'withheld result explains residual gravity');
check(context.encounter.sunEncounter.unavailable===true,'unavailable marker reaches UI gate');
check(length3(context.encounterMutualState(strong.startTime*.5).targetOffsetKm)>0,'local continuous attraction remains available when aftermath is withheld');
// Sun-target encounters subtract the actual finite Sun recoil and displacement.
target=sun;visitor={id:'test',radiusKm:7000,massKg:.6*1.98847e30};
Object.assign(context.encounter,{targetId:'sun',speedKmS:70,periapsisRadii:1000});
context.configureEncounterGeometry();
const sunExit=context.encounterMutualState(context.encounter.conic.endTime);
const solarResponse=context.calculateGravityResponses()[0];
check(context.encounter.conic.exitFocusingRatio<.1,'distant stellar example clears residual focusing gate');
check(solarResponse.perturbedTrackKm.length>1,'eligible Sun-target projection exists');
vectorClose(context.encounter.sunImpulseMS,scale3(sunExit.targetDeltaVelocityKmS,1000),1e-12,'Sun frame uses finite mutual recoil');
vectorClose(solarResponse.initialOffsetKm,scale3(sunExit.targetOffsetKm,-1),1e-12,'Sun displacement removed in heliocentric initial position');
vectorClose(solarResponse.perturbedTrackKm[0],add3(earth.physicalPositionKm,solarResponse.initialOffsetKm),1e-12,'Sun-selected projection starts in corrected heliocentric frame');
console.log(`${assertions} physics assertions passed`);
