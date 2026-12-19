'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{performance}=require('node:perf_hooks');
const c={performance};vm.createContext(c);for(const file of ['space-astra-nbody-engine-source.js','space-astra-impact-effects-model.js','space-astra-debris-engine-source.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+file,'utf8'),c);
const G=6.6743e-20,muEarth=398600.435507,muMoon=4902.800118,r=384400,speed=Math.sqrt((muEarth+muMoon)/r),f=muMoon/(muEarth+muMoon);
const initial=[{id:'earth',name:'Earth',kind:'rocky',massKg:muEarth/G,radiusKm:6371.0084,positionKm:[-r*f,0,0],velocityKmS:[0,-speed*f,0]},
{id:'moon',name:'Moon',kind:'rocky',massKg:muMoon/G,radiusKm:1737.4,positionKm:[r*(1-f),0,0],velocityKmS:[0,speed*(1-f),0],parentId:'earth'}];
let assertions=0;const check=(value,label)=>{assert.ok(value,label);assertions++;};
const reports=[];
// Non-multiple endpoints keep this focused on budget continuation rather than
// the engine's separate sub-1e-8-second final-remainder underflow guard.
for(const test of [{name:'512-frame storage limit',status:'storage-limit',maxStepSeconds:.1,thinFrames:false,duration:100.037},{name:'4000-attempt step limit',status:'step-limit',maxStepSeconds:.001,thinFrames:true,duration:9.2537}]){
 const world=c.createDebrisWorld({bodies:initial,collision:null,fragmentLimit:0,solver:{maxStepSeconds:test.maxStepSeconds,thinFrames:test.thinFrames}});
 const began=performance.now(),parts=[];
 for(let i=0;i<10&&world.timeSeconds<test.duration-1e-10;i++){
  const result=c.advanceDebrisWorld(world,{durationSeconds:test.duration-world.timeSeconds,maxWallMs:1000});
  check(result.advancedSeconds>0,'Budget yield retains positive physical progress');check(result.events.length===0,'Budget limit is not a physical contact');
  check(result.status==='completed'||result.status===test.status,'Only expected per-call budget status');
  check(Number.isFinite(result.nextStepSeconds)&&result.nextStepSeconds>0,'Suggested adaptive continuation step retained');
  const segment=result.segments[0];
  if(parts.length){const previous=parts[parts.length-1],stride=segment.frameStride,last=(previous.frameTimes.length-1)*stride;
   check(segment.startTimeSeconds===previous.endTimeSeconds,'Canonical time boundary has no jump');
   for(let k=0;k<stride;k++)check(previous.frameStates[last+k]===segment.frameStates[k],'Both branches continue exactly from preceding final state');
  }
  parts.push(segment);
 }
 check(parts.length>=2,'Fixture actually requires resumed integration');check(Math.abs(world.timeSeconds-test.duration)<1e-10,'Repeated resumable calls complete requested duration');
 check(parts[0].steps===(test.status==='storage-limit'?511:4000),'Fixture reaches the intended hard per-call limit');
 const reference=c.simulateNBody({bodies:initial.map((body,i)=>({...body,muKm3S2:body.massKg*G,parentIndex:i===1?0:-1})),visitorIndex:-1,targetIndex:-1,durationSeconds:test.duration,
  maxStepSeconds:test.maxStepSeconds,thinFrames:test.thinFrames,maxStoredFrames:20000,maxSteps:20000,maxWallMs:1000,
  relativeTolerance:1e-10,positionToleranceKm:.001,velocityToleranceKmS:1e-10,framePositionToleranceKm:.05,frameVelocityToleranceKmS:1e-4});
 check(reference.status==='completed','Uninterrupted reference completed');
 let maxPositionKm=0,maxVelocityKmS=0;
 for(let i=0;i<world.bodies.length;i++)for(let k=0;k<3;k++){maxPositionKm=Math.max(maxPositionKm,Math.abs(world.bodies[i].positionKm[k]-reference.finalState[i*6+k]));maxVelocityKmS=Math.max(maxVelocityKmS,Math.abs(world.bodies[i].velocityKmS[k]-reference.finalState[i*6+k+3]));}
 check(maxPositionKm<1e-7&&maxVelocityKmS<1e-10,'Resumed physical solution agrees with uninterrupted reference');
 reports.push({test:test.name,slices:parts.length,firstSteps:parts[0].steps,firstFrames:parts[0].frameTimes.length,reachedSeconds:world.timeSeconds,maxPositionKm,maxVelocityKmS,wallMs:performance.now()-began});
}
console.log(JSON.stringify({status:'passed',assertions,reports}));
