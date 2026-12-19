/* Adaptive continuation checks and small wall-budget throughput measurements. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {simulateNBody}=require('./space-astra-nbody-engine-source.js');
let checks=0;
const check=(value,message)=>{assert.ok(value,message);checks++;};
const norm=v=>Math.hypot(...v),difference=(a,b)=>Array.from(a,(v,i)=>v-b[i]);
const body=(id,mu,p,v,r=.001,parentIndex=-1)=>({id,muKm3S2:mu,positionKm:p,velocityKmS:v,radiusKm:r,parentIndex});
const f=.01/1.01,omega=Math.sqrt(1.01),period=2*Math.PI/omega;
const binary={bodies:[body('a',1,[-f,0,0],[0,-f*omega,0]),body('b',.01,[1-f,0,0],[0,(1-f)*omega,0],.001,0)],durationSeconds:period*10,
 relativeTolerance:1e-10,positionToleranceKm:1e-12,velocityToleranceKmS:1e-12,maxStepSeconds:1,maxWallMs:10000,maxSteps:30000,thinFrames:false};
const whole=simulateNBody(binary);
function sliced(input,limits){
 let elapsed=0,state,reference,nextStep,result,totalSteps=0,totalRejected=0,zeroProgress=0;
 const times=[],counts=[],maximumDrift=Array.from({length:2},()=>({energy:0,momentum:0,angularMomentum:0,barycentreKm:0}));
 const started=performance.now();
 do{
  result=simulateNBody({...input,...limits,durationSeconds:input.durationSeconds-elapsed,
   ...(state?{initialState:state,referenceInvariants:reference,elapsedOffsetSeconds:elapsed,initialStepSeconds:nextStep}:{})});
  if(state)assert.deepStrictEqual(result.initialState,state,'paired slice starts at the exact checkpoint');
  reference ||= result.diagnostics.initialInvariants;
  for(let branch=0;branch<2;branch++)for(const field of Object.keys(maximumDrift[branch]))maximumDrift[branch][field]=Math.max(maximumDrift[branch][field],result.diagnostics.maximumDrift[branch][field]);
  times.push(result.diagnostics.wallMs);counts.push(result.steps);totalSteps+=result.steps;totalRejected+=result.diagnostics.rejectedSteps;
  elapsed+=result.reachedTimeSeconds;state=result.finalState;nextStep=result.nextStepSeconds;
  if(!result.reachedTimeSeconds){zeroProgress++;assert.ok(zeroProgress<20,'must not repeatedly yield without progress');}else zeroProgress=0;
  if(result.status==='contact'||result.status==='step-underflow')break;
  assert.ok(times.length<10000,'bounded slice count');
 }while(elapsed<input.durationSeconds);
 return {result,elapsed,slices:times.length,totalSteps,totalRejected,wallMs:performance.now()-started,times,counts,maximumDrift};
}
const forced=sliced(binary,{maxSteps:17});
check(forced.result.complete&&forced.slices>20,'many adaptive checkpoints finish the requested interval');
check(forced.totalSteps===whole.steps,'carrying next step preserves accepted step count');
check(forced.totalRejected===whole.diagnostics.rejectedSteps,'carrying next step avoids repeated initial-step rejection');
check(norm(difference(forced.result.finalState,whole.finalState))<1e-10,'actual and reference states agree with uninterrupted integration');
check(forced.maximumDrift.every(branch=>branch.energy<1e-8&&branch.barycentreKm<1e-10),'original-reference conservation survives small slices');
const rejected=simulateNBody({...binary,maxSteps:1});
check(rejected.timeSeconds===0&&rejected.status==='step-limit'&&rejected.nextStepSeconds<1,'a rejected first trial returns the reduced adaptive step');
let rejectedNext=rejected,attempts=0;
while(!rejectedNext.timeSeconds&&attempts++<10)rejectedNext=simulateNBody({...binary,maxSteps:1,initialState:rejectedNext.finalState,initialStepSeconds:rejectedNext.nextStepSeconds});
check(rejectedNext.timeSeconds>0,'resuming a rejected trial eventually advances instead of resetting h forever');
const contact=simulateNBody({bodies:[body('a',0,[0,0,0],[0,0,0],1),body('b',0,[-10,0,0],[20,0,0],1)],visitorIndex:1,durationSeconds:1,initialStepSeconds:1});
check(contact.status==='contact'&&contact.nextStepSeconds===null,'physical contact remains terminal');
const contactSlices=sliced({bodies:[body('a',0,[0,0,0],[0,0,0],1),body('b',0,[-10,0,0],[20,0,0],1)],visitorIndex:1,targetIndex:0,durationSeconds:1,initialStepSeconds:.05,maxStepSeconds:.05},{maxSteps:1});
check(contactSlices.result.status==='contact'&&Math.abs(contactSlices.elapsed-.4)<1e-10,'contact after multiple slices retains the correct global event time');
check(Math.abs(contactSlices.result.targetApproach.surfaceGapKm)<1e-8&&contactSlices.result.nextStepSeconds===null,'sliced contact reaches the surface and cannot resume past it');
const input=JSON.parse(fs.readFileSync(path.join(__dirname,'space-astra-nbody-benchmark-input.json'),'utf8'));
Object.assign(input,{durationSeconds:30*86400,relativeTolerance:1e-10,positionToleranceKm:.001,velocityToleranceKmS:1e-10,framePositionToleranceKm:.1,frameVelocityToleranceKmS:2e-4,maxWallMs:30000,maxSteps:450000,maxStoredFrames:84000});
const reference=simulateNBody(input),benchmarks=[];
check(reference.complete,'37-body reference interval completes');
for(const budget of [12,16,20]){
 const run=sliced(input,{maxWallMs:budget,maxStoredFrames:512});
 const ordered=run.times.slice().sort((a,b)=>a-b),positionErrors=[],velocityErrors=[];
 for(let branch=0;branch<2;branch++)for(let body=0;body<input.bodies.length;body++){
  const parent=input.bodies[body].parentIndex,a=(branch*input.bodies.length+body)*6,p=parent>=0?(branch*input.bodies.length+parent)*6:-1;
  const error=[0,1,2,3,4,5].map(k=>run.result.finalState[a+k]-reference.finalState[a+k]-(p>=0?run.result.finalState[p+k]-reference.finalState[p+k]:0));
  positionErrors.push(norm(error.slice(0,3)));velocityErrors.push(norm(error.slice(3)));
 }
 const maxPositionErrorKm=Math.max(...positionErrors),maxVelocityErrorKmS=Math.max(...velocityErrors);
 check(run.result.complete&&run.elapsed===input.durationSeconds,`${budget}ms slices reach full37 endpoint`);
 check(run.totalSteps===reference.steps,`${budget}ms slices preserve full37 adaptive step count`);
 check(maxPositionErrorKm<.001&&maxVelocityErrorKmS<1e-8,`${budget}ms slice endpoints agree with full37 reference`);
 benchmarks.push({budgetMs:budget,slices:run.slices,totalSteps:run.totalSteps,rejectedSteps:run.totalRejected,wallMs:run.wallMs,medianSliceMs:ordered[Math.floor(ordered.length*.5)],p95SliceMs:ordered[Math.floor(ordered.length*.95)],maxSliceMs:Math.max(...ordered),meanStepsPerSlice:run.totalSteps/run.slices,maxPositionErrorKm,maxVelocityErrorKmS,maximumDrift:run.maximumDrift});
}
const report={checks,reference:{days:30,bodyCount:input.bodies.length,steps:reference.steps,wallMs:reference.diagnostics.wallMs},forced:{slices:forced.slices,totalSteps:forced.totalSteps,totalRejected:forced.totalRejected},benchmarks};
fs.writeFileSync(path.join(__dirname,'space-astra-nbody-slices-report.json'),JSON.stringify(report,null,2)+'\n');
console.log(`${checks} small-slice assertions passed`);console.log(JSON.stringify(report));
