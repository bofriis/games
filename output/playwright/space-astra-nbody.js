// Browser integration checks for the coupled Solar System worker; no dependencies installed.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const target=pathToFileURL(path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html')).href;
const checks=[],errors=[],requests=[];
const norm=v=>Math.hypot(...v),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(v,s)=>v.map(x=>x*s);
const finite=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const near=(a,b,absolute=1e-6,relative=1e-10)=>finite(a)&&finite(b)&&norm(sub(a,b))<=absolute+relative*Math.max(norm(a),norm(b));
const nbody=s=>s.nbody||s.encounter.nbody;
const bodyMap=value=>Array.isArray(value)?Object.fromEntries(value.map(b=>[b.id,b])):value;
function check(name,pass,evidence){checks.push({name,pass:!!pass,evidence});console.log(`${pass?'PASS':'FAIL'} ${name}: ${JSON.stringify(evidence)}`);}
async function snapshot(page){return page.evaluate(()=>window.solAtlasDiagnostics());}
async function start(page){await page.locator('#encounterRun').click();return snapshot(page);}
async function waitReady(page){
 await page.waitForFunction(()=>{const s=window.solAtlasDiagnostics(),n=s.nbody||s.encounter.nbody;return n&&!n.computing&&n.frames>0;},null,{timeout:90000});
 return snapshot(page);
}
async function scrub(page,progress){
 await page.locator('#encounterProgress').evaluate((el,value)=>{el.value=String(value);el.dispatchEvent(new Event('input',{bubbles:true}));},progress);
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 return snapshot(page);
}
async function maximum(page){return page.evaluate(()=>{const n=window.solAtlasDiagnostics().nbody;return n.reachedSeconds/n.requestedSeconds;});}
function summary(s){const n=nbody(s);return {generation:n.generation,computing:n.computing,phase:n.phase,status:n.status,progress:n.progress,timeSeconds:n.timeSeconds,requestedSeconds:n.requestedSeconds,reachedSeconds:n.reachedSeconds,frames:n.frames,steps:n.steps,collision:n.collision};}
async function main(){
 const browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),page=await context.newPage();
  let workersCreated=0,workersClosed=0;
  page.on('worker',worker=>{workersCreated++;worker.on('close',()=>workersClosed++);});
  page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
  await page.goto(target);await page.waitForFunction(()=>document.getElementById('boot').classList.contains('done'));
  await page.locator('#encounterToggle').click();
  const launchAtlas=await snapshot(page),naturalIds=Object.keys(launchAtlas.bodies);
  check('N-body launch defaults to the Solar System stellar encounter',await page.locator('#encounterPreset').inputValue()==='solar-intruder', {preset:await page.locator('#encounterPreset').inputValue(),naturalBodyCount:naturalIds.length});

  // Cancel before any visible computed frame; pending work must never return as an old run.
  let s=await start(page),generation=nbody(s).generation;
  const wasComputing=nbody(s).computing;
  await page.locator('#encounterClear').click();s=await snapshot(page);
  check('Clear cancels a pending worker before a computed frame exists',wasComputing&&!nbody(s).computing&&!s.encounter.visible&&nbody(s).generation>generation,{startedGeneration:generation,after:summary(s),workersCreated,workersClosed});

  s=await start(page);generation=nbody(s).generation;
  await page.locator('#encounterPreset').selectOption('asteroid');s=await snapshot(page);
  check('reconfiguring an active worker invalidates its generation',!nbody(s).computing&&!s.encounter.visible&&nbody(s).generation>generation,{startedGeneration:generation,after:summary(s)});
  await page.locator('#encounterPreset').selectOption('solar-intruder');
  s=await start(page);generation=nbody(s).generation;
  await page.locator('#epochForward').click();s=await snapshot(page);
  check('UTC epoch change cancels pending initial conditions',!nbody(s).computing&&!s.encounter.visible&&nbody(s).generation>generation&&s.simDay===launchAtlas.simDay+1,{startedGeneration:generation,after:summary(s),simDay:s.simDay});
  await page.locator('#epochBack').click();

  // The worker computes both with-visitor and no-visitor histories at the same times.
  await page.evaluate(()=>{window.__nbodyHeartbeat={ticks:0,maxGap:0,last:performance.now()};window.__nbodyHeartbeatTimer=setInterval(()=>{const h=window.__nbodyHeartbeat,t=performance.now();h.ticks++;h.maxGap=Math.max(h.maxGap,t-h.last);h.last=t;},50);});
  const startedAt=Date.now();s=await start(page);generation=nbody(s).generation;
  const computingSnapshot=s;
  const labelState=await page.locator('#labelsToggle').getAttribute('aria-pressed');
  await page.locator('#labelsToggle').click();
  const responsiveControl=await page.locator('#labelsToggle').getAttribute('aria-pressed')!==labelState;
  await page.locator('#labelsToggle').click();
  s=await waitReady(page);
  const heartbeat=await page.evaluate(()=>{clearInterval(window.__nbodyHeartbeatTimer);return window.__nbodyHeartbeat;});
  check('worker computation keeps browser controls and main-thread heartbeat responsive',nbody(computingSnapshot).computing&&responsiveControl&&workersCreated>=4&&heartbeat.ticks>1,{workersCreated,workersClosed,heartbeat,elapsedMs:Date.now()-startedAt});
  check('only the latest launch generation becomes ready',nbody(s).generation===generation&&!nbody(s).computing,{generation,after:summary(s)});
  check('physical scale is enforced with amplification unavailable',await page.locator('#scaleToggle').getAttribute('aria-pressed')==='true'&&await page.locator('#encounterVisualScale').inputValue()==='1'&&await page.locator('#encounterVisualScale').isDisabled(),{scale:await page.locator('#scaleToggle').getAttribute('aria-pressed'),visual:await page.locator('#encounterVisualScale').inputValue()});
  const terminal=summary(s),max=await maximum(page),initial=bodyMap(nbody(s).initialBodies);
  check('all natural bodies and the visitor are included in one integrated state',naturalIds.length===36&&nbody(s).bodyIds.length===naturalIds.length+1&&[...naturalIds,'visitor'].every(id=>nbody(s).bodyIds.includes(id)&&initial[id]),{ids:nbody(s).bodyIds});
  s=await scrub(page,0);
  check('T minus H matches worker initial conditions for every integrated body',Object.entries(nbody(s).currentBodies).every(([id,b])=>near(b.positionKm,initial[id].positionKm)&&near(b.velocityKmS,initial[id].velocityKmS)),summary(s));
  check('available timeline reports requested and reached physical duration honestly',max>0&&max<=1&&Math.abs(max-terminal.reachedSeconds/terminal.requestedSeconds)<1e-9&&terminal.frames>1&&Number.isFinite(terminal.reachedSeconds),{terminal,max,step:await page.locator('#encounterProgress').getAttribute('step'),statusText:await page.locator('#encounterState').innerText()});
  s=await scrub(page,max*.68);
  const live=nbody(s),current=live.currentBodies;
  check('every integrated body has finite live and control position and velocity',Object.values(current).every(b=>finite(b.positionKm)&&finite(b.velocityKmS)&&finite(b.baselinePositionKm)&&finite(b.baselineVelocityKmS)&&finite(b.displayedRenderPosition)),{timeSeconds:live.timeSeconds,count:Object.keys(current).length});
  const planets=['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune'];
  const response=Object.fromEntries(planets.map(id=>[id,{shiftKm:current[id].shiftKm,deltaVMS:current[id].deltaVMS,solarRelativeShiftKm:norm(sub(sub(current[id].positionKm,current.sun.positionKm),sub(current[id].baselinePositionKm,current.sun.baselinePositionKm)))}]));
  check('passing star perturbs inner and outer planets relative to their control and moving Sun',planets.every(id=>response[id].shiftKm>1&&response[id].deltaVMS>1e-5&&response[id].solarRelativeShiftKm>1),response);
  check('Sun and moons participate in the same evolving dynamics',current.sun.shiftKm>1&&current.moon.shiftKm>1&&current.io.shiftKm>1&&norm(sub(current.sun.positionKm,initial.sun.positionKm))>1,{sun:current.sun.shiftKm,moon:current.moon.shiftKm,io:current.io.shiftKm});
  const ratioCandidates=naturalIds.filter(id=>id!=='sun').map(id=>norm(sub(current[id].displayedRenderPosition,current.sun.displayedRenderPosition))/norm(sub(current[id].positionKm,current.sun.positionKm)));
  const units=live.renderUnitsPerKm;
  check('rendered Sun, planets and moons use the same physical positions and one kilometre scale',units>0&&naturalIds.every(id=>near(s.bodies[id].displayedRenderPosition,current[id].displayedRenderPosition,1e-7)&&near(sub(current[id].displayedRenderPosition,current.sun.displayedRenderPosition),mul(sub(current[id].positionKm,current.sun.positionKm),units),1e-6)),{renderUnitsPerKm:units,scaleSpread:Math.max(...ratioCandidates)-Math.min(...ratioCandidates)});
  check('actual model transforms and light-source geometry use the integrated state',naturalIds.every(id=>near(s.bodies[id].modelRenderPosition,current[id].displayedRenderPosition,1e-5,1e-6)&&near(s.bodies[id].lightingPositionKm,current[id].positionKm)),{modelMaxDifference:Math.max(...naturalIds.map(id=>norm(sub(s.bodies[id].modelRenderPosition,current[id].displayedRenderPosition))))});
  check('atlas launch ephemerides remain immutable during simulation',naturalIds.every(id=>near(s.bodies[id].physicalPositionKm,launchAtlas.bodies[id].physicalPositionKm)),{simDay:s.simDay,launchDay:launchAtlas.simDay});
  const observedDistance=norm(sub(current.moon.positionKm,current.earth.positionKm));
  check('Observation desk measures the same integrated Earth and Moon positions',s.observation.originId==='earth'&&s.observation.targetId==='moon'&&Math.abs(s.observation.distanceKm-observedDistance)<1e-5,{reported:s.observation.distanceKm,integrated:observedDistance,model:s.observation.model});
  const craftId=await page.locator('#measureTarget optgroup').last().locator('option').first().getAttribute('value');
  await page.locator('#measureTarget').selectOption(craftId);s=await snapshot(page);
  check('Observation desk never combines atlas spacecraft with another encounter epoch',s.observation===null&&/not integrated/.test(await page.locator('#measureContext').innerText())&&await page.locator('#measureView').isDisabled(),{target:craftId,measurement:s.observation,context:await page.locator('#measureContext').innerText()});
  await page.locator('#measureTarget').selectOption('moon');s=await snapshot(page);
  const timeBefore=live.timeSeconds,positionBefore=current.earth.positionKm,modeBefore=s.encounter.cameraMode;
  await page.locator('#encounterSystemView').click();s=await snapshot(page);
  check('camera toggles preserve the same integrated clock and physical state',s.encounter.cameraMode!==modeBefore&&nbody(s).timeSeconds===timeBefore&&near(nbody(s).currentBodies.earth.positionKm,positionBefore),{before:modeBefore,after:s.encounter.cameraMode,timeSeconds:nbody(s).timeSeconds});
  await page.locator('#encounterSystemView').click();
  const a=await scrub(page,max*.3999),b=await scrub(page,max*.4001),dt=nbody(b).timeSeconds-nbody(a).timeSeconds;
  const continuity=Object.fromEntries(naturalIds.map(id=>[id,{distanceKm:norm(sub(nbody(b).currentBodies[id].positionKm,nbody(a).currentBodies[id].positionKm)),travelBoundKm:Math.max(norm(nbody(a).currentBodies[id].velocityKmS),norm(nbody(b).currentBodies[id].velocityKmS))*dt*1.1+.1}]));
  check('scrubbing nearby moments follows continuous all-body trajectories',dt>0&&Object.values(continuity).every(v=>v.distanceKm<=v.travelBoundKm),{dt,worstRatio:Math.max(...Object.values(continuity).map(v=>v.distanceKm/v.travelBoundKm))});
  await scrub(page,max*.2);await page.locator('#encounterRun').focus();await page.keyboard.press('Enter');
  await page.waitForFunction(p=>window.solAtlasDiagnostics().encounter.progress>p,max*.2,{timeout:15000});
  await page.keyboard.press('Enter');s=await snapshot(page);
  check('keyboard run and pause advance the integrated clock without restarting',nbody(s).generation===generation&&s.encounter.phase==='paused'&&s.encounter.progress>max*.2,{after:summary(s),phase:s.encounter.phase});
  s=await scrub(page,max);
  check('timeline endpoint reaches the exact final computed sample',Math.abs(nbody(s).timeSeconds-terminal.reachedSeconds)<1e-5&&s.encounter.phase===(terminal.status==='completed'?'complete':'limited'),{terminal,after:summary(s),sliderValue:await page.locator('#encounterProgress').inputValue()});
  await page.locator('#encounterRun').click();s=await snapshot(page);
  check('replay reuses the computed path from its physical start',nbody(s).generation===generation&&s.encounter.progress<max&&s.encounter.visible,summary(s));
  await page.locator('#encounterRun').click();await scrub(page,max*.35);
  if((await snapshot(page)).encounter.cameraMode!=='system')await page.locator('#encounterSystemView').click();
  await page.locator('#encounterHeading').scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.getElementById('encounterVisitorLabel').classList.contains('visible'));
  await page.screenshot({path:path.join(__dirname,'space-astra-nbody-desktop.png'),fullPage:true});
  fs.writeFileSync(path.join(__dirname,'space-astra-nbody-state.json'),JSON.stringify({terminal,response,conservation:nbody(s).conservation},null,2));
  await page.locator('#encounterSystemView').click();await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await page.locator('#encounterHeading').scrollIntoViewIfNeeded();
  await page.screenshot({path:path.join(__dirname,'space-astra-nbody-target.png'),fullPage:true});
  check('passing-star label remains visible in whole-system and target views',await page.locator('#encounterVisitorLabel').evaluate(el=>el.classList.contains('visible')),{label:await page.locator('#encounterVisitorLabel').innerText(),mode:(await snapshot(page)).encounter.cameraMode});
  for(const width of [390,320]){
   await page.setViewportSize({width,height:844});
   if(await page.locator('#detailPanel').getAttribute('aria-hidden')==='true')await page.locator('#encounterToggle').click();
   await page.locator('#encounterExport').scrollIntoViewIfNeeded();
   const layout=await page.evaluate(()=>{const panel=document.getElementById('detailPanel').getBoundingClientRect(),timeline=document.querySelector('.timeline').getBoundingClientRect();return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,panelBottom:panel.bottom,timelineTop:timeline.top,buttons:[...document.querySelectorAll('.encounter-actions button')].map(el=>{const r=el.getBoundingClientRect();return {id:el.id,left:r.left,right:r.right,top:r.top,bottom:r.bottom};})};});
   check(`${width}px N-body controls fit the drawer and remain above the timeline`,layout.scrollWidth<=width&&layout.timelineTop-layout.panelBottom>=8&&layout.buttons.every(b=>b.left>=0&&b.right<=width&&b.top>=0&&b.bottom<=844),layout);
   await page.screenshot({path:path.join(__dirname,`space-astra-nbody-mobile-${width}.png`),fullPage:true});
  }
  await page.setViewportSize({width:1440,height:1000});
  await page.locator('#encounterClear').click();s=await snapshot(page);
  check('Clear restores the launch atlas and discards computed paths',!s.encounter.visible&&!nbody(s).computing&&naturalIds.every(id=>near(s.bodies[id].physicalPositionKm,launchAtlas.bodies[id].physicalPositionKm)&&near(s.bodies[id].displayedRenderPosition,s.bodies[id].position)),summary(s));
  await page.locator('#encounterPreset').selectOption('comet');await start(page);s=await waitReady(page);
  s=await scrub(page,await maximum(page));
  const collision=nbody(s).collision,ids=collision?.ids||collision?.bodyIds||[],branch=collision?.branch==='baseline'?'baselinePositionKm':'positionKm';
  const separation=ids.length===2?norm(sub(nbody(s).currentBodies[ids[0]][branch],nbody(s).currentBodies[ids[1]][branch])):NaN;
  check('first finite-radius contact stops the entire coupled timeline',nbody(s).status==='contact'&&collision&&ids.includes('visitor')&&s.encounter.phase==='limited'&&Math.abs(separation-collision.contactDistanceKm)<.001&&nbody(s).timeSeconds===nbody(s).reachedSeconds,{after:summary(s),separation});
  check('contact truncation names the bodies and does not claim the full requested window',await maximum(page)<1&&/contact/i.test(await page.locator('#encounterClock').innerText())&&!(await page.locator('#encounterState').innerText()).includes('Window complete'),{state:await page.locator('#encounterState').innerText(),clock:await page.locator('#encounterClock').innerText()});
  await page.locator('#encounterClear').click();await page.locator('#encounterPreset').selectOption('solar-intruder');await page.locator('#encounterHorizon').selectOption('30');
  // Short-window budget behavior remains explicit; long windows now resume in
  // bounded intervals and have their own full-window streaming regression.
  await page.evaluate(()=>{const OriginalWorker=window.Worker;window.Worker=class extends OriginalWorker{postMessage(input,...rest){super.postMessage({...input,maxSteps:20},...rest);}};});
  await start(page);s=await waitReady(page);s=await scrub(page,await maximum(page));
  const limited=nbody(s),limitedClock=await page.locator('#encounterClock').innerText();
  check('bounded computation reports a partial requested window with its actual stop reason',['storage-limit','step-limit','time-limit'].includes(limited.status)&&limited.reachedSeconds>0&&limited.reachedSeconds<limited.requestedSeconds&&Math.abs(limited.timeSeconds-limited.reachedSeconds)<1e-5&&s.encounter.phase==='limited'&&limitedClock.toLowerCase().includes(limited.status.replaceAll('-',' ')),{after:summary(s),clock:limitedClock,max:await maximum(page)});
  check('budget-limited endpoint remains scrubbable without invented future states',Math.abs(await maximum(page)-limited.reachedSeconds/limited.requestedSeconds)<1e-12&&Math.abs(Number(await page.locator('#encounterProgress').inputValue())-await maximum(page))<1e-12&&limited.timeSeconds===limited.reachedSeconds,{timeSeconds:limited.timeSeconds,reachedSeconds:limited.reachedSeconds,requestedSeconds:limited.requestedSeconds});
  check('standalone N-body integration requires no network requests and reports no runtime errors',requests.length===0&&errors.length===0,{requests,errors});
  await context.close();
 }finally{await browser.close();}
 const failed=checks.filter(c=>!c.pass);console.log(`SUMMARY ${checks.length-failed.length}/${checks.length} checks passed`);process.exitCode=failed.length?1:0;
}
main().catch(e=>{console.error(e);process.exitCode=2;});
