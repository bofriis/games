// Signed encounter time: T-H initial states, nominal T0 midpoint, and T+H window.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const target=pathToFileURL(path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html')).href;
const DAY=86400,AU=149597870.7,H=365.256*DAY,T0='2030-01-01T00:00';
const checks=[],errors=[];
const norm=v=>Math.hypot(...v),sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const near=(a,b,tolerance=.1)=>norm(sub(a,b))<=tolerance;
function check(name,pass,evidence){checks.push({name,pass:!!pass,evidence});console.log(`${pass?'PASS':'FAIL'} ${name}: ${JSON.stringify(evidence)}`);}
async function snapshot(page){return page.evaluate(()=>window.solAtlasDiagnostics());}
async function epoch(page,value){await page.locator('#epochInput').fill(value);await page.locator('#epochApply').click();return snapshot(page);}
async function scrub(page,value){await page.locator('#encounterProgress').evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}));},value);await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));return snapshot(page);}
async function open(browser,limited=false){
 const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),page=await context.newPage();
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 if(limited)await page.addInitScript(()=>{const OriginalWorker=window.Worker;window.Worker=class extends OriginalWorker{postMessage(value,...rest){super.postMessage(value&&Array.isArray(value.bodies)?{...value,maxSteps:20}:value,...rest);}};});
 await page.goto(target);await page.waitForFunction(()=>document.getElementById('boot').classList.contains('done'));await epoch(page,T0);await page.locator('#encounterToggle').click();
 return {context,page};
}
async function ready(page){await page.waitForFunction(()=>{const n=window.solAtlasDiagnostics().nbody;return !n.computing&&n.frames>0;},null,{timeout:100000});if((await snapshot(page)).encounter.phase==='running')await page.locator('#encounterRun').click();return snapshot(page);}
function clockSummary(s){const n=s.nbody;return {phase:n.phase,status:n.status,elapsed:n.timeSeconds,signed:n.encounterTimeSeconds,offset:n.referenceOffsetSeconds,requested:n.requestedSeconds,reached:n.reachedSeconds,startEpochDay:n.startEpochDay,referenceEpochDay:n.referenceEpochDay,currentEpochDay:n.currentEpochDay,atlasEpochDay:s.simDay};}
async function main(){
 const browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 try{
  let {context,page}=await open(browser),anchor=await snapshot(page);
  // Independently observe the atlas on either side of the sub-minute start epoch.
  // Linear interpolation over one minute introduces <0.1 km error for these bodies.
  const startMs=Date.parse(T0+'Z')-H*1000,lowerMs=Math.floor(startMs/60000)*60000,upperMs=lowerMs+60000,weight=(startMs-lowerMs)/60000;
  const lower=await epoch(page,new Date(lowerMs).toISOString().slice(0,16)),upper=await epoch(page,new Date(upperMs).toISOString().slice(0,16));
  await epoch(page,T0);
  const referenceIds=['mercury','earth','moon','mars'],expected=Object.fromEntries(referenceIds.map(id=>[id,lower.bodies[id].physicalPositionKm.map((v,i)=>v+(upper.bodies[id].physicalPositionKm[i]-v)*weight)]));
  await page.locator('#encounterRun').click();let s=await snapshot(page),n=s.nbody,initial=Object.fromEntries(n.initialBodies.map(b=>[b.id,b]));
  check('one-year option requests one year before and one year after nominal T0',Math.abs(n.referenceOffsetSeconds-H)<1e-6&&Math.abs(n.requestedSeconds-2*H)<1e-6&&Math.abs(n.startEpochDay-(anchor.simDay-H/DAY))<1e-10&&n.referenceEpochDay===anchor.simDay&&n.requestedEpochDay===anchor.simDay,clockSummary(s));
  const ephemerisErrors=Object.fromEntries(referenceIds.map(id=>[id,norm(sub(initial[id].positionKm,expected[id]))]));
  check('initial planets and Moon use the ephemeris at T-H',referenceIds.every(id=>near(initial[id].positionKm,expected[id])),{ephemerisErrors,startUtc:new Date(startMs).toISOString()});
  check('initial ephemeris construction preserves the selected T0 atlas',s.simDay===anchor.simDay&&Object.keys(anchor.bodies).every(id=>near(s.bodies[id].physicalPositionKm,anchor.bodies[id].physicalPositionKm,1e-7)),{atlasEpoch:s.simDay,referenceEpoch:n.referenceEpochDay});
  const r=sub(initial.visitor.positionKm,initial.sun.positionKm),v=sub(initial.visitor.velocityKmS,initial.sun.velocityKmS),c=s.encounter.conic;
  const anomaly=Math.acosh((norm(r)/c.semiAxisKm+1)/c.eccentricity),inferredTime=-c.timeScaleSeconds*(c.eccentricity*Math.sinh(anomaly)-anomaly);
  check('visitor starts on the incoming hyperbola at exactly T-H beyond the old entry radius',dot(r,v)<0&&norm(r)>8*AU&&Math.abs(inferredTime+H)<.001,{distanceAU:norm(r)/AU,inferredTime,expectedTime:-H,radialDot:dot(r,v)});
  s=await ready(page);n=s.nbody;
  check('default signed window computes the complete two-year interval',n.status==='completed'&&n.reachedSeconds===n.requestedSeconds,clockSummary(s));
  s=await scrub(page,0);
  check('start position and signed clock represent T minus one year',s.nbody.timeSeconds===0&&s.nbody.encounterTimeSeconds===-H&&s.nbody.currentEpochDay===s.nbody.startEpochDay&&/T\s*[−-]/.test(await page.locator('#encounterClock').innerText()),{...clockSummary(s),clock:await page.locator('#encounterClock').innerText()});
  const labels={start:await page.locator('#encounterStartTime').innerText(),end:await page.locator('#encounterEndTime').innerText()};
  check('full timeline labels retain both signed requested endpoints',/[−-]/.test(labels.start)&&/\+/.test(labels.end)&&Number(await page.locator('#encounterProgress').getAttribute('max'))===1,labels);
  await page.locator('#encounterProgress').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(__dirname,'space-astra-signed-time-start.png'),fullPage:true});
  s=await scrub(page,.25);
  const response=Object.fromEntries(['sun','earth','jupiter','neptune'].map(id=>[id,{shiftKm:s.nbody.currentBodies[id].shiftKm,deltaVMS:s.nbody.currentBodies[id].deltaVMS}]));
  check('bodies genuinely respond before nominal T0',s.nbody.encounterTimeSeconds===-H/2&&Object.values(response).every(b=>b.shiftKm>0&&b.deltaVMS>0),{...clockSummary(s),response});
  await page.locator('#encounterZeroTime').click();s=await snapshot(page);
  check('nominal T0 button seeks the physical midpoint and pauses',s.nbody.timeSeconds===H&&s.nbody.encounterTimeSeconds===0&&s.encounter.progress===.5&&s.encounter.phase==='paused'&&Math.abs(s.nbody.currentEpochDay-anchor.simDay)<1e-10,clockSummary(s));
  await page.waitForFunction(()=>document.getElementById('epochNote').textContent.includes('1 January 2030'),null,{timeout:3000});
  const dateNote=await page.locator('#epochNote').innerText();
  check('integrated midpoint date equals the selected reference date',dateNote.includes('1 January 2030')&&(await page.locator('#epochInput').inputValue()).startsWith(T0),{dateNote,epochInput:await page.locator('#epochInput').inputValue(),referenceDay:s.nbody.referenceEpochDay});
  await page.screenshot({path:path.join(__dirname,'space-astra-signed-time-zero.png'),fullPage:true});
  s=await scrub(page,1);
  check('full end represents T plus one year without changing atlas T0',s.nbody.timeSeconds===2*H&&s.nbody.encounterTimeSeconds===H&&s.encounter.phase==='complete'&&s.simDay===anchor.simDay&&Math.abs(s.nbody.currentEpochDay-anchor.simDay-H/DAY)<1e-10&&/T\s*\+/.test(await page.locator('#encounterClock').innerText()),{...clockSummary(s),clock:await page.locator('#encounterClock').innerText()});
  await page.setViewportSize({width:320,height:844});await page.locator('#encounterProgress').scrollIntoViewIfNeeded();
  const layout=await page.evaluate(()=>{const el=document.getElementById('encounterZeroTime'),r=el.getBoundingClientRect();return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,button:{left:r.left,right:r.right,top:r.top,bottom:r.bottom}};});
  check('signed controls fit the 320px drawer',layout.scrollWidth<=320&&layout.button.left>=0&&layout.button.right<=320&&layout.button.top>=0&&layout.button.bottom<=844,layout);
  await page.screenshot({path:path.join(__dirname,'space-astra-signed-time-mobile.png'),fullPage:true});await page.setViewportSize({width:1440,height:1000});
  await page.locator('#encounterHorizon').selectOption('30');s=await snapshot(page);
  check('changing each-side duration clears the old run and sets a new symmetric window',!s.encounter.visible&&!s.nbody.computing&&s.nbody.frames===0&&s.nbody.referenceOffsetSeconds===30*DAY&&s.nbody.requestedSeconds===60*DAY&&s.simDay===anchor.simDay,clockSummary(s));
  await context.close();

  ({context,page}=await open(browser,true));await page.locator('#encounterRun').click();s=await ready(page);s=await scrub(page,1);n=s.nbody;
  check('bounded early stop cannot be scrubbed past the physically computed interval',n.status==='step-limit'&&n.reachedSeconds<H&&n.timeSeconds===n.reachedSeconds&&n.encounterTimeSeconds===n.reachedSeconds-H&&s.encounter.progress<.5&&Number(await page.locator('#encounterProgress').getAttribute('max'))===1,clockSummary(s));
  check('nominal T0 jump is unavailable when no T0 state was computed',await page.locator('#encounterZeroTime').isDisabled()&&n.encounterTimeSeconds<0&&s.encounter.phase==='limited',{...clockSummary(s),buttonText:await page.locator('#encounterZeroTime').innerText()});
  const before=n.timeSeconds;await page.locator('#encounterZeroTime').evaluate(el=>el.click());s=await snapshot(page);
  check('disabled nominal-time action cannot invent a future state',s.nbody.timeSeconds===before&&s.nbody.encounterTimeSeconds<0&&s.nbody.frames===n.frames,clockSummary(s));
  await page.locator('#encounterProgress').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(__dirname,'space-astra-signed-time-partial.png'),fullPage:true});
  await page.locator('#encounterClear').click();s=await snapshot(page);
  check('Clear restores the reference atlas and removes computed signed playback',!s.encounter.visible&&!s.nbody.computing&&s.nbody.frames===0&&s.simDay===anchor.simDay,clockSummary(s));
  await context.close();check('signed timeline regression has no runtime errors',errors.length===0,errors);
 }finally{await browser.close();}
 const failed=checks.filter(c=>!c.pass);console.log(`SUMMARY ${checks.length-failed.length}/${checks.length} checks passed`);process.exitCode=failed.length?1:0;
}
main().catch(e=>{console.error(e);process.exitCode=2;});
