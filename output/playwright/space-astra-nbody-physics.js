/* Numerical tests run the exact standalone engine used by the browser worker. */
const assert=require('node:assert/strict');
const {simulateNBody}=require('./space-astra-nbody-engine-source.js');
let checks=0;
function check(value,message){assert.ok(value,message);checks++;}
const norm=v=>Math.hypot(...v),sub=(a,b)=>a.map((v,i)=>v-b[i]);
const body=(id,mu,position,velocity,radius=.001,parentIndex=-1)=>({id,muKm3S2:mu,positionKm:position,velocityKmS:velocity,radiusKm:radius,parentIndex});
const state=(result,index,branch=0)=>Array.from(result.finalState.slice(branch*result.bodyCount*6+index*6,branch*result.bodyCount*6+index*6+6));
const period=2*Math.PI/Math.sqrt(1.01),fraction=.01/1.01;
const binary=[body('a',1,[-fraction,0,0],[0,-fraction*Math.sqrt(1.01),0]),body('b',.01,[1-fraction,0,0],[0,(1-fraction)*Math.sqrt(1.01),0],.001,0)];
const strict={thinFrames:false,relativeTolerance:1e-10,positionToleranceKm:1e-12,velocityToleranceKmS:1e-12,maxStepSeconds:1,maxSteps:30000,maxWallMs:10000};
const two=simulateNBody({...strict,bodies:binary,durationSeconds:period*10});
check(two.complete,'finite-mass binary completes ten periods');
check(norm(sub(state(two,1).slice(0,3),binary[1].positionKm))<5e-7,'ten-period binary position closure');
check(norm(sub(state(two,1).slice(3),binary[1].velocityKmS))<5e-7,'ten-period binary velocity closure');
check(two.diagnostics.maximumDrift[0].energy<1e-8,'binary conserves energy');
check(two.diagnostics.maximumDrift[0].momentum<1e-12,'binary conserves momentum');
check(two.diagnostics.maximumDrift[0].angularMomentum<1e-8,'binary conserves angular momentum');
check(two.diagnostics.maximumDrift[0].barycentreKm<1e-10,'binary barycentre follows inertial motion');
check(two.frameCount===two.diagnostics.acceptedSteps+1,'every accepted step retained for playback');
check(two.frameStates.length===two.frameCount*two.bodyCount*12,'paired flattened state shape');
check(two.frameTimes.every((time,i)=>!i||time>two.frameTimes[i-1]),'all frame times strictly increasing');
// Three mutually gravitating bodies, not a fixed central-force toy.
const omega=Math.sqrt(1/Math.sqrt(3));
const triangle=Array.from({length:3},(_,i)=>{const a=i*2*Math.PI/3;return body('t'+i,1,[Math.cos(a),Math.sin(a),0],[-omega*Math.sin(a),omega*Math.cos(a),0]);});
const three=simulateNBody({...strict,bodies:triangle,durationSeconds:2*Math.PI/omega});
check(three.complete,'three-body solution completes');
for(let i=0;i<3;i++)check(norm(sub(state(three,i).slice(0,3),triangle[i].positionKm))<1e-7,'equilateral three-body analytic closure '+i);
check(three.diagnostics.maximumDrift[0].energy<1e-8,'three-body energy conservation');
check(three.diagnostics.maximumDrift[0].momentum<1e-12,'three-body force balance and momentum');
// Test actual moving-body perturbations against the visitor-free integrated baseline.
function visit(mass){return simulateNBody({...strict,bodies:[body('sun',1,[0,0,0],[0,0,0]),body('planet',1e-5,[1,0,0],[0,1,0],.001,0),body('visitor',mass,[-5,2,.5],[3,0,0])],visitorIndex:2,durationSeconds:1});}
const weak=visit(.001),strong=visit(.01);
for(const result of [weak,strong])for(let i=0;i<2;i++){
 check(norm(sub(state(result,i).slice(0,3),state(result,i,1).slice(0,3)))>1e-8,'Sun and planet both respond before visitor passage');
 check(norm(sub(state(result,i).slice(3),state(result,i,1).slice(3)))>1e-8,'Sun and planet both acquire continuous velocity change');
}
const weakShift=norm(sub(state(weak,1).slice(0,3),state(weak,1,1).slice(0,3)));
const strongShift=norm(sub(state(strong,1).slice(0,3),state(strong,1,1).slice(0,3)));
check(strongShift>weakShift*9&&strongShift<weakShift*11,'response scales with visitor mass in weak regime');
check(norm(sub(state(weak,0,1),state(strong,0,1)))<1e-12,'baseline is independent of visitor mass');
check(norm(sub(state(weak,1,1),state(strong,1,1)))<1e-12,'baseline planets are independently integrated');
// Adaptive convergence against a more accurate run over the same finite-mass dynamics.
const run=tolerance=>simulateNBody({...strict,relativeTolerance:tolerance,positionToleranceKm:tolerance*1e-2,velocityToleranceKmS:tolerance*1e-2,bodies:binary,durationSeconds:period*3});
const coarse=run(1e-5),fine=run(1e-8),reference=run(1e-11);
const coarseError=norm(sub(state(coarse,1),state(reference,1))),fineError=norm(sub(state(fine,1),state(reference,1)));
check(fineError<coarseError/100,'tighter tolerance converges to reference solution');
check(fine.diagnostics.acceptedSteps>coarse.diagnostics.acceptedSteps,'adaptive solver resolves tighter tolerance');
// Contact must not tunnel through a body even when endpoints are outside it.
const fly=(offset,limits={})=>simulateNBody({bodies:[body('target',0,[0,0,0],[0,0,0],.5),body('visitor',0,[-1000,offset,0],[2000,0,0],.5)],visitorIndex:1,durationSeconds:1,initialStepSeconds:1,maxStepSeconds:1,...limits});
const hit=fly(0);
check(hit.status==='contact','high-speed through-crossing is detected');
check(Math.abs(hit.timeSeconds-.4995)<1e-10,'linear first-contact time is accurate');
check(Math.abs(norm(sub(state(hit,1).slice(0,3),state(hit,0).slice(0,3)))-1)<1e-8,'trajectory stops at sum of physical radii');
check(hit.contact.branch==='actual'&&hit.contact.ids.join(',')==='target,visitor','contact identifies bodies and actual branch');
check(fly(1.1).complete,'near miss is not falsely classified as contact');
const tangent=fly(1);
check(tangent.status==='contact'&&Math.abs(tangent.timeSeconds-.5)<1e-7,'grazing contact is detected');
const overlap=simulateNBody({bodies:[body('a',1,[0,0,0],[0,0,0],1),body('b',1,[1,0,0],[0,0,0],1)],durationSeconds:1});
check(overlap.status==='contact'&&overlap.timeSeconds===0,'initial overlap is explicit and stops before force singularity');
// Curved gravitational impact: refine contact timing as tolerances tighten.
function fall(tolerance){return simulateNBody({bodies:[body('star',1,[0,0,0],[0,0,0],.1),body('small',1e-3,[1,0,0],[-.1,.1,0],.01,0)],durationSeconds:2,relativeTolerance:tolerance,positionToleranceKm:tolerance*1e-2,velocityToleranceKmS:tolerance*1e-2,maxStepSeconds:.3,initialStepSeconds:.1});}
const impactCoarse=fall(1e-6),impactFine=fall(1e-9),impactReference=fall(1e-11);
check([impactCoarse,impactFine,impactReference].every(r=>r.status==='contact'),'curved gravitational impacts are located');
check(Math.abs(impactFine.timeSeconds-impactReference.timeSeconds)<1e-7,'curved contact time converges');
check(Math.abs(norm(sub(state(impactFine,1).slice(0,3),state(impactFine,0).slice(0,3)))-.11)<1e-8,'curved impact stops at finite surfaces');
// Explicit budgets and reproducibility; never claim an unfinished horizon completed.
const capped=simulateNBody({...strict,bodies:binary,durationSeconds:100,maxSteps:1});
check(capped.status==='step-limit'&&!capped.complete&&capped.timeSeconds<100,'step budget truncates explicitly');
const stored=simulateNBody({...strict,bodies:binary,durationSeconds:100,maxStoredFrames:3});
check(stored.status==='storage-limit'&&stored.frameCount===3&&!stored.complete,'storage budget truncates explicitly');
const again=visit(.001);
check(norm(sub(Array.from(weak.finalState),Array.from(again.finalState)))===0,'deterministic result with identical input and sufficient budget');
console.log(`${checks} coupled N-body assertions passed`);
console.log(JSON.stringify({twoBodySteps:two.steps,twoBodyEnergyDrift:two.diagnostics.maximumDrift[0].energy,threeBodyEnergyDrift:three.diagnostics.maximumDrift[0].energy,coarseError,fineError,contactTimeError:Math.abs(impactFine.timeSeconds-impactReference.timeSeconds)}));
// Verify thinning independently against every full-resolution accepted state.
const denseInput={...strict,bodies:binary,durationSeconds:period*5,relativeTolerance:1e-10,positionToleranceKm:1e-12,velocityToleranceKmS:1e-12};
const fullFrames=simulateNBody({...denseInput,thinFrames:false});
const thinned=simulateNBody({...denseInput,thinFrames:true,framePositionToleranceKm:1e-5,frameVelocityToleranceKmS:1e-5});
check(thinned.complete&&thinned.steps===fullFrames.steps,'thinning does not alter integration steps or final time');
check(thinned.frameCount<fullFrames.frameCount,'thinning actually reduces storage');
check(norm(sub(Array.from(thinned.finalState),Array.from(fullFrames.finalState)))===0,'thinning does not alter computed physical state');
function auditHermite(full,thin,bodies){
 let interval=0,maxPosition=0,maxVelocity=0;const n=bodies.length,stride=n*12;
 for(let f=0;f<full.frameCount;f++){
  const time=full.frameTimes[f];while(interval+1<thin.frameCount-1&&thin.frameTimes[interval+1]<time)interval++;
  const t0=thin.frameTimes[interval],t1=thin.frameTimes[interval+1],h=t1-t0,u=(time-t0)/h,u2=u*u,u3=u2*u;
  const errorP=new Float64Array(n*3),errorV=new Float64Array(n*3);
  for(let branch=0;branch<2;branch++){
   for(let body=0;body<n;body++)for(let axis=0;axis<3;axis++){
    const i=branch*n*6+body*6+axis,a=interval*stride+i,b=(interval+1)*stride+i,s=thin.frameStates;
    const pos=(2*u3-3*u2+1)*s[a]+(u3-2*u2+u)*h*s[a+3]+(-2*u3+3*u2)*s[b]+(u3-u2)*h*s[b+3];
    const vel=(6*u2-6*u)/h*s[a]+(3*u2-4*u+1)*s[a+3]+(-6*u2+6*u)/h*s[b]+(3*u2-2*u)*s[b+3];
    errorP[body*3+axis]=pos-full.frameStates[f*stride+i];errorV[body*3+axis]=vel-full.frameStates[f*stride+i+3];
   }
   for(let body=0;body<n;body++){
    const p=bodies[body].parentIndex??-1,ep=[],ev=[];
    for(let axis=0;axis<3;axis++){ep.push(errorP[body*3+axis]-(p>=0?errorP[p*3+axis]:0));ev.push(errorV[body*3+axis]-(p>=0?errorV[p*3+axis]:0));}
    maxPosition=Math.max(maxPosition,norm(ep));maxVelocity=Math.max(maxVelocity,norm(ev));
   }
  }
 }
 return {maxPosition,maxVelocity};
}
const reconstruction=auditHermite(fullFrames,thinned,binary);
check(reconstruction.maxPosition<=1e-5*(1+1e-7),'every skipped accepted position obeys Hermite reconstruction tolerance');
check(reconstruction.maxVelocity<=1e-5*(1+1e-7),'every skipped accepted velocity obeys Hermite reconstruction tolerance');
check(thinned.frameTimes.at(-1)===thinned.timeSeconds,'last physical state is always retained');
check(Math.abs(reconstruction.maxPosition-thinned.diagnostics.interpolation.maximumPositionErrorKm)<1e-12,'reported interpolation bound matches independent audit');
const thinHit=fly(0,{thinFrames:true});
check(thinHit.frameTimes.at(-1)===thinHit.contact.timeSeconds,'first contact state retained with thinning');
console.log(`${checks} total coupled N-body assertions passed (including independent Hermite reconstruction)`);
// Continue from an exact paired checkpoint; the reference branch must not be
// replaced by the already-perturbed actual branch at a segment boundary.
const continuationInput={...strict,bodies:[body('sun',1,[0,0,0],[0,0,0]),body('planet',1e-5,[1,0,0],[0,1,0],.001,0),body('visitor',.01,[-5,2,.5],[3,0,0])],visitorIndex:2};
const whole=simulateNBody({...continuationInput,durationSeconds:2});
let continued=null,offset=0,originalInvariants=null;
for(const durationSeconds of [.45,.65,.9]){
 const checkpoint=continued?.finalState.slice();
 const input={...continuationInput,durationSeconds};
 if(checkpoint){input.initialState=checkpoint;input.referenceInvariants=originalInvariants;input.elapsedOffsetSeconds=offset;}
 const segment=simulateNBody(input);
 check(segment.complete,'continuation segment completes');
 check(segment.frameTimes[0]===0&&segment.reachedTimeSeconds===durationSeconds,'continuation times remain local to the segment');
 if(checkpoint){
  check(norm(sub(Array.from(segment.initialState),Array.from(checkpoint)))===0,'checkpoint preserves both branches exactly');
  check(norm(sub(Array.from(input.initialState),Array.from(checkpoint)))===0,'continuation does not mutate caller checkpoint');
 }
 originalInvariants ||= segment.diagnostics.initialInvariants;
 offset+=segment.reachedTimeSeconds;continued=segment;
}
for(let branch=0;branch<2;branch++)for(let i=0;i<3;i++)check(norm(sub(state(whole,i,branch),state(continued,i,branch)))<2e-9,'three-segment state converges with monolithic run, branch '+branch+' body '+i);
check(norm(sub(state(continued,1),state(continued,1,1)))>1e-3,'continued baseline remains distinct from perturbed actual state');
check(continued.diagnostics.maximumDrift[0].barycentreKm<1e-10,'continued moving barycentre uses total elapsed time');
check(continued.diagnostics.elapsedOffsetSeconds===1.1,'diagnostics retain the original-reference elapsed offset');
assert.deepStrictEqual(continued.diagnostics.referenceInvariants,originalInvariants);checks++;
// A deliberately changed checkpoint exposes global drift even in a zero-length
// continuation; resetting diagnostics to the checkpoint would hide this error.
const changedCheckpoint=continued.finalState.slice();changedCheckpoint[0]+=.25;changedCheckpoint[4]+=.01;
const audited=simulateNBody({...continuationInput,durationSeconds:0,initialState:changedCheckpoint,referenceInvariants:originalInvariants,elapsedOffsetSeconds:2});
check(audited.diagnostics.maximumDrift[0].barycentreKm>.2,'global barycentre error is not reset at a segment boundary');
check(audited.diagnostics.maximumDrift[0].momentum>1e-3,'global momentum error is not reset at a segment boundary');
const energyDrift=Math.abs(audited.diagnostics.finalInvariants[0].energy-originalInvariants[0].energy)/originalInvariants[0].energyScale;
check(Math.abs(audited.diagnostics.maximumDrift[0].energy-energyDrift)<1e-14,'global energy residual agrees with direct original-reference calculation');
const contactStart=simulateNBody({bodies:[body('a',0,[0,0,0],[0,0,0],1),body('b',0,[10,0,0],[0,0,0],1),body('visitor',0,[100,0,0],[0,0,0],1)],visitorIndex:2,durationSeconds:0});
const contactCheckpoint=contactStart.finalState.slice();contactCheckpoint[3*6+6]=1;
const referenceContact=simulateNBody({bodies:[body('a',0,[0,0,0],[0,0,0],1),body('b',0,[10,0,0],[0,0,0],1),body('visitor',0,[100,0,0],[0,0,0],1)],visitorIndex:2,durationSeconds:1,initialState:contactCheckpoint});
check(referenceContact.status==='contact'&&referenceContact.contact.branch==='baseline'&&referenceContact.timeSeconds===0,'resumed baseline-only initial contact is detected');
const restartedHit=simulateNBody({bodies:[body('target',0,[0,0,0],[0,0,0],.5),body('visitor',0,[-1000,0,0],[2000,0,0],.5)],visitorIndex:1,durationSeconds:1,initialState:hit.finalState});
check(restartedHit.status==='contact'&&restartedHit.timeSeconds===0,'restart at contact remains terminal without penetration');
let budgetTime=0,budgetState,budgetReference,budgetSegments=0,budgetResult;
while(budgetTime<2&&budgetSegments<100){
 budgetResult=simulateNBody({...continuationInput,durationSeconds:2-budgetTime,maxStoredFrames:12,
  ...(budgetState?{initialState:budgetState,referenceInvariants:budgetReference,elapsedOffsetSeconds:budgetTime}:{})});
 assert.ok(budgetResult.reachedTimeSeconds>0,'budgeted continuation must make progress');
 assert.ok(['storage-limit','completed'].includes(budgetResult.status),'only explicit storage exhaustion is resumed');
 budgetReference ||= budgetResult.diagnostics.initialInvariants;
 budgetTime+=budgetResult.reachedTimeSeconds;budgetState=budgetResult.finalState;budgetSegments++;
}
check(budgetTime===2&&budgetSegments>1&&budgetResult.complete,'positive-progress storage stops can resume through the entire requested interval');
check(norm(sub(Array.from(budgetState),Array.from(whole.finalState)))<1e-8,'resuming storage stops preserves actual and baseline dynamics');
function rejects(action,message){assert.throws(action);checks++;}
rejects(()=>simulateNBody({...continuationInput,durationSeconds:0,initialState:new Float64Array(18)}),'partial branch checkpoint rejected');
const nonfinite=continued.finalState.slice();nonfinite[20]=NaN;
rejects(()=>simulateNBody({...continuationInput,durationSeconds:0,initialState:nonfinite}),'nonfinite checkpoint rejected');
rejects(()=>simulateNBody({...continuationInput,durationSeconds:0,elapsedOffsetSeconds:1}),'offset without original invariant reference rejected');
rejects(()=>simulateNBody({...continuationInput,durationSeconds:0,referenceInvariants:[originalInvariants[0],{...originalInvariants[1],energyScale:0}]}),'invalid conservation reference rejected');
const measuredMiss=simulateNBody({bodies:[body('target',0,[40,0,0],[7,0,0],1),body('visitor',0,[-60,5,0],[207,0,0],1)],visitorIndex:1,targetIndex:0,durationSeconds:1,initialStepSeconds:1,maxStepSeconds:1});
check(measuredMiss.status==='completed'&&Math.abs(measuredMiss.targetApproach.timeSeconds-.5)<1e-10,'closest approach is found inside an accepted step rather than only at stored endpoints');
check(Math.abs(measuredMiss.targetApproach.distanceKm-5)<1e-9&&Math.abs(measuredMiss.targetApproach.surfaceGapKm-3)<1e-9,'target approach measures physical centre distance and surface clearance');
check(Math.abs(measuredMiss.targetApproach.relativeSpeedKmS-200)<1e-9&&Math.abs(measuredMiss.targetApproach.radialSpeedKmS)<1e-7,'closest approach reports actual relative speed and zero radial speed');
const measuredHit=simulateNBody({bodies:[body('target',0,[0,0,0],[0,0,0],1),body('visitor',0,[-10,0,0],[20,0,0],1)],visitorIndex:1,targetIndex:0,durationSeconds:1,initialStepSeconds:1,maxStepSeconds:1});
check(measuredHit.status==='contact'&&Math.abs(measuredHit.targetApproach.timeSeconds-.4)<1e-10&&Math.abs(measuredHit.targetApproach.surfaceGapKm)<1e-8,'target approach stops at first surface contact instead of measuring a buried future periapsis');
const departing=simulateNBody({bodies:[body('target',0,[0,0,0],[0,0,0],1),body('visitor',0,[5,0,0],[2,0,0],1)],visitorIndex:1,targetIndex:0,durationSeconds:1});
check(departing.targetApproach.timeSeconds===0&&departing.targetApproach.distanceKm===5,'outbound-only interval keeps its initial closest approach');
rejects(()=>simulateNBody({...continuationInput,targetIndex:continuationInput.visitorIndex}),'visitor cannot be its own approach target');
console.log(`${checks} total coupled N-body assertions passed (including paired continuation, global conservation and target approach events)`);
module.exports={auditHermite};
