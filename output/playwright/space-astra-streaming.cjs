// Real-browser bounded streaming regressions; --full uses the unchanged standalone file.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const file=path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html');
const full=process.argv.includes('--full'),mode=full?'full':'short',DAY=86400,YEAR=365.256*DAY;
const checks=[],errors=[],telemetry=[];let monitor,browser;
const norm=v=>Math.hypot(...v),sub=(a,b)=>a.map((x,i)=>x-b[i]);
function check(name,pass,evidence){checks.push({name,pass:!!pass,evidence});console.log(`${pass?'PASS':'FAIL'} ${name}: ${JSON.stringify(evidence)}`);}
const snap=page=>page.evaluate(()=>window.solAtlasDiagnostics());
async function wait(page,predicate,arg,timeout=90000){await page.waitForFunction(predicate,arg,{timeout,polling:100});}
async function seek(page,seconds){
 const n=(await snap(page)).nbody;
 await page.locator('#encounterProgress').evaluate((el,value)=>{el.value=String(value);el.dispatchEvent(new Event('input',{bubbles:true}));},seconds/n.requestedSeconds);
 await wait(page,t=>{const n=solAtlasDiagnostics().nbody;return n.streaming?.pendingSeekSeconds===null&&Math.abs(n.timeSeconds-t)<1e-5;},seconds,90000);
 return (await snap(page)).nbody;
}
function deltaState(a,b){
 let p=0,v=0;for(const id of Object.keys(a))for(const key of ['positionKm','baselinePositionKm'])p=Math.max(p,norm(sub(a[id][key],b[id][key])));
 for(const id of Object.keys(a))for(const key of ['velocityKmS','baselineVelocityKmS'])v=Math.max(v,norm(sub(a[id][key],b[id][key])));
 return {positionKm:p,velocityKmS:v};
}
async function open(){
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 let url=pathToFileURL(file).href;
 if(!full){
  const source=fs.readFileSync(file,'utf8'),needle='if(encounter.input.durationSeconds>2*365.256*86400)nbodyStartStream(fail);';
  if(source.split(needle).length!==2)throw Error('Streaming threshold injection must match exactly once');
  const injected=source.replace(needle,'if(true)nbodyStartStream(fail);');
  url='http://astra-regression.invalid/space-openai-6.0-astra-ultra.html';
  await page.route('http://astra-regression.invalid/**',route=>{
   const request=route.request().url();if(request===url)return route.fulfill({status:200,contentType:'text/html',body:injected});
   const pathname=decodeURIComponent(new URL(request).pathname);if(pathname==='/favicon.ico')return route.fulfill({status:204,body:''});
   const local=path.resolve(path.dirname(file),'.'+pathname);
   if(local.startsWith(path.dirname(file)+path.sep)&&fs.existsSync(local)&&fs.statSync(local).isFile())return route.fulfill({path:local});
   return route.fulfill({status:404,body:'Missing local fixture asset'});
  });
 }
 await page.goto(url);await wait(page,()=>document.getElementById('boot').classList.contains('done'));
 await page.locator('#epochInput').fill('2027-01-22T16:14');await page.locator('#epochApply').click();
 await page.locator('#encounterToggle').click();await page.locator('#encounterVisitor').selectOption('rogue-jupiter');
 await page.locator('#encounterTarget').selectOption('sun');await page.locator('#encounterHorizon').selectOption(full?'3652.56':'365.256');
 return page;
}
async function main(){
 const page=await open();const started=Date.now();
 monitor=setInterval(async()=>{try{const {nbody:n}=await snap(page);if(!n.streaming)return;const t={wallSeconds:(Date.now()-started)/1000,phase:n.phase,elapsedDays:n.timeSeconds/DAY,reachedDays:n.reachedSeconds/DAY,status:n.status,...n.streaming};delete t.cachedIntervals;telemetry.push(t);console.log('PROGRESS '+JSON.stringify(t));}catch{}},15000);
 await page.locator('#encounterRun').click();let n=(await snap(page)).nbody;
 check('launch selects streaming and preserves full signed request',!!n.streaming&&n.requestedSeconds===(full?20:2)*YEAR&&n.referenceOffsetSeconds===(full?10:1)*YEAR,{requestedSeconds:n.requestedSeconds,referenceOffsetSeconds:n.referenceOffsetSeconds,phase:n.phase,streaming:!!n.streaming});
 await wait(page,()=>solAtlasDiagnostics().nbody.streaming?.segmentCount>=1);
 n=(await snap(page)).nbody;const initial=JSON.stringify(n.initialBodies),generation=n.generation;
 check('first interval becomes playable while later physics computes',n.streaming.playing&&n.computing&&n.streaming.segmentCount>=1&&await page.locator('#encounterRun').isEnabled(),{phase:n.phase,timeSeconds:n.timeSeconds,streaming:n.streaming});
 await page.locator('#encounterRun').click();n=(await snap(page)).nbody;const pausedTime=n.timeSeconds,frontier=n.reachedSeconds;
 await wait(page,t=>solAtlasDiagnostics().nbody.reachedSeconds>t,frontier);
 n=(await snap(page)).nbody;
 check('Pause holds physical time while background frontier advances',!n.streaming.playing&&n.timeSeconds===pausedTime&&n.reachedSeconds>frontier,{pausedTime,currentTime:n.timeSeconds,frontierBefore:frontier,frontierAfter:n.reachedSeconds});
 const early=await seek(page,45*DAY),earlyBodies=early.currentBodies;
 check('cached seek shows exact requested physical time',Math.abs(early.timeSeconds-45*DAY)<1e-5&&!early.streaming.playing&&early.streaming.pendingSeekSeconds===null,{elapsedDays:early.timeSeconds/DAY,phase:early.phase,active:[early.streaming.activeStartSeconds,early.streaming.activeEndSeconds]});
 await wait(page,()=>solAtlasDiagnostics().nbody.reachedSeconds>=270*86400);
 await seek(page,225*DAY);await wait(page,()=>{const s=solAtlasDiagnostics().nbody.streaming;return !s.cachedIntervals.some(x=>45*86400>=x.startSeconds&&45*86400<=x.endSeconds);});
 n=(await snap(page)).nbody;const beforeSeek={frontier:n.reachedSeconds,segments:n.streaming.segmentCount};
 const replayed=await seek(page,45*DAY),diff=deltaState(earlyBodies,replayed.currentBodies);
 check('uncached early seek reconstructs both physical and visitor-free branches',diff.positionKm<.2&&diff.velocityKmS<3e-4&&replayed.reachedSeconds>=beforeSeek.frontier&&replayed.generation===generation&&JSON.stringify(replayed.initialBodies)===initial,{...diff,frontierBefore:beforeSeek.frontier,frontierAfter:replayed.reachedSeconds,segmentsBefore:beforeSeek.segments,segmentsAfter:replayed.streaming.segmentCount});
 await seek(page,Math.min(replayed.reachedSeconds-10*DAY,315*DAY));
 await wait(page,()=>solAtlasDiagnostics().nbody.reachedSeconds>=450*86400);
 // Finish computing before two cold seeks so job-order assertions are deterministic.
 await wait(page,()=>solAtlasDiagnostics().nbody.streaming?.complete,null,full?900000:180000);
 n=(await snap(page)).nbody;
 check('entire requested interval completes beyond the former dense storage limit',n.status==='completed'&&n.streaming.complete&&n.reachedSeconds===n.requestedSeconds&&(full?n.reachedSeconds>3*YEAR:true),{requestedDays:n.requestedSeconds/DAY,reachedDays:n.reachedSeconds/DAY,segments:n.streaming.segmentCount,steps:n.steps,wallSeconds:(Date.now()-started)/1000});
 check('dense playback cache and global paths remain bounded',n.streaming.cachedSegments<=2&&n.streaming.cachedBytes<=96*1024*1024&&n.streaming.trailSamples<=482&&n.streaming.checkpointBytes<1024*1024,{...n.streaming});
 await seek(page,n.requestedSeconds);
 const end=(await snap(page)).nbody;
 check('end slider reaches physical T+H and all 37 states remain finite',end.timeSeconds===end.requestedSeconds&&end.encounterTimeSeconds===end.referenceOffsetSeconds&&end.phase==='complete'&&Object.keys(end.currentBodies).length===37&&Object.values(end.currentBodies).every(b=>['positionKm','velocityKmS','baselinePositionKm','baselineVelocityKmS'].every(k=>b[k].every(Number.isFinite))),{phase:end.phase,elapsedDays:end.timeSeconds/DAY,signedDays:end.encounterTimeSeconds/DAY,bodyCount:Object.keys(end.currentBodies).length});
 if(full){
  const retained=end.conservation?.interpolation?.retainedFrames;
  check('cumulative dense history exceeds the old 84000-frame cap without retaining it all',retained>84000&&end.frames<=12000,{retainedAcrossIntervals:retained,activeFrames:end.frames,cachedBytes:end.streaming.cachedBytes});
  await page.screenshot({path:path.join(__dirname,'space-astra-streaming-full-end.png'),fullPage:true});
 }
 await page.locator('#encounterProgress').evaluate((el,f)=>{el.value=String(f);el.dispatchEvent(new Event('input',{bubbles:true}));},45*DAY/end.requestedSeconds);
 await wait(page,()=>solAtlasDiagnostics().nbody.streaming?.jobKind==='seek');
 await page.locator('#encounterProgress').evaluate((el,f)=>{el.value=String(f);el.dispatchEvent(new Event('input',{bubbles:true}));},405*DAY/end.requestedSeconds);
 await wait(page,()=>{const n=solAtlasDiagnostics().nbody;return n.streaming?.pendingSeekSeconds===null&&Math.abs(n.timeSeconds-405*86400)<1e-5;},null,90000);
 await page.waitForTimeout(500);n=(await snap(page)).nbody;
 check('a newer uncached seek wins over an in-flight older seek',Math.abs(n.timeSeconds-405*DAY)<1e-5&&n.streaming.pendingSeekSeconds===null&&!n.computing,{elapsedDays:n.timeSeconds/DAY,phase:n.phase,job:n.streaming.jobKind});
 const beforeBoundary=await seek(page,90*DAY-.01),afterBoundary=await seek(page,90*DAY+.01);let jump=0,allow=0;
 for(const id of ['sun','earth','moon','jupiter'])for(const [p,v] of [['positionKm','velocityKmS'],['baselinePositionKm','baselineVelocityKmS']]){jump=Math.max(jump,norm(sub(afterBoundary.currentBodies[id][p],beforeBoundary.currentBodies[id][p])));allow=Math.max(allow,norm(beforeBoundary.currentBodies[id][v])*.02+.2);}
 check('actual and control paths remain continuous across a chunk boundary',jump<=allow,{maximumJumpKm:jump,boundKm:allow});
 await page.locator('#encounterZeroTime').click();await wait(page,()=>{const n=solAtlasDiagnostics().nbody;return n.streaming.pendingSeekSeconds===null&&Math.abs(n.encounterTimeSeconds)<1e-5;},null,90000);n=(await snap(page)).nbody;
 check('T0 jump reconstructs the true midpoint without resetting the baseline',Math.abs(n.timeSeconds-n.referenceOffsetSeconds)<1e-5&&n.currentEpochDay===n.referenceEpochDay&&n.reachedSeconds===n.requestedSeconds&&n.streaming.segmentCount===end.streaming.segmentCount&&n.currentBodies.earth.shiftKm>0,{elapsedDays:n.timeSeconds/DAY,signedDays:n.encounterTimeSeconds/DAY,earthShiftKm:n.currentBodies.earth.shiftKm,segments:n.streaming.segmentCount});
 await page.locator('#encounterSystemView').click();await page.screenshot({path:path.join(__dirname,`space-astra-streaming-${mode}-zero.png`),fullPage:true});
 await seek(page,n.requestedSeconds);await page.locator('#encounterRun').click();await wait(page,()=>{const n=solAtlasDiagnostics().nbody;return n.streaming.playing&&n.timeSeconds>0&&n.timeSeconds<n.referenceOffsetSeconds;},null,90000);n=(await snap(page)).nbody;
 check('Replay loads the beginning and advances the same physical experiment',n.generation===generation&&n.streaming.playing&&n.timeSeconds<n.referenceOffsetSeconds&&JSON.stringify(n.initialBodies)===initial,{elapsedDays:n.timeSeconds/DAY,generation:n.generation});
 // Cancel a guaranteed cold seek and prove a completed stale worker cannot revive it.
 await page.locator('#encounterProgress').evaluate((el,f)=>{el.value=String(f);el.dispatchEvent(new Event('input',{bubbles:true}));},405*DAY/n.requestedSeconds);
 await wait(page,()=>solAtlasDiagnostics().nbody.streaming?.jobKind==='seek');await page.locator('#encounterClear').click();await page.waitForTimeout(1200);n=(await snap(page)).nbody;
 check('Clear cancels an active reconstruction without stale revival',n.streaming===null&&!n.computing&&n.phase==='idle'&&n.generation>generation,{phase:n.phase,streaming:n.streaming,computing:n.computing,generation:n.generation});
 if(!full){
  await page.locator('#encounterPreset').selectOption('comet');await page.locator('#encounterRun').click();await wait(page,()=>{const n=solAtlasDiagnostics().nbody;return !!n.collision&&!n.computing;});
  n=(await snap(page)).nbody;await seek(page,n.reachedSeconds);n=(await snap(page)).nbody;const contact=n.collision,ids=contact.bodyIds||contact.ids,initialById=Object.fromEntries(n.initialBodies.map(b=>[b.id,b]));
  const separation=norm(sub(n.currentBodies[ids[0]].positionKm,n.currentBodies[ids[1]].positionKm)),radius=initialById[ids[0]].radiusKm+initialById[ids[1]].radiusKm;
  check('contact ends streaming exactly at physical first contact',n.status==='contact'&&n.phase==='limited'&&!n.computing&&n.timeSeconds===contact.timeSeconds&&Math.abs(separation-radius)<.01,{time:n.timeSeconds,contactTime:contact.timeSeconds,separation,radius,status:n.status,phase:n.phase});
  const segments=n.streaming.segmentCount;await page.waitForTimeout(500);n=(await snap(page)).nbody;check('contact never schedules a continuation through colliding bodies',n.streaming.segmentCount===segments&&!n.computing&&n.streaming.jobKind===null,{segments,job:n.streaming.jobKind});
  await page.locator('#encounterClear').click();await page.locator('#encounterPreset').selectOption('solar-intruder');await page.locator('#encounterRun').click();await wait(page,()=>solAtlasDiagnostics().nbody.computing);const g=(await snap(page)).nbody.generation;
  await page.locator('#encounterSpeed').fill('82');await page.locator('#encounterState').click();await page.waitForTimeout(500);n=(await snap(page)).nbody;
  check('reconfiguration cancels forward work and commits the edited value',!n.computing&&n.streaming===null&&n.generation>g&&(await snap(page)).encounter.speedInfinityKmS===82,{generationBefore:g,generationAfter:n.generation,streaming:n.streaming,computing:n.computing});
  await page.evaluate(()=>{window.__streamOriginalWorker=Worker;window.__streamStatuses=[];window.Worker=class extends window.__streamOriginalWorker{constructor(...args){super(...args);this.addEventListener('message',event=>{if(event.data.type==='result')window.__streamStatuses.push(event.data.result.status);});}postMessage(input,...args){return super.postMessage({...input,maxSteps:5000},...args);}};});
  await page.locator('#encounterHorizon').selectOption('30');await page.locator('#encounterRun').click();await wait(page,()=>solAtlasDiagnostics().nbody.streaming?.complete,null,90000);n=(await snap(page)).nbody;const statuses=await page.evaluate(()=>window.__streamStatuses);
  check('positive-progress step budgets continue automatically to the requested endpoint',statuses.includes('step-limit')&&n.streaming.complete&&n.reachedSeconds===60*DAY&&n.streaming.segmentCount>1,{statuses,segments:n.streaming.segmentCount,reachedDays:n.reachedSeconds/DAY});
  await page.locator('#encounterClear').click();await page.evaluate(()=>{window.Worker=window.__streamOriginalWorker;});
 }
 check('streaming browser run has no uncaught or console errors',errors.length===0,errors);
}
(async()=>{try{await main();}catch(error){console.error(error);checks.push({name:'runner completed',pass:false,evidence:String(error)});}finally{clearInterval(monitor);if(browser)await browser.close();fs.writeFileSync(path.join(__dirname,`space-astra-streaming-${mode}-report.json`),JSON.stringify({mode,checks,errors,telemetry},null,2));const failures=checks.filter(c=>!c.pass);console.log(`SUMMARY ${checks.length-failures.length}/${checks.length} checks passed; browser closed`);process.exitCode=failures.length?1:0;}})();
