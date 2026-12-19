/* Independent, dependency-free regression for variable-topology dense playback. */
'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert'),crypto=require('crypto');
const dir=__dirname,source=fs.readFileSync(path.join(dir,'space-astra-debris-playback-source.js'),'utf8');
const api=new Function(source+';return {createDebrisPlayback,appendDebrisPlayback,sampleDebrisPlayback,pruneDebrisPlayback,reserveDebrisPlayback,debrisPlaybackEarliest};')();
let assertions=0;const cases=[];
function check(value,message){assertions++;assert.ok(value,message);}
function eq(a,b,message){assertions++;assert.deepStrictEqual(a,b,message);}
function near(a,b,tolerance=1e-9){check(Math.abs(a-b)<=tolerance,`${a} differs from ${b} by ${Math.abs(a-b)}`);}
function test(name,fn){try{fn();cases.push({name,passed:true});console.log('PASS',name);}catch(error){cases.push({name,passed:false,error:error.stack});console.error('FAIL',name,error.message);}}
const oldIds=['sun','target','visitor'],newIds=['sun','remnant','fragment-a','fragment-b'];
// Known global-time cubic and its analytic derivative, independent of Hermite basis.
function state(i,t){return {positionKm:[100*i+2*t+.03*t*t+.001*t*t*t,-30*i-4*t+.02*t*t,70*i+.7*t],velocityKmS:[2+.06*t+.003*t*t,-4+.04*t,.7]};}
function snapshot(ids,t,bookkeeping={epoch:'before'}){return {timeSeconds:t,bodies:ids.map((id,i)=>({id,massKg:1e10*(i+1),radiusKm:1+i,...state(i,t)})),bookkeeping};}
function segment(ids,start,end){
  const bodies=snapshot(ids,start).bodies,frameTimes=new Float64Array([0,(end-start)*.4,end-start]),frameStride=12*bodies.length;
  const frameStates=new Float64Array(frameTimes.length*frameStride);
  frameTimes.forEach((local,f)=>bodies.forEach((body,i)=>{
    const s=state(i,start+local),values=[...s.positionKm,...s.velocityKmS];
    frameStates.set(values,f*frameStride+i*6);
    // Distinct control slots ensure sampling never accidentally treats them as actual.
    frameStates.set(values.map(x=>x+1e8),f*frameStride+bodies.length*6+i*6);
  }));
  return {startTimeSeconds:start,endTimeSeconds:end,bodies,bodyIds:ids.slice(),frameTimes,frameStates,frameStride};
}
function setup(next=true){
  const initial=snapshot(oldIds,0),h=api.createDebrisPlayback(initial),post=snapshot(newIds,10,{epoch:'after',collisionCount:1});
  api.appendDebrisPlayback(h,{segments:[segment(oldIds,0,10)],events:[{id:'event-1',timeSeconds:10,postSnapshot:post}],snapshot:post});
  if(next)api.appendDebrisPlayback(h,{segments:[segment(newIds,10,20)],events:[],snapshot:snapshot(newIds,20,post.bookkeeping)});
  return h;
}
test('initial snapshot and frontier clamp do not extrapolate',()=>{
  const h=api.createDebrisPlayback(snapshot(oldIds,100));
  eq(api.sampleDebrisPlayback(h,-100).timeSeconds,100);
  eq(api.sampleDebrisPlayback(h,1e9).timeSeconds,100);
  eq(api.sampleDebrisPlayback(h,100).bodies.map(b=>b.id),oldIds);
});
test('independent cubic trajectory and derivative, every body and actual-first stride',()=>{
  const h=setup();
  for(const t of [.03,1,3.3,7.4,9.9,10.1,12,14.3,19.99]){
    const sample=api.sampleDebrisPlayback(h,t),ids=t<10?oldIds:newIds;
    eq(sample.timeSeconds,t);eq(sample.bodies.map(b=>b.id),ids);
    sample.bodies.forEach((b,i)=>{const expected=state(i,t);for(let k=0;k<3;k++){near(b.positionKm[k],expected.positionKm[k]);near(b.velocityKmS[k],expected.velocityKmS[k]);}});
  }
});
test('far-field short-step velocity is stable through rounded slider times',()=>{
 const p=[2**40,-(2**40),2**42],v=[256,-128,64],dt=.125;
 const initial={timeSeconds:0,bodies:[{id:'distant',positionKm:p,velocityKmS:v}],bookkeeping:{}};
 const h=api.createDebrisPlayback(initial),states=new Float64Array(24);
 states.set([...p,...v],0);states.set([...p.map((x,k)=>x+v[k]*dt),...v],12);
 api.appendDebrisPlayback(h,{segments:[{startTimeSeconds:0,endTimeSeconds:dt,bodies:initial.bodies,frameTimes:new Float64Array([0,dt]),frameStates:states,frameStride:12}]});
 for(const t of [.0001,.047239614127463,.04723961412746,.09999,.125]){
   const sample=api.sampleDebrisPlayback(h,t).bodies[0];
   for(let k=0;k<3;k++)near(sample.velocityKmS[k],v[k],1e-12);
 }
});
test('exact contact chooses post topology without a prefetched page',()=>{
  const h=setup(false),s=api.sampleDebrisPlayback(h,10);
  eq(s.bodies.map(b=>b.id),newIds);eq(s.bookkeeping.epoch,'after');
});
test('exact contact chooses post topology with a prefetched page',()=>{
  const h=setup(),s=api.sampleDebrisPlayback(h,10);
  eq(s.bodies.map(b=>b.id),newIds);eq(s.bookkeeping.epoch,'after');
  eq(s.bodies.some(b=>b.id==='target'||b.id==='visitor'),false);
});
test('strictly pre-contact time cannot reveal future topology without next page',()=>{
  const h=setup(false),t=10-1e-10,s=api.sampleDebrisPlayback(h,t);
  check(t<10,'fixture must lie strictly before contact');eq(s.timeSeconds,t);eq(s.bodies.map(b=>b.id),oldIds);eq(s.bookkeeping.epoch,'before');
});
test('strictly pre-contact time cannot reveal a prefetched future topology',()=>{
  const h=setup(),t=10-1e-10,s=api.sampleDebrisPlayback(h,t);
  check(t<10,'fixture must lie strictly before contact');eq(s.timeSeconds,t);eq(s.bodies.map(b=>b.id),oldIds);eq(s.bookkeeping.epoch,'before');
});
test('rewind across contact restores old metadata with no mixed topology',()=>{
  const h=setup();
  for(const t of [18,10,5,19,0,9.99999,10.00001]){
    const s=api.sampleDebrisPlayback(h,t);eq(s.bodies.map(b=>b.id),t<10?oldIds:newIds);eq(s.bookkeeping.epoch,t<10?'before':'after');
  }
  eq(api.sampleDebrisPlayback(h,1e9).timeSeconds,20);
});
test('duplicate event result cannot grow transition history or resurrect old bodies',()=>{
  const h=setup();const e={id:'event-1',timeSeconds:10,postSnapshot:snapshot(newIds,10,{epoch:'after'})};
  for(let i=0;i<5;i++)api.appendDebrisPlayback(h,{segments:[],events:[e]});
  eq(h.events.length,1);eq(h.transitions.length,2);eq(api.sampleDebrisPlayback(h,15).bodies.map(b=>b.id),newIds);
});
test('unread cache is preserved until displayed; displayed pages then evict',()=>{
  const h=api.createDebrisPlayback(snapshot(oldIds,0),{maxSegments:2,maxBytes:1e8});
  for(let i=0;i<4;i++)api.appendDebrisPlayback(h,{segments:[segment(oldIds,i*10,(i+1)*10)],snapshot:snapshot(oldIds,(i+1)*10)});
  eq(h.segments.length,4);eq(api.debrisPlaybackEarliest(h),0); // Producer must apply backpressure; never discard unread data.
  h.timeSeconds=20;api.pruneDebrisPlayback(h);eq(h.segments.length,2);eq(api.debrisPlaybackEarliest(h),20);
  eq(api.sampleDebrisPlayback(h,0).timeSeconds,20);
  eq(h.bytes,h.segments.reduce((n,s)=>n+s.frameTimes.byteLength+s.frameStates.byteLength,0));
});
test('byte-based pruning and event retention are bounded after display advances',()=>{
  const first=segment(oldIds,0,10),bytes=first.frameTimes.byteLength+first.frameStates.byteLength;
  const h=api.createDebrisPlayback(snapshot(oldIds,0),{maxBytes:bytes*2,maxSegments:100});
  for(let i=0;i<12;i++){
    h.timeSeconds=i*10;
    api.appendDebrisPlayback(h,{segments:[segment(oldIds,i*10,(i+1)*10)],snapshot:snapshot(oldIds,(i+1)*10)});
    check(h.bytes<=bytes*2);check(h.segments.length<=2);
  }
  api.appendDebrisPlayback(h,{events:Array.from({length:200},(_,i)=>({id:`meta-${i}`,timeSeconds:i}))});
  eq(h.events.length,128);eq(h.events[0].id,'meta-72');
});
test('topology bookkeeping survives eviction of previous phase',()=>{
  const h=setup();h.maxSegments=1;h.timeSeconds=15;api.pruneDebrisPlayback(h);
  eq(api.debrisPlaybackEarliest(h),10);eq(h.transitions.length,1);eq(h.transitions[0].timeSeconds,10);
  const s=api.sampleDebrisPlayback(h,0);eq(s.timeSeconds,10);eq(s.bodies.map(b=>b.id),newIds);eq(s.bookkeeping.epoch,'after');
});
test('backward appended physical segment is rejected',()=>{
  const h=setup();assertions++;assert.throws(()=>api.appendDebrisPlayback(h,{segments:[segment(newIds,15,25)]}),/Non-monotone/);
});
test('reservation at exact capacity evicts only consumed pages and permits bounded append',()=>{
  const page=segment(oldIds,0,10),bytes=page.frameTimes.byteLength+page.frameStates.byteLength;
  const h=api.createDebrisPlayback(snapshot(oldIds,0),{maxSegments:2,maxBytes:bytes*2});
  api.appendDebrisPlayback(h,{segments:[page,segment(oldIds,10,20)],snapshot:snapshot(oldIds,20)});
  eq(h.bytes,h.maxBytes);eq(api.reserveDebrisPlayback(h,bytes),false);eq(h.segments.length,2);eq(api.debrisPlaybackEarliest(h),0);
  h.timeSeconds=10;eq(api.reserveDebrisPlayback(h,bytes),true);eq(h.segments.length,1);eq(api.debrisPlaybackEarliest(h),10);
  api.appendDebrisPlayback(h,{segments:[segment(oldIds,20,30)],snapshot:snapshot(oldIds,30)});
  check(h.bytes<=h.maxBytes);check(h.segments.length<=h.maxSegments);eq(api.sampleDebrisPlayback(h,10).timeSeconds,10);
});
test('reservation may drop final fully consumed page using frontier snapshot',()=>{
  const page=segment(oldIds,0,10),bytes=page.frameTimes.byteLength+page.frameStates.byteLength;
  const h=api.createDebrisPlayback(snapshot(oldIds,0),{maxSegments:1,maxBytes:bytes});
  api.appendDebrisPlayback(h,{segments:[page],snapshot:snapshot(oldIds,10)});
  h.timeSeconds=9;eq(api.reserveDebrisPlayback(h,bytes),false);eq(h.segments.length,1);
  h.timeSeconds=10;eq(api.reserveDebrisPlayback(h,bytes),true);eq(h.segments.length,0);eq(h.bytes,0);
  eq(api.sampleDebrisPlayback(h,10),h.latest);eq(api.debrisPlaybackEarliest(h),10);
  api.appendDebrisPlayback(h,{segments:[segment(oldIds,10,20)],snapshot:snapshot(oldIds,20)});
  eq(api.sampleDebrisPlayback(h,10).bodies.map(b=>b.id),oldIds);eq(h.segments.length,1);eq(h.bytes,bytes);
});
test('reservation handles topology transition at evicted endpoint without revival',()=>{
  const h=setup(false),bytes=h.bytes;h.maxBytes=bytes;h.maxSegments=1;h.timeSeconds=10;
  eq(api.reserveDebrisPlayback(h,bytes),true);eq(h.transitions.length,1);eq(h.transitions[0].timeSeconds,10);
  eq(api.sampleDebrisPlayback(h,10).bodies.map(b=>b.id),newIds);eq(api.sampleDebrisPlayback(h,0).bodies.map(b=>b.id),newIds);
});
test('oversized and invalid reservations cannot discard useful history',()=>{
  const h=setup();h.timeSeconds=20;const oldLength=h.segments.length;
  eq(api.reserveDebrisPlayback(h,h.maxBytes+1),false);eq(h.segments.length,oldLength);
  eq(api.reserveDebrisPlayback(h,0,h.maxSegments+1),false);eq(h.segments.length,oldLength);
  assertions++;assert.throws(()=>api.reserveDebrisPlayback(h,-1),/Invalid/);
  assertions++;assert.throws(()=>api.reserveDebrisPlayback(h,0,.5),/Invalid/);
});
const report={sourceSHA256:crypto.createHash('sha256').update(source).digest('hex'),assertions,passed:cases.filter(c=>c.passed).length,total:cases.length,cases};
fs.writeFileSync(path.join(dir,'space-astra-debris-playback-report.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify({assertions,passed:report.passed,total:report.total,sourceSHA256:report.sourceSHA256}));
if(cases.some(c=>!c.passed))process.exitCode=1;
