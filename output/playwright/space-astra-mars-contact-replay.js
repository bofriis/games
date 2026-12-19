/* Close gravitational contact across live forward/replay wall-time slices. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {simulateNBody}=require('./space-astra-nbody-engine-source.js');
const input=JSON.parse(fs.readFileSync(path.join(__dirname,'space-astra-mars-strike-30d-grazing-0.9-input-planned.json'),'utf8'));
Object.assign(input,{relativeTolerance:1e-10,positionToleranceKm:.001,velocityToleranceKmS:1e-10,frameVelocityToleranceKmS:2e-4,maxSteps:450000,maxStoredFrames:84000,maxWallMs:30000});
let checks=0;const check=(value,message)=>{assert.ok(value,message);checks++;};
function run(budget){
 let time=0,state,reference,nextStep,result,slices=0,steps=0,zeroProgress=0;
 const wall=performance.now(),sliceTimes=[];
 do{
  const duration=budget?Math.min(input.durationSeconds-time,input.durationSeconds/320,(Math.floor(time/(90*86400)+1e-12)+1)*90*86400-time):input.durationSeconds;
  result=simulateNBody({...input,durationSeconds:duration,...(budget?{maxWallMs:budget,maxStoredFrames:512}:{}),...(state?{initialState:state,referenceInvariants:reference,elapsedOffsetSeconds:time,initialStepSeconds:nextStep}:{})});
  if(state)assert.deepEqual(result.initialState,state,'exact paired checkpoint is resumed');
  reference ||= result.diagnostics.initialInvariants;
  time+=result.reachedTimeSeconds;state=result.finalState;nextStep=result.nextStepSeconds;slices++;steps+=result.steps;sliceTimes.push(result.diagnostics.wallMs);
  if(!result.reachedTimeSeconds)assert.ok(++zeroProgress<10,'repeated zero-progress slice');else zeroProgress=0;
  if(result.status==='contact'||result.status==='step-underflow')break;
  assert.ok(slices<10000,'bounded slice count');
 }while(time<input.durationSeconds);
 check(result.status==='contact','the full37 solve detects contact');
 check(result.collision.ids.includes('mars')&&result.collision.ids.includes(input.bodies[input.visitorIndex].id),'first contact remains Mars and visitor');
 const [a,b]=result.collision.pair.map(i=>i*6),distance=Math.hypot(...[0,1,2].map(k=>state[a+k]-state[b+k]));
 check(Math.abs(distance-result.collision.contactDistanceKm)<1e-5,'first contact lies on the physical surface');
 return {budgetMs:budget,timeSeconds:time,slices,steps,wallMs:performance.now()-wall,collision:result.collision,surfaceGapKm:distance-result.collision.contactDistanceKm,maxSliceMs:Math.max(...sliceTimes),finalState:Array.from(state)};
}
const whole=run(null),forward=run(16),replay=run(12);
check(Math.abs(forward.timeSeconds-whole.timeSeconds)<1e-4,'live slice contact time agrees with uninterrupted integration');
check(Math.abs(replay.timeSeconds-forward.timeSeconds)<1e-4,'cold replay contact stays within adapter 1e-4 second guard');
check(forward.slices>10&&replay.slices>10,'both runs exercise repeated adaptive slice continuation');
const stateDifference=Math.max(...forward.finalState.map((v,i)=>Math.abs(v-replay.finalState[i])));
const report={checks,bodyCount:input.bodies.length,durationSeconds:input.durationSeconds,checkpoint:'T−30 days; horizon is shorter than the 90-day sparse checkpoint spacing',forwardVsWholeSeconds:forward.timeSeconds-whole.timeSeconds,replayVsForwardSeconds:replay.timeSeconds-forward.timeSeconds,maxAbsolutePairedStateDifference:stateDifference,runs:[whole,forward,replay].map(({finalState,...r})=>r)};
fs.writeFileSync(path.join(__dirname,'space-astra-mars-contact-replay-report.json'),JSON.stringify(report,null,2)+'\n');
console.log(`${checks} Mars contact replay assertions passed`);console.log(JSON.stringify(report));
