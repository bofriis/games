/* Deterministic adapter-only tests: virtual clock, worker and linear state data.
 * No browser, GPU, or numerical integration is used by this suite. */
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path'),crypto=require('node:crypto');
const source=fs.readFileSync(path.join(__dirname,'space-astra-stream-adapter-source.js'),'utf8');
const trailSource=fs.readFileSync(path.join(__dirname,'space-astra-trail-source.js'),'utf8');
const DAY=86400,HISTORY=90*DAY;
let checks=0;const outcomes=[];
function check(value,message){assert.ok(value,message);checks++;}
function test(name,action){try{action();outcomes.push({name,passed:true});}catch(error){outcomes.push({name,passed:false,error:error.stack});}}
function harness(duration=10000){
 let now=0;const posts=[],errors=[],events={};
 const c={console,state:{paceMultiplier:1},performance:{now:()=>now},document:{hidden:false,addEventListener:(name,fn)=>events[name]=fn},clamp:(x,a,b)=>Math.max(a,Math.min(b,x)),updateEncounterUI:()=>{},
  encounter:{input:{durationSeconds:duration,bodies:[{id:'planet'},{id:'visitor'}]},currentTimeSeconds:0,progress:0,phase:'computing',computing:false,error:'',simulation:null,workerSteps:0,paths:[]}};
 c.encounter.worker={postMessage:input=>posts.push(structuredClone(input))};
 c.updateEncounterPosition=()=>{const s=c.encounter.stream;if(s?.active)c.display={actual:c.nbodyStreamPathPoint(s.active,c.encounter.currentTimeSeconds,0,0),baseline:c.nbodyStreamPathPoint(s.active,c.encounter.currentTimeSeconds,0,1)};};
 vm.createContext(c);vm.runInContext(trailSource+'\n'+source,c);
 const fail=message=>{errors.push(message);c.encounter.error=message;c.encounter.stream.playing=false;};
 c.nbodyStartStream(fail);
 function state(time){const s=new Float64Array(24);for(let branch=0;branch<2;branch++)for(let body=0;body<2;body++){
  const i=branch*12+body*6,v=1+branch+body;s[i]=body*100+v*time;s[i+1]=body*3;s[i+3]=v;
 }return s;}
 function climate(time){return new Float64Array([288.15+time/DAY*.1,288.15+time/DAY*.01]);}
 function deliver(options={}){
  const job=c.encounter.stream.job;assert.ok(job,'a dispatched worker job is required');
  now+=options.wallMs??16;
  const available=job.endSeconds-job.startSeconds,reached=Math.min(available,options.advance??available),end=job.startSeconds+reached;
  const status=options.status??(reached>=available?'completed':'time-limit');
  const initialState=state(job.startSeconds),finalState=state(end),frameStates=new Float64Array(48);frameStates.set(initialState);frameStates.set(finalState,24);
  const initialClimate=climate(job.startSeconds),finalClimate=climate(end),frameTemperatures=new Float64Array(4);
  frameTemperatures.set(initialClimate);frameTemperatures.set(finalClimate,2);
  const zero={energy:0,momentum:0,angularMomentum:0,barycentreKm:0};
  const collision=status==='contact'?{timeSeconds:reached,branch:'actual',ids:['planet','visitor'],pair:[0,1],contactDistanceKm:2}:null;
  const result={status,complete:status==='completed',steps:1,reachedTimeSeconds:reached,timeSeconds:reached,requestedDurationSeconds:available,
   frameTimes:new Float64Array([0,reached]),frameStates,frameCount:2,initialState,finalState,nextStepSeconds:collision?null:.25,collision,contact:collision,targetApproach:null,
   climate:{initialState:initialClimate,finalState:finalClimate,frameTemperatures},
   diagnostics:{initialInvariants:[{},{}],finalInvariants:[{},{}],maximumDrift:[{...zero},{...zero}],acceptedSteps:1,rejectedSteps:0,forceEvaluations:7,maxAcceptedScaledError:.1,
    interpolation:{maximumPositionErrorKm:0,maximumVelocityErrorKmS:0,checkedStates:0,retainedFrames:2,skippedAcceptedSteps:0},wallMs:16,storedBytes:400}};
  c.nbodyStreamMessage({type:'result',jobId:job.id,result});return {job,result,end};
 }
 const tick=seconds=>{now+=seconds*1000;c.nbodyStreamAdvance(seconds);};
 const hidden=value=>{c.document.hidden=value;events.visibilitychange?.();};
 return {c,posts,errors,state,climate,deliver,tick,hidden,now:()=>now};
}
function thermalAt(h,value,time,message){const expected=h.climate(time);check(value?.length===2&&expected.every((v,i)=>Math.abs(value[i]-v)<1e-12),message);}
test('small scheduling contract',()=>{
 const h=harness(3200),p=h.posts[0];
 check(p.maxWallMs===16&&p.maxStoredFrames===512,'worker uses16ms and bounded512-frame slices');
 check(p.durationSeconds<=3200/320,'physical job duration is capped at total/320');
 h.deliver({advance:2});const next=h.posts.at(-1);
 check(next.initialStepSeconds===.25,'adapted timestep is carried into the next job');
 check(next.initialState.length===24&&next.elapsedOffsetSeconds===2,'both physical branches and original elapsed time are carried');
});
test('pace selection changes displayed approach motion',()=>{
 const results=[];
 for(const pace of [.25,1,4]){
  const h=harness(320000);h.c.state.paceMultiplier=pace;
  h.deliver({advance:500});
  for(let n=0;n<300;n++){
   h.tick(1/60);
   if(h.c.encounter.stream.job)h.deliver({advance:500,wallMs:0});
  }
  check(!h.errors.length,'pace change keeps worker/cache contract');results.push(h.c.encounter.currentTimeSeconds);
 }
 check(results[1]>results[0]*2&&results[2]>results[1]*2,'Slow, Normal and Fast advance measurably different distances');
});
test('jitter and prolonged worker stall',()=>{
 const h=harness(10000);h.deliver({advance:5});let previous=0,maxJump=0;
 for(let i=0;i<650;i++){
  h.tick(.016);const t=h.c.encounter.currentTimeSeconds,loaded=h.c.nbodyStreamLoadedEnd();
  assert.ok(t>=previous-1e-12&&t<=loaded+1e-9,'clock remains monotone and inside contiguous loaded data');
  maxJump=Math.max(maxJump,t-previous);previous=t;
  if(h.c.encounter.stream.job&&!(i>=170&&i<350)&&i%(i%7+2)===0)h.deliver({advance:5,wallMs:0});
 }
 check(previous>0&&!h.errors.length,'playback advances and recovers after worker jitter/stall');
 check(Number.isFinite(maxJump)&&h.c.encounter.stream.cache.size<=10,'buffer remains bounded throughout jitter');
});
test('pause drains at most an already dispatched job',()=>{
 const h=harness();h.deliver({advance:4});h.c.encounter.stream.playing=false;
 const time=h.c.encounter.currentTimeSeconds,posts=h.posts.length;
 if(h.c.encounter.stream.job)h.deliver({advance:4});
 for(let i=0;i<100;i++)h.tick(.016);
 check(h.posts.length===posts,'paused playback schedules no new forward computation');
 check(h.c.encounter.currentTimeSeconds===time,'paused clock is fixed');
});
test('hidden first result bootstraps safely',()=>{
 const h=harness();h.hidden(true);h.deliver({advance:5,wallMs:60000});
 check(h.c.encounter.stream.productionRate>0,'a hidden first result establishes a usable production estimate');
 const rate=h.c.encounter.stream.productionRate;h.hidden(false);
 for(let i=0;i<30;i++)h.tick(.016);
 check(h.c.encounter.currentTimeSeconds>0,'visibility restoration does not permanently freeze playback');
 check(rate>100,'hidden suspension is excluded from physics throughput estimate');
});
test('contiguous loaded frontier excludes gaps',()=>{
 const h=harness();h.deliver({advance:5});const s=h.c.encounter.stream;
 s.cache.set(99,{startSeconds:20,endSeconds:30,frameTimes:new Float64Array([20,30]),frameStates:new Float64Array(48),finalState:h.state(30)});
 check(h.c.nbodyStreamLoadedEnd()===5,'a later cached page cannot bridge unloaded history');
 h.tick(1);
 check(h.c.encounter.currentTimeSeconds<=5,'clock cannot jump across an unloaded interval');
});
test('terminal contact neither accelerates nor overshoots',()=>{
 const h=harness(10000);h.deliver({advance:10,status:'contact'});const s=h.c.encounter.stream;
 s.playing=true;s.playbackRate=1;s.productionRate=1000;h.c.nbodyStreamActivate(s.active,9.9,false);
 h.tick(.05);
 check(s.playbackRate<=1+1e-12,'terminal status does not accelerate playback');
 h.tick(1);
 check(h.c.encounter.currentTimeSeconds===10&&h.c.encounter.phase==='limited','contact endpoint is reached exactly and remains terminal');
 check(!s.playing&&!s.job,'terminal contact schedules no future computation');
});
test('terminal first slice can play from rest',()=>{
 const h=harness(100);h.deliver({advance:.1,status:'contact'});
 for(let i=0;i<100;i++)h.tick(.016);
 check(h.c.encounter.currentTimeSeconds===.1&&!h.c.encounter.stream.playing,'an initial terminal result does not freeze at zero speed');
});
test('contact exactly at requested end stays a contact outcome',()=>{
 const h=harness(320),s=h.c.encounter.stream;
 while(s.frontier<319){if(!s.job)h.c.nbodyStreamSchedule();h.deliver();h.c.nbodyStreamActivate(h.c.nbodyStreamCached(s.frontier),s.frontier,false);h.c.nbodyStreamSchedule();}
 h.deliver({status:'contact'});
 check(h.c.encounter.simulation.status==='contact'&&!h.c.encounter.simulation.complete,'a first contact at total duration is not relabelled as ordinary completion');
});
test('cache-count backpressure preserves unread pages',()=>{
 const h=harness(10000),s=h.c.encounter.stream;
 while(s.job&&s.cache.size<12){s.playbackRate=1e9;h.deliver({advance:1});}
 check(s.cache.size===10&&!s.job,'producer stops at10 cached pages');
 check([...s.cache.values()].every(chunk=>chunk.endSeconds>0)&&!h.errors.length,'unread pages are retained without exceeding hard budget');
 const before=h.posts.length;h.c.nbodyStreamSchedule();check(h.posts.length===before,'full cache remains under backpressure');
});
function completedHistory(){
 const h=harness(360*DAY),s=h.c.encounter.stream;let count=0;
 while(!s.finished&&count++<1000){if(!s.job)h.c.nbodyStreamSchedule();h.deliver();const chunk=h.c.nbodyStreamCached(s.frontier);h.c.nbodyStreamActivate(chunk,s.frontier,false);h.c.nbodyStreamSchedule();}
 assert.ok(s.finished,'synthetic history finishes');return h;
}
test('sparse90-day checkpoints and bounded paths',()=>{
 const h=completedHistory(),s=h.c.encounter.stream;
 check(s.segments.length===4,'360-day history has four90-day checkpoints, not one checkpoint per slice');
 check(s.segments.every((item,i)=>item.startSeconds===i*HISTORY&&item.endSeconds===(i+1)*HISTORY),'history checkpoint intervals are contiguous exact90-day spans');
 check(h.c.encounter.paths[0].times.length<=481,'global sparse paths remain bounded');
 check(s.cache.size<=2&&h.c.nbodyStreamDiagnostics().checkpointBytes<=5*24*8,'completed history retains only bounded dense and sparse checkpoint state');
});
test('cold seek, exact branch replay and stable frontier',()=>{
 const h=completedHistory(),s=h.c.encounter.stream,frontier=s.frontier,steps=s.steps,pathCount=h.c.encounter.paths[0].times.length;
 h.c.nbodyStreamSeek(45*DAY,false);let calls=0;
 while(s.pendingSeek!==null&&calls++<100){check(s.job?.kind==='seek','cold reconstruction uses seek jobs');h.deliver();}
 check(s.pendingSeek===null&&h.c.encounter.currentTimeSeconds===45*DAY,'cold seek loads and pauses at the exact requested time');
 check(Math.abs(h.c.display.actual[0]-45*DAY)<1e-6&&Math.abs(h.c.display.baseline[0]-90*DAY)<1e-6,'reconstructed actual and baseline positions retain independent branches');
 check(s.frontier===frontier&&s.steps===steps&&h.c.encounter.paths[0].times.length===pathCount,'history reconstruction does not advance global physics/trails');
 check(!s.job&&!s.playing,'paused seek stops computation once the requested state is loaded');
 s.playing=true;s.playbackRate=1e9;h.c.nbodyStreamSchedule();
 check(s.job?.kind==='replay','resuming a past state recomputes from cached historical final state');
 const before=s.frontier;h.deliver();check(s.frontier===before,'replay does not overwrite the future checkpoint frontier');
});
test('rapid seek supersedes stale reconstruction',()=>{
 const h=completedHistory(),s=h.c.encounter.stream;
 h.c.nbodyStreamSeek(45*DAY,false);const old=s.job.id;h.c.nbodyStreamSeek(200*DAY,false);
 h.deliver();check(s.job?.id!==old&&s.job?.targetSeconds===200*DAY,'stale seek result schedules the latest requested target');
 thermalAt(h,h.posts.at(-1).climateInitialState,180*DAY,'superseded seek temperature is discarded in favour of the latest target checkpoint');
 let calls=0;while(s.pendingSeek!==null&&calls++<100)h.deliver();
 check(h.c.encounter.currentTimeSeconds===200*DAY&&!h.errors.length,'rapid seek activates only the latest target');
 thermalAt(h,s.active.climate.finalState,s.active.endSeconds,'latest seek installs its own matching thermal history');
});
test('replay restarts from the first exact checkpoint',()=>{
 const h=completedHistory(),s=h.c.encounter.stream;
 h.c.nbodyStreamSeek(0,true);h.deliver();
 check(h.c.encounter.currentTimeSeconds===0&&s.playing,'replay begins at exact T−H without rescaling the requested window');
 check(s.frontier===360*DAY&&s.segments.length===4,'replay preserves all original history checkpoints');
});
test('paired thermal state follows live handoff and activation',()=>{
 const h=harness(3200),s=h.c.encounter.stream;
 check(h.posts[0].climateInitialState===undefined,'first worker slice uses the model default thermal state');
 h.deliver({advance:2});
 thermalAt(h,s.nextClimateState,2,'forward frontier carries both final temperatures');
 thermalAt(h,h.posts.at(-1).climateInitialState,2,'next forward job receives the paired thermal checkpoint');
 thermalAt(h,s.segments[0].climateState,0,'first historical checkpoint keeps the initial temperatures');
 const first=s.active;
 check(h.c.encounter.simulation.climate===first.climate,'activated physics page exposes the matching thermal page');
 h.deliver({advance:2});
 thermalAt(h,s.nextClimateState,4,'a second forward result advances the thermal frontier');
 thermalAt(h,first.climate.finalState,2,'new results do not overwrite earlier dense thermal data');
 thermalAt(h,s.segments[0].climateState,0,'later forward slices do not overwrite a history interval initial temperature');
});
test('thermal90-day checkpoints and byte accounting',()=>{
 const h=completedHistory(),s=h.c.encounter.stream,d=h.c.nbodyStreamDiagnostics();
 for(const segment of s.segments){
  thermalAt(h,segment.climateState,segment.startSeconds,'each sparse thermal checkpoint matches its physical start epoch');
  check(segment.checkpoint[0]===segment.startSeconds,'thermal and orbital checkpoint origins agree');
 }
 thermalAt(h,s.nextClimateState,360*DAY,'completed run retains its separate final thermal checkpoint');
 check(d.climateCheckpointBytes===5*2*8,'four sparse thermal checkpoints plus frontier use80 bytes');
 const chunks=[...s.cache.values()],thermalBytes=chunks.reduce((sum,p)=>sum+p.climate.frameTemperatures.byteLength+p.climate.initialState.byteLength+p.climate.finalState.byteLength,0);
 const physicsBytes=chunks.reduce((sum,p)=>sum+p.frameTimes.byteLength+p.frameStates.byteLength+p.finalState.byteLength,0);
 check(d.climateCachedBytes===thermalBytes&&d.cachedBytes===thermalBytes+physicsBytes,'cache accounting includes all dense and paired endpoint thermal arrays');
});
test('later cold seek carries temperatures through partial seek resumes',()=>{
 const h=completedHistory(),s=h.c.encounter.stream,frontier=s.frontier,finalClimate=Array.from(s.nextClimateState);
 h.c.nbodyStreamSeek(225*DAY,false);
 check(s.job.kind==='seek'&&s.job.startSeconds===180*DAY,'cold seek selects the later180-day checkpoint');
 thermalAt(h,h.posts.at(-1).climateInitialState,180*DAY,'cold seek starts from that checkpoint temperature, not initial Earth temperature');
 h.deliver({advance:.25*DAY});
 check(s.seekResume.startSeconds===180.25*DAY&&s.seekResume.target===225*DAY,'partial reconstruction retains exact progress for the requested target');
 thermalAt(h,s.seekResume.climateState,180.25*DAY,'seekResume preserves both partial thermal states');
 thermalAt(h,h.posts.at(-1).climateInitialState,180.25*DAY,'the next seek slice resumes from its partial temperature');
 h.deliver({advance:.2*DAY});
 thermalAt(h,s.seekResume.climateState,180.45*DAY,'successive partial seeks accumulate physical thermal history');
 let calls=0;while(s.pendingSeek!==null&&calls++<100)h.deliver();
 check(s.pendingSeek===null&&h.c.encounter.currentTimeSeconds===225*DAY&&!s.playing,'cold thermal seek loads the requested time and stays paused');
 thermalAt(h,s.active.climate.initialState,s.active.startSeconds,'active seek page has matching initial thermal and orbital epochs');
 thermalAt(h,s.active.climate.finalState,s.active.endSeconds,'active seek page has matching final thermal and orbital epochs');
 check(h.c.encounter.simulation.climate===s.active.climate,'seek activation installs the reconstructed thermal page');
 check(s.frontier===frontier&&s.nextClimateState.every((v,i)=>v===finalClimate[i]),'historical thermal reconstruction leaves the future physical and thermal frontier unchanged');
});
test('thermal replay obeys backpressure without mutating future history',()=>{
 const h=completedHistory(),s=h.c.encounter.stream,frontier=s.frontier,finalClimate=Array.from(s.nextClimateState),saved=s.segments.map(p=>Array.from(p.climateState));
 h.c.nbodyStreamSeek(225*DAY,false);let calls=0;while(s.pendingSeek!==null&&calls++<100)h.deliver();
 const tail=s.active;s.playing=true;s.playbackRate=1e9;h.c.nbodyStreamSchedule();
 check(s.job.kind==='replay','playing reconstructed past data schedules history replay');
 thermalAt(h,h.posts.at(-1).climateInitialState,tail.endSeconds,'replay resumes both temperatures from the loaded historical tail');
 while(s.job&&s.cache.size<12){s.playbackRate=1e9;h.deliver({advance:DAY/2});}
 check(s.cache.size===10&&!s.job,'thermal replay producer stops at the same dense-page backpressure limit');
 check(s.frontier===frontier&&s.nextClimateState.every((v,i)=>v===finalClimate[i]),'replay prefetch does not mutate the computed physical/thermal frontier');
 check(s.segments.every((p,i)=>p.climateState.every((v,j)=>v===saved[i][j])),'replay does not replace the original sparse thermal checkpoints');
 const d=h.c.nbodyStreamDiagnostics();check(d.climateCachedBytes===s.cache.size*64,'buffer diagnostics account for all synthetic thermal pages');
 const posts=h.posts.length;s.playing=false;h.tick(1);check(h.posts.length===posts,'pausing buffered thermal replay schedules no work');
});
test('displayed trails cross cached pages before pruning without future leakage',()=>{
 const h=harness(10000),s=h.c.encounter.stream;
 while(s.job&&s.cache.size<10){s.playbackRate=1e9;h.deliver({advance:1});}
 check(s.trails.throughTimeSeconds===0,'worker prefetch does not advance the drawn trail');
 h.c.nbodyStreamActivate(h.c.nbodyStreamCached(8.5),8.5,false);
 h.c.nbodyStreamPrune();
 const d=h.c.encounterTrailDiagnostics(s.trails),v=h.c.encounterTrailVerticesAt(s.trails,0,8.5,[8.5,0,0],[17,0,0]);
 check(d.throughTimeSeconds===8.5&&d.gaps===0,'all crossed physical pages are consumed before they are pruned');
 check(v.times[v.count-1]===8.5&&v.actual[(v.count-1)*3]===8.5&&v.baseline[(v.count-1)*3]===17,'both drawn endpoints match the displayed physical clock');
 check(Array.from(v.times.subarray(0,v.count)).every(time=>time<=8.5),'no prefetched future time becomes a drawn vertex');
});
test('cold seek rebuilds only the matching local trail',()=>{
 const h=completedHistory(),s=h.c.encounter.stream,frontier=s.frontier;
 h.c.nbodyStreamSeek(225*DAY,false);
 h.deliver({advance:.25*DAY});
 check(s.trails.startTimeSeconds===180*DAY&&s.trails.throughTimeSeconds===180.25*DAY,'partial cold seek rebuilds its local trail from the selected checkpoint');
 h.c.nbodyStreamSeek(45*DAY,false);
 h.deliver({advance:.25*DAY});
 check(s.trails.throughTimeSeconds===null,'superseded seek data cannot populate the replacement trail');
 let calls=0;while(s.pendingSeek!==null&&calls++<100)h.deliver();
 const v=h.c.encounterTrailVerticesAt(s.trails,0,45*DAY,[45*DAY,0,0],[90*DAY,0,0]);
 check(s.trails.startTimeSeconds===0&&s.trails.throughTimeSeconds===45*DAY&&s.trails.gaps===0,'the replacement seek rebuilds a contiguous trail to its exact selected time');
 check(v.count<=512&&v.times[v.count-1]===45*DAY&&s.frontier===frontier,'seek keeps trail storage bounded and preserves the known physical frontier');
});
const report={sourceSHA256:crypto.createHash('sha256').update(source).digest('hex'),trailSourceSHA256:crypto.createHash('sha256').update(trailSource).digest('hex'),checks,cases:outcomes.length,passed:outcomes.every(item=>item.passed),outcomes};
fs.writeFileSync(path.join(__dirname,'space-astra-stream-adapter-test-report.json'),JSON.stringify(report,null,2)+'\n');
for(const item of outcomes)console.log(`${item.passed?'PASS':'FAIL'} ${item.name}${item.passed?'':'\n'+item.error}`);
console.log(`${checks} assertions; ${outcomes.filter(item=>item.passed).length}/${outcomes.length} adapter cases passed`);
if(!report.passed)process.exitCode=1;
