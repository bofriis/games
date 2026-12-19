/* Independent physical compact-contact fixture. No forced distant collision,
 * position teleport, browser hook, or production-source modification. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const dir=__dirname,html=fs.readFileSync(path.resolve(dir,'../../space-openai-6.0-astra-ultra.html'),'utf8');
const names=['space-astra-nbody-engine-source.js','space-astra-impact-effects-model.js','space-astra-debris-engine-source.js'];
const embedded=process.argv.includes('--embedded'),scriptIds=['nbodyEngineSource','impactEffectsModelSource','debrisEngineSource'];
const sources=names.map((n,i)=>embedded?html.match(new RegExp('<script[^>]*id="'+scriptIds[i]+'"[^>]*>([\\s\\S]*?)<\\/script>'))[1]:fs.readFileSync(path.join(dir,n),'utf8'));
const {simulateNBody,createDebrisWorld,debrisResolveContact,advanceDebrisWorld,debrisInvariants}=new Function(sources.join('\n')+';return {simulateNBody,createDebrisWorld,debrisResolveContact,advanceDebrisWorld,debrisInvariants};')();
const G=6.67430e-20,SOLAR_MASS_KG=1.98847e30,cases=[];let assertions=0;
function check(v,message){assertions++;assert.ok(v,message);}
function near(a,b,relative=1e-12,absolute=1e-6){check(Math.abs(a-b)<=Math.max(absolute,relative*Math.max(Math.abs(a),Math.abs(b))),`${a} != ${b}`);}
const norm=a=>Math.hypot(...a),subtract=(a,b)=>a.map((x,k)=>x-b[k]);
function catalogue(id){
 const line=html.split('\n').find(line=>line.includes('{ id:"'+id+'", name:'));assert.ok(line,'catalogue entry '+id);
 return new Function('SOLAR_MASS_KG','JUPITER_MASS_KG','color','style','return ('+line.trim().replace(/,$/,'')+');')(SOLAR_MASS_KG,1.89813e27,x=>x,(...args)=>args);
}
for(const id of ['pulsar','white-dwarf','stellar-black-hole']){
 const visitor=catalogue(id),earthMass=398600.435507/G;
 // Synthetic isolated approach with a distant Sun as a continued-gravity check.
 // Initial catalogue speed is at this finite separation, not an invented v∞.
 const bodies=[
  {id:'sun',name:'Sun',kind:'star',massKg:SOLAR_MASS_KG,muKm3S2:SOLAR_MASS_KG*G,radiusKm:695700,positionKm:[0,-149597870.7,0],velocityKmS:[0,0,0],parentIndex:-1},
  {id:'earth',name:'Earth',kind:'rocky',massKg:earthMass,muKm3S2:398600.435507,radiusKm:6371.0084,positionKm:[0,0,0],velocityKmS:[0,0,0],parentIndex:0},
  {id:'visitor',name:visitor.name,kind:'compact',massKg:visitor.massKg,muKm3S2:visitor.massKg*G,radiusKm:visitor.radiusKm,positionKm:[1000000,0,0],velocityKmS:[-visitor.speedKmS,0,0],parentIndex:-1}
 ];
 const input={bodies,visitorIndex:-1,targetIndex:-1,durationSeconds:86400,relativeTolerance:1e-10,positionToleranceKm:.001,velocityToleranceKmS:1e-10,frameVelocityToleranceKmS:2e-4,maxWallMs:5000,maxStoredFrames:10000,maxSteps:100000};
 const record={visitor:id,description:'Real three-body finite approach; catalogue compact visitor, Earth, distant Sun; not the exact user ephemeris.',input};cases.push(record);
 try{
  const solved=simulateNBody(input);record.approach={status:solved.status,collision:solved.collision,steps:solved.steps};
  check(solved.status==='contact'&&solved.collision.branch==='actual'&&solved.collision.ids.includes('earth')&&solved.collision.ids.includes('visitor'),'first contact must actually be Earth / visitor');
  const live=bodies.map((b,i)=>({...b,positionKm:Array.from(solved.finalState.slice(i*6,i*6+3)),velocityKmS:Array.from(solved.finalState.slice(i*6+3,i*6+6))}));
  const e=live[1],v=live[2],distance=norm(subtract(e.positionKm,v.positionKm)),speed=norm(subtract(e.velocityKmS,v.velocityKmS));
  near(distance,e.radiusKm+v.radiusKm,1e-10,.001);
  const total=e.massKg+v.massKg,reduced=e.massKg/(1+e.massKg/v.massKg),volumeRadius=Math.cbrt(e.radiusKm**3+v.radiusKm**3);
  const beforeSelf=-.6*G*(e.massKg**2/e.radiusKm+v.massKg**2/v.radiusKm)*1e6;
  const afterVolumeSelf=-.6*G*total**2/volumeRadius*1e6;
  record.contact={timeSeconds:solved.collision.timeSeconds,distanceKm:distance,speedKmS:speed,relativeKineticJ:.5*reduced*speed**2*1e6,oldVolumeRadiusKm:volumeRadius,compactRadiusKm:v.radiusKm,oldSelfBindingChangeJ:afterVolumeSelf-beforeSelf};
  record.seed={bodies:live,collision:{ids:solved.collision.ids},timeSeconds:0,fragmentLimit:24,maxBodies:64};
  const world=createDebrisWorld({...record.seed,collision:null}),before=JSON.stringify(world.bodies),beforeInv=debrisInvariants(world.bodies);
  let event;
  try{event=debrisResolveContact(world,solved.collision.ids);}catch(error){record.failedWithoutMutation=JSON.stringify(world.bodies)===before;throw error;}
  const after=debrisInvariants(world.bodies),survivor=world.bodies.find(b=>b.sourceIds.includes('earth')&&b.sourceIds.includes('visitor'));
  check(world.bodies.length===2&&survivor?.kind==='compact','contact yields one compact survivor plus Sun');
  check(world.bodies.every(b=>b.massKg>0&&b.radiusKm>0&&[...b.positionKm,...b.velocityKmS].every(Number.isFinite)),'survivors must be finite positive bodies');
  near(after.massKg,beforeInv.massKg,3e-15,1);
  check(norm(subtract(after.momentumKgKmS,beforeInv.momentumKgKmS))/Math.max(1,beforeInv.momentumScale)<1e-12,'linear momentum is conserved');
  check(Number.isFinite(event.energy.dissipatedJ)&&event.energy.dissipatedJ>=0,'dissipation is finite and nonnegative');
  const first=structuredClone(world.bodies);let calls=0,events=[];
  while(world.timeSeconds<30-1e-9){
   const step=advanceDebrisWorld(world,{durationSeconds:30-world.timeSeconds,maxWallMs:12});
   check(step.advancedSeconds>0||step.events.length>0,'continued worker makes progress');events.push(...step.events);
   check(++calls<100,'bounded30s continuation');
  }
  check(events.length===0,'no fictitious secondary contact in distant-Sun fixture');
  check(world.bodies.every((b,i)=>norm(subtract(b.positionKm,first[i].positionKm))>0),'both Sun and compact survivor continue moving');
  check(world.bodies.every((b,i)=>norm(subtract(b.velocityKmS,first[i].velocityKmS))>0),'continued gravitational force updates both velocities');
  record.result={passed:true,event,bodyCount:world.bodies.length,timeSeconds:world.timeSeconds,survivorRadiusKm:survivor.radiusKm,continuationCalls:calls};
  console.log('PASS',id,JSON.stringify({...record.contact,survivorRadiusKm:survivor.radiusKm,continuedSeconds:world.timeSeconds}));
 }catch(error){record.result={passed:false,error:error.stack};console.error('FAIL',id,error.message,JSON.stringify(record.contact));}
}
{
 const record={visitor:'halley-onto-pulsar',description:'Already-touching small-absorber arithmetic fixture; formal Newtonian sink bookkeeping, not relativistic accretion physics.'};cases.push(record);
 try{
  // Exact integer masses and rational radii give a BigInt reference independent
  // of floating-point subtraction of enormous before/after binding energies.
  const M=2783858000000000000000000000000n,m=220000000000000n;
  const selfNumerator=-3n*66743n*(((M+m)**2n-M**2n)*11n-20n*m*m),selfDenominator=5n*10n**18n*110n;
  const expectedSelf=Number(selfNumerator)/Number(selfDenominator);
  const expectedInternal=Number(2n*66743n*M*m)/Number(31n*10n**18n);
  const expectedPlacement=expectedSelf+expectedInternal;
  const compact={id:'pulsar',name:'Fast pulsar',kind:'compact',massKg:Number(M),radiusKm:10,positionKm:[0,0,0],velocityKmS:[20,3,-2]};
  const comet={id:'halley',name:'Halley analogue',kind:'rocky',massKg:Number(m),radiusKm:5.5,positionKm:[15.5,0,0],velocityKmS:[-180,3,-2]};
  const world=createDebrisWorld({bodies:[compact,comet],collision:{ids:['pulsar','halley']}}),event=world.initialEvent;
  check(world.bodies.length===1&&world.bodies[0].radiusKm===10,'small absorber leaves one fixed-radius compact sink');
  check(event.energy.signedPotentialChangeJ<0,'small accretion binding change is retained with its correct sign');
  near(event.energy.signedPotentialChangeJ,expectedPlacement,2e-14,1);
  const naiveSelf=-.6*G*1e6*((Number(M)+Number(m))**2/10-Number(M)**2/10-Number(m)**2/5.5);
  check(Math.abs(naiveSelf-expectedSelf)>Math.abs(expectedSelf)*.01,'fixture must expose catastrophic cancellation in naive total subtraction');
  const before=structuredClone(world.bodies[0]),r=advanceDebrisWorld(world,{durationSeconds:30,maxWallMs:12});
  near(world.timeSeconds,30,0,1e-12);check(r.events.length===0,'small absorber continuation invents no collision');
  for(let k=0;k<3;k++)near(world.bodies[0].positionKm[k],before.positionKm[k]+before.velocityKmS[k]*30,1e-12,1e-9);
  record.result={passed:true,expectedSelfJ:expectedSelf,naiveSelfJ:naiveSelf,expectedPlacementJ:expectedPlacement,measuredPlacementJ:event.energy.signedPotentialChangeJ,continuedSeconds:world.timeSeconds};
  console.log('PASS',record.visitor,JSON.stringify(record.result));
 }catch(error){record.result={passed:false,error:error.stack};console.error('FAIL',record.visitor,error.message);}
}
const report={embedded,htmlHash:createHash('sha256').update(html).digest('hex'),sourceHashes:Object.fromEntries(names.map((n,i)=>[n,createHash('sha256').update(sources[i]).digest('hex')])),assertions,passed:cases.filter(c=>c.result.passed).length,total:cases.length,cases};
fs.writeFileSync(path.join(dir,'space-astra-compact-contact-regression'+(embedded?'-embedded':'')+'-report.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify({assertions,passed:report.passed,total:report.total}));if(report.passed<report.total)process.exitCode=1;
