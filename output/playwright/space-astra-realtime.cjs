// Live integration/backpressure regression. No assumptions that Pause computes the whole window.
// Run only after the realtime worker/diagnostic contract is integrated.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const file=path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html');
const checks=[],errors=[],evidence={};let browser,activePage;
const norm=v=>Math.hypot(...v),sub=(a,b)=>a.map((x,i)=>x-b[i]);
function check(name,pass,data){checks.push({name,pass:!!pass,evidence:data});console.log(`${pass?'PASS':'FAIL'} ${name}: ${JSON.stringify(data)}`);}
const snapshot=page=>page.evaluate(()=>solAtlasDiagnostics());
const wait=(page,predicate,arg,timeout=15000)=>page.waitForFunction(predicate,arg,{timeout,polling:25});
function percentile(values,fraction){if(!values.length)return 0;const sorted=[...values].sort((a,b)=>a-b);return sorted[Math.min(sorted.length-1,Math.floor(sorted.length*fraction))];}
function metrics(samples,skipMs=0){
 const start=samples[0]?.wallMs||0,rows=samples.filter(s=>s.wallMs-start>=skipMs),gaps=[],leads=[];
 let backwards=0,advanced=0,maxStallMs=0,lastAdvance=rows[0]?.wallMs||0,maxModelErrorKm=0,maxSpatialExcessKm=0;
 for(let i=1;i<rows.length;i++){
  const a=rows[i-1],b=rows[i],dt=b.wallMs-a.wallMs,ds=b.timeSeconds-a.timeSeconds;gaps.push(dt);
  if(ds< -1e-6)backwards++;if(ds>1e-8){advanced++;lastAdvance=b.wallMs;}else maxStallMs=Math.max(maxStallMs,b.wallMs-lastAdvance);
  if(a.earth&&b.earth){const travel=norm(sub(b.earth.positionKm,a.earth.positionKm)),speed=Math.max(norm(a.earth.velocityKmS),norm(b.earth.velocityKmS));maxSpatialExcessKm=Math.max(maxSpatialExcessKm,travel-speed*Math.max(0,ds)*1.01);}
  maxModelErrorKm=Math.max(maxModelErrorKm,b.modelErrorKm||0);
 }
 const elapsed=(rows.at(-1)?.wallMs-rows[0]?.wallMs)/1000,physical=(rows.at(-1)?.timeSeconds-rows[0]?.timeSeconds),rate=physical/elapsed;
 for(let i=0;i<rows.length;i++){
  const s=rows[i];if(!s.playing)continue;
  const earlier=rows.findIndex(r=>r.wallMs>=s.wallMs-1000),a=rows[Math.max(0,earlier)];
  const measured=s.wallMs>a.wallMs?(s.timeSeconds-a.timeSeconds)/((s.wallMs-a.wallMs)/1000):rate;
  const denominator=s.playbackRate>0?s.playbackRate:measured>0?measured:rate;
  if(denominator>0)leads.push((s.frontierSeconds-s.timeSeconds)/denominator);
 }
 return {samples:rows.length,elapsedSeconds:elapsed,physicalSeconds:physical,rate,backwards,advancingFraction:advanced/Math.max(1,rows.length-1),maxStallMs,p95FrameMs:percentile(gaps,.95),maxFrameMs:Math.max(0,...gaps),maxWorkerJobs:Math.max(0,...rows.map(s=>s.workerJobs||0)),p95LeadWallSeconds:percentile(leads,.95),maxLeadWallSeconds:Math.max(0,...leads),maxModelErrorKm,maxSpatialExcessKm,maxCachedBytes:Math.max(0,...rows.map(s=>s.cachedBytes||0)),maxCachedSegments:Math.max(0,...rows.map(s=>s.cachedSegments||0)),maxCheckpointBytes:Math.max(0,...rows.map(s=>s.checkpointBytes||0))};
}
async function collect(page,durationMs){
 return page.evaluate(duration=>new Promise(resolve=>{
  const rows=[],start=performance.now();
  function sample(now){
   const d=solAtlasDiagnostics(),n=d.nbody,s=n.streaming||{},earth=n.currentBodies.earth;
   let modelErrorKm=null;if(earth&&d.bodies.earth){const model=d.bodies.earth.modelRenderPosition;modelErrorKm=Math.hypot(...model.map((value,i)=>value/n.renderUnitsPerKm-earth.positionKm[i]));}
   rows.push({wallMs:now,timeSeconds:n.timeSeconds,frontierSeconds:n.reachedSeconds,phase:n.phase,playing:s.playing,computing:n.computing,workerJobs:window.__realtimePendingJobs?.size||0,jobKind:s.jobKind,segmentCount:s.segmentCount,cachedBytes:s.cachedBytes,cachedSegments:s.cachedSegments,checkpointBytes:s.checkpointBytes,playbackRate:s.playbackRate??s.effectiveRate??null,modelErrorKm,earth:earth?{positionKm:earth.positionKm,velocityKmS:earth.velocityKmS}:null});
   if(now-start>=duration)resolve(rows);else requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
 }),durationMs);
}
async function installWorkerLatency(page){
 await page.evaluate(()=>{
  const Base=Worker;window.__realtimeDelayMs=0;window.__realtimeDelayedCount=0;window.__realtimeDeliveries=[];window.__realtimePosts=[];window.__realtimePendingJobs=new Set();window.__realtimeWorkerCount=0;
  window.Worker=class extends Base{
   constructor(...args){super(...args);this.__realtimeId=++window.__realtimeWorkerCount;this.__delayedTimers=new Set();this.__terminated=false;this.addEventListener('message',event=>{
    if(event.__astraDelayed)return;
    const delay=window.__realtimeDelayMs,data=event.data;
    // Only calculation results are delayed; no app code or physics data is changed.
    if(data.type==='result'){
     if(delay>0){event.stopImmediatePropagation();window.__realtimeDelayedCount++;const timer=setTimeout(()=>{this.__delayedTimers.delete(timer);if(this.__terminated)return;window.__realtimePendingJobs.delete(this.__realtimeId+':'+data.jobId);window.__realtimeDeliveries.push(performance.now());const forwarded=new MessageEvent('message',{data});Object.defineProperty(forwarded,'__astraDelayed',{value:true});this.dispatchEvent(forwarded);},delay);this.__delayedTimers.add(timer);}
     else {window.__realtimePendingJobs.delete(this.__realtimeId+':'+data.jobId);window.__realtimeDeliveries.push(performance.now());}
    }
   });}
   postMessage(input,...args){if(input.jobId!=null)window.__realtimePendingJobs.add(this.__realtimeId+':'+input.jobId);window.__realtimePosts.push({wallMs:performance.now(),jobId:input.jobId,task:input.task,durationSeconds:input.durationSeconds});return super.postMessage(input,...args);}
   terminate(){this.__terminated=true;for(const key of window.__realtimePendingJobs)if(key.startsWith(this.__realtimeId+':'))window.__realtimePendingJobs.delete(key);for(const timer of this.__delayedTimers)clearTimeout(timer);this.__delayedTimers.clear();return super.terminate();}
  };
 });
}
async function ensureLab(page){if(await page.locator('#detailPanel').getAttribute('aria-hidden')==='true')await page.locator('#encounterToggle').click();}
async function main(){
 evidence.sourceHash=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 const page=activePage=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'no-preference'});
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(pathToFileURL(file).href);await wait(page,()=>document.getElementById('boot').classList.contains('done'),null,60000);
 await page.locator('#epochInput').fill('2027-01-22T16:14');await page.locator('#epochApply').click();await page.locator('#encounterToggle').click();
 await page.locator('#encounterPreset').selectOption('solar-intruder');await page.locator('#encounterPassage').selectOption('custom');
 await installWorkerLatency(page);
 await page.evaluate(()=>document.getElementById('encounterRun').addEventListener('click',()=>{window.__realtimeClickAt=performance.now();},{once:true}));
 await page.locator('#encounterRun').click();await wait(page,()=>{const n=solAtlasDiagnostics().nbody;return n.timeSeconds>0&&n.reachedSeconds>=n.timeSeconds;},null,10000);
 let n=(await snapshot(page)).nbody;const firstMotionMs=await page.evaluate(()=>performance.now()-__realtimeClickAt),initial=JSON.stringify(n.initialBodies),generation=n.generation;
 check('non-impact Run produces physical motion promptly instead of precomputing a window',firstMotionMs<2500&&n.streaming?.playing&&n.reachedSeconds<n.requestedSeconds*.1,{firstMotionMs,timeSeconds:n.timeSeconds,frontierSeconds:n.reachedSeconds,requestedSeconds:n.requestedSeconds,streaming:n.streaming});
 await page.waitForTimeout(1000);evidence.normal=await collect(page,5000);const normal=metrics(evidence.normal,500);
 check('normal live clock advances monotonically with no prolonged buffering plateau',normal.backwards===0&&normal.advancingFraction>.9&&normal.maxStallMs<Math.max(400,normal.p95FrameMs*3),normal);
 check('normal live computation stays only a small amount ahead of displayed time',normal.p95LeadWallSeconds<.4&&normal.maxLeadWallSeconds<.75&&evidence.normal.every(s=>s.timeSeconds<=s.frontierSeconds+1e-6),normal);
 check('displayed Earth follows continuous physical motion rather than slice jumps',normal.maxModelErrorKm<1&&normal.maxSpatialExcessKm<1&&normal.physicalSeconds>0,normal);
 await page.screenshot({path:path.join(__dirname,'space-astra-realtime-live.png'),animations:'disabled',timeout:20000});
 await page.evaluate(()=>window.__realtimeDelayMs=180);evidence.slow=await collect(page,8000);const slow=metrics(evidence.slow,2000),delayed=await page.evaluate(()=>__realtimeDelayedCount);
 check('slower Worker delivery reduces simulation pace instead of accumulating a large queue',delayed>=3&&slow.rate<normal.rate*.85&&slow.maxWorkerJobs<=1,{normalRate:normal.rate,slowRate:slow.rate,delayedResults:delayed,...slow});
 check('after adapting to Worker latency playback remains smooth and bounded',slow.backwards===0&&slow.advancingFraction>.85&&slow.maxStallMs<Math.max(500,slow.p95FrameMs*3)&&slow.p95LeadWallSeconds<.5,slow);
 await page.evaluate(()=>window.__realtimeDelayMs=0);await ensureLab(page);await page.locator('#encounterRun').click();n=(await snapshot(page)).nbody;
 const pauseStart={timeSeconds:n.timeSeconds,frontier:n.reachedSeconds,segments:n.streaming.segmentCount,deliveries:await page.evaluate(()=>__realtimeDeliveries.length)};
 await wait(page,()=>!solAtlasDiagnostics().nbody.computing);const settled=(await snapshot(page)).nbody;await page.waitForTimeout(800);n=(await snapshot(page)).nbody;
 check('Pause holds physical time and stops new forward work after the in-flight slice',!n.streaming.playing&&n.timeSeconds===pauseStart.timeSeconds&&n.reachedSeconds===settled.reachedSeconds&&!n.computing&&(await page.evaluate(()=>__realtimeDeliveries.length))-pauseStart.deliveries<=1,{pauseStart,settledFrontier:settled.reachedSeconds,finalFrontier:n.reachedSeconds,timeSeconds:n.timeSeconds,streaming:n.streaming});
 const frontier=n.reachedSeconds;
 await page.locator('#encounterProgress').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));});await wait(page,()=>{const n=solAtlasDiagnostics().nbody;return n.streaming.pendingSeekSeconds===null&&n.timeSeconds===0;});n=(await snapshot(page)).nbody;
 const initialById=Object.fromEntries(n.initialBodies.map(b=>[b.id,b]));let initialError=0;for(const [id,body]of Object.entries(n.currentBodies))initialError=Math.max(initialError,norm(sub(body.positionKm,initialById[id].positionKm)));
 check('paused history seek returns to exact initial state without resetting computed history',initialError<1e-5&&!n.streaming.playing&&n.reachedSeconds===frontier&&n.generation===generation&&JSON.stringify(n.initialBodies)===initial,{initialErrorKm:initialError,timeSeconds:n.timeSeconds,frontier:n.reachedSeconds,generation:n.generation});
 await page.locator('#encounterRun').click();await wait(page,()=>solAtlasDiagnostics().nbody.timeSeconds>0);n=(await snapshot(page)).nbody;
 check('replaying computed history resumes the same experiment',n.streaming.playing&&n.timeSeconds>0&&n.generation===generation,{timeSeconds:n.timeSeconds,generation:n.generation});
 await page.locator('#encounterClear').click();await page.waitForTimeout(300);n=(await snapshot(page)).nbody;
 check('Clear terminates live computation and prevents stale revival',n.phase==='idle'&&!n.computing&&n.streaming===null&&n.generation>generation,{phase:n.phase,generation:n.generation});
 // A short physical contact verifies that yielding slices does not shift event time.
 await page.locator('#encounterPreset').selectOption('comet');await page.locator('#encounterPassage').selectOption('custom');await page.locator('#encounterRun').click();
 await wait(page,()=>solAtlasDiagnostics().nbody.initialBodies.length===37);n=(await snapshot(page)).nbody;
 evidence.contactInput={bodies:n.initialBodies,visitorIndex:n.bodyIds.indexOf('visitor'),targetIndex:n.bodyIds.indexOf('jupiter'),durationSeconds:n.requestedSeconds,referenceOffsetSeconds:n.referenceOffsetSeconds,relativeTolerance:1e-10,positionToleranceKm:.001,velocityToleranceKmS:1e-10,frameVelocityToleranceKmS:2e-4,maxSteps:450000,maxStoredFrames:84000,maxWallMs:30000};
 await wait(page,()=>{const n=solAtlasDiagnostics().nbody;return !!n.collision&&!n.streaming.playing&&n.timeSeconds===n.collision.timeSeconds;},null,90000);n=(await snapshot(page)).nbody;
 const ids=n.collision.ids||n.collision.bodyIds,byId=Object.fromEntries(n.initialBodies.map(b=>[b.id,b])),distance=norm(sub(n.currentBodies[ids[0]].positionKm,n.currentBodies[ids[1]].positionKm)),radii=byId[ids[0]].radiusKm+byId[ids[1]].radiusKm;
 evidence.contact={collision:n.collision,timeSeconds:n.timeSeconds,distanceKm:distance,radiiKm:radii,status:n.status,phase:n.phase};
 check('live slices stop at the real first contact with physical positions and time',n.phase==='limited'&&n.status==='contact'&&!n.computing&&Math.abs(distance-radii)<.01&&n.timeSeconds===n.reachedSeconds,evidence.contact);
 await page.locator('#encounterClear').click();await browser.close();browser=null;
 // Independent one-shot integration uses the exact same captured launch states.
 const source=fs.readFileSync(file,'utf8').match(/<script[^>]*id="nbodyEngineSource"[^>]*>([\s\S]*?)<\/script>/)?.[1];if(!source)throw Error('Missing embedded numerical engine');
 const simulate=new Function(source+';return simulateNBody;')(),reference=simulate(evidence.contactInput),timeError=Math.abs(reference.collision.timeSeconds-evidence.contact.collision.timeSeconds);
 check('time-sliced contact agrees with an independent one-shot solve',reference.status==='contact'&&JSON.stringify(reference.collision.ids||reference.collision.bodyIds)===JSON.stringify(evidence.contact.collision.ids||evidence.contact.collision.bodyIds)&&timeError<.01,{referenceContact:reference.collision,liveContact:evidence.contact.collision,timeErrorSeconds:timeError});
 check('realtime browser checks have no uncaught or console errors',errors.length===0,errors);
}
(async()=>{try{await main();}catch(error){console.error(error);checks.push({name:'runner completed',pass:false,evidence:String(error)});if(activePage&&!activePage.isClosed())try{evidence.failureState=(await snapshot(activePage)).nbody;}catch{}}finally{if(browser)await browser.close();fs.writeFileSync(path.join(__dirname,'space-astra-realtime-report.json'),JSON.stringify({checks,errors,evidence},null,2));const failed=checks.filter(c=>!c.pass);console.log(`SUMMARY ${checks.length-failed.length}/${checks.length} passed; browser closed`);process.exitCode=failed.length?1:0;}})();
