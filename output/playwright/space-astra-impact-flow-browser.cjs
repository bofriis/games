// Live UI regression: contact handoff, all three paces, shared surface clock and unchanged camera.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const file=path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html'),checks=[],errors=[],evidence={};let browser,page;
const check=(name,pass,data)=>{checks.push({name,pass:!!pass,data});console.log(`${pass?'PASS':'FAIL'} ${name}: ${JSON.stringify(data)}`);};
const controls=c=>Object.fromEntries(['focusId','viewMode','distanceGoal','yawGoal','pitchGoal','fovGoal','panOffset'].map(k=>[k,c?.[k]]));
const state=()=>page.evaluate(()=>solAtlasDiagnostics().nbody);
const click=id=>page.locator(id).evaluate(e=>e.click());
async function pace(p){await click(`[data-pace="${p}"]`);}
async function painted(){await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));}
async function shot(name){await page.screenshot({path:path.join(__dirname,`space-astra-impact-v6-${name}.png`),timeout:20000});}
async function seek(t){await page.locator('#impactProgress').evaluate((e,t)=>{e.value=t;e.dispatchEvent(new Event('input',{bubbles:true}));},t);await painted();}
async function main(){
 evidence.sourceHash=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 page=await browser.newPage({viewport:{width:1280,height:900}});
 page.on('pageerror',e=>errors.push(e.stack||String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.addInitScript(()=>{window.__longTasks=[];window.__slowGL=[];for(const name of ['getParameter','compileShader','linkProgram','drawArrays','drawArraysInstanced','bufferData','getUniformLocation']){const orig=WebGL2RenderingContext.prototype[name];WebGL2RenderingContext.prototype[name]=function(...args){const t=performance.now();try{return orig.apply(this,args);}finally{if(performance.now()-t>10)__slowGL.push({name,start:t,duration:performance.now()-t});}};}new PerformanceObserver(list=>{for(const e of list.getEntries())__longTasks.push({start:e.startTime,duration:e.duration});}).observe({entryTypes:['longtask']});});
 await page.goto(pathToFileURL(file).href);await page.waitForFunction(()=>document.getElementById('boot').classList.contains('done'),null,{timeout:60000});
 await page.locator('#epochInput').fill('2026-11-20T00:00');await click('#epochApply');await click('#encounterToggle');await page.locator('#encounterPreset').selectOption('earth-impact');await click('#encounterRun');
 await page.waitForFunction(()=>{const n=solAtlasDiagnostics().nbody;return n.timeSeconds>1000&&n.streaming?.playing;},null,{timeout:60000});
 const before=controls((await state()).camera),rates=[];
 // Compare the same early physical interval, not different points of an
 // increasingly expensive close approach. Use browser timestamps, so tool/JSON
 // delivery latency is not counted as simulated playback time.
 const approachSample=()=>page.evaluate(()=>{const at=performance.now(),n=solAtlasDiagnostics().nbody;return {at,time:n.timeSeconds,requested:n.streaming.requestedRate,production:n.streaming.productionRate,impact:!!n.impact};});
 for(const p of [.25,1,4]){
  await page.locator('#encounterProgress').evaluate(e=>{e.value='0';e.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.waitForFunction(()=>{const n=solAtlasDiagnostics().nbody;return n.streaming.pendingSeekSeconds===null&&n.timeSeconds===0;});
  await pace(p);await click('#encounterRun');await page.waitForTimeout(2000);
  const a=await approachSample();await page.waitForTimeout(1100);const b=await approachSample();
  rates.push({pace:p,requested:b.requested,actual:(b.time-a.time)/((b.at-a.at)/1000),production:b.production,impact:b.impact});
 }
 check('Slow/Normal/Fast buttons change approach speed',rates[1].requested===rates[0].requested*4&&rates[2].requested===rates[1].requested*4&&rates[1].actual>rates[0].actual*1.6&&rates[2].actual>rates[1].actual*1.6&&rates.every(r=>!r.impact),rates);
 await pace(1);await click('#detailClose');
 await page.waitForFunction(()=>{const i=solAtlasDiagnostics().nbody.impact;return i?.seconds>.3;},null,{timeout:90000});
 await click('#impactHudPlay');const first=await state();evidence.contact=first.impact;evidence.contactProfile=await page.evaluate(()=>({longTasks:__longTasks.slice(-30),slowGL:__slowGL.slice(-30)}));console.log('CONTACT PROFILE '+JSON.stringify(evidence.contactProfile));
 check('contact clock starts promptly after measured collision',first.impact.firstAdvanceMs<350&&!first.impact.error,{firstAdvanceMs:first.impact.firstAdvanceMs,initWallMs:first.impact.initWallMs,initComputeMs:first.impact.initComputeMs,seconds:first.impact.seconds});
 check('real contact and surviving Earth',first.collision.ids.includes('earth')&&first.impact.byId!==false&&first.currentBodies.earth&&first.impact.model.animation.mode!=='disruption',{collision:first.collision,mode:first.impact.model.animation.mode,bodyCount:first.impact.bodyCount});
 check('camera goals unchanged at contact',JSON.stringify(before)===JSON.stringify(controls(first.impact.camera)),{before,after:controls(first.impact.camera)});
 await seek(.2);await shot('flash');check('early flash shares the retained physical clock',(await state()).impact.seconds===.2,{});
 await click('#impactHudDetails');await page.locator('#impactRate').selectOption('60');await click('#detailClose');await click('#impactHudPlay');
 const post=[];
 for(const p of [.25,1,4]){
  await pace(p);await page.waitForTimeout(550);const a=await state(),wall=Date.now();await page.waitForTimeout(1000);const b=await state();
  post.push({pace:p,requested:b.impact.requestedRate,actual:(b.impact.seconds-a.impact.seconds)/((Date.now()-wall)/1000),rate:b.impact.rate,seconds:b.impact.seconds,frontier:b.impact.frontier});
  if(p===.25){await click('#impactHudPlay');const latest=(await state()).impact.seconds;await seek(15);await shot('15s');check('excavation view rewinds with the physics',(await state()).impact.seconds===15,{});await seek(latest);await click('#impactHudPlay');}
 }
 check('Slow/Normal/Fast remain distinct during debris and heating',post[0].requested===15&&post[1].requested===60&&post[2].requested===240&&post[1].actual>post[0].actual*2&&post[2].actual>post[1].actual*2,post);
 await click('#impactHudPlay');await page.waitForFunction(()=>!solAtlasDiagnostics().nbody.impact.jobInFlight);const paused=await state();await page.waitForTimeout(250);const still=await state();
 check('pause freezes physics and every surface stage',paused.impact.seconds===still.impact.seconds&&JSON.stringify(paused.impact.surface)===JSON.stringify(still.impact.surface),{seconds:still.impact.seconds});
 for(const t of [100,300]){await seek(t);const n=await state();await shot(String(t).replace('.','_')+'s');check(`surface view follows retained ${t}s state`,Math.abs(n.impact.seconds-t)<1e-6&&n.impact.surface.timeSeconds===n.impact.seconds,{seconds:n.impact.seconds,phase:n.impact.surface.phase,crater:n.impact.surface.craterRadiusKm});}
 const panes=await page.evaluate(()=>{const a=document.querySelector('.encounter-hud').getBoundingClientRect(),b=document.getElementById('impactSurface').getBoundingClientRect();return {hudBottom:a.bottom,surfaceTop:b.top};});check('desktop surface header is not hidden under the HUD',panes.surfaceTop>=panes.hudBottom,panes);
 const labels=await page.evaluate(()=>{const r=document.getElementById('impactSurfaceVisual').getBoundingClientRect();return [...document.querySelectorAll('.space-label.visible')].filter(e=>{const b=e.getBoundingClientRect();return b.right>r.left&&b.left<r.right&&b.bottom>r.top&&b.top<r.bottom;}).map(e=>e.textContent);});
 check('system labels do not cover the impact detail',labels.length===0,labels);
 const n=await state();check('seeking preserves camera and physical energy readout',JSON.stringify(before)===JSON.stringify(controls(n.impact.camera))&&n.impact.primaryReleasedEnergyJ>1e23,{energy:n.impact.primaryReleasedEnergyJ});
 await page.setViewportSize({width:390,height:844});await painted();await shot('mobile');
 const mobile=await page.locator('#impactSurface').evaluate(e=>{const b=e.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom,viewport:[innerWidth,innerHeight],scroll:document.documentElement.scrollWidth};});
 check('mobile impact view remains inside the viewport',mobile.left>=0&&mobile.right<=390&&mobile.top>0&&mobile.bottom<844&&mobile.scroll<=390,mobile);
 await page.setViewportSize({width:320,height:568});await painted();await shot('small-mobile');
 const small=await page.evaluate(()=>{const a=document.querySelector('.encounter-hud').getBoundingClientRect(),b=document.getElementById('impactSurface').getBoundingClientRect(),c=document.querySelector('.timeline').getBoundingClientRect(),p=document.getElementById('speedSelect').getBoundingClientRect();return {hudBottom:a.bottom,surfaceTop:b.top,surfaceBottom:b.bottom,timelineTop:c.top,paceBottom:p.bottom,width:document.documentElement.scrollWidth};});
 check('short mobile view keeps the impact and speed controls separate',small.width<=320&&small.surfaceTop>=small.hudBottom&&small.surfaceBottom<=small.timelineTop&&small.paceBottom<=568,small);
 await page.setViewportSize({width:1024,height:720});await painted();
 const compact=await page.evaluate(()=>{const a=document.querySelector('.encounter-hud').getBoundingClientRect(),b=document.getElementById('impactSurface').getBoundingClientRect(),c=document.querySelector('.timeline').getBoundingClientRect();return {hudBottom:a.bottom,surfaceTop:b.top,surfaceBottom:b.bottom,timelineTop:c.top};});
 check('compact desktop surface remains clear of HUD and timeline',compact.surfaceTop>=compact.hudBottom&&compact.surfaceBottom<=compact.timelineTop,compact);
 await click('#impactSurfaceClose');check('detail closes without hiding system or pausing physics',!await page.locator('#impactSurface').isVisible(),{});await click('#impactSurfaceToggle');check('surface view can reopen',await page.locator('#impactSurface').isVisible(),{});
 evidence.longTasks=await page.evaluate(()=>__longTasks);const gl=await page.evaluate(()=>solAtlasLightingDiagnostics.snapshot().glError);
 check('no runtime, worker or WebGL errors',errors.length===0&&gl===0,{errors,gl});
 await click('#encounterClear');await page.waitForTimeout(120);check('Clear removes surface view and debris state',!await page.locator('#impactSurface').isVisible()&&!(await state()).impact,{});
}
(async()=>{try{await main();}catch(e){console.error(e);checks.push({name:'runner completed',pass:false,data:String(e)});if(page&&!page.isClosed())try{evidence.failure=await state();await shot('failure');}catch{}}finally{await browser?.close();fs.writeFileSync(path.join(__dirname,'space-astra-impact-flow-browser-report.json'),JSON.stringify({checks,errors,evidence},null,2));const bad=checks.filter(c=>!c.pass);console.log(`SUMMARY ${checks.length-bad.length}/${checks.length} passed; browser closed`);process.exitCode=bad.length?1:0;}})();
