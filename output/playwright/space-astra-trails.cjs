// Actual-file long-window trail rendering regression; no altered physics or production hooks.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const file=path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html'),DAY=86400;
const checks=[],errors=[],evidence={milestones:[]};let browser,page;
const norm=v=>Math.hypot(...v),sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
function check(name,pass,data){checks.push({name,pass:!!pass,evidence:data});console.log(`${pass?'PASS':'FAIL'} ${name}: ${JSON.stringify(data)}`);}
const wait=(predicate,arg,timeout=30000)=>page.waitForFunction(predicate,arg,{timeout,polling:40});
const snapshot=()=>page.evaluate(()=>solAtlasDiagnostics());
const trails=()=>page.evaluate(()=>Object.fromEntries(['sun','mercury','earth','mars','phobos','visitor'].map(id=>[id,solAtlasTrailDiagnostics(id)])));
async function lab(){if(await page.locator('#detailPanel').getAttribute('aria-hidden')==='true')await page.locator('#encounterToggle').click();}
async function pause(){await lab();if((await snapshot()).nbody.streaming.playing)await page.locator('#encounterRun').click();await wait(()=>!solAtlasDiagnostics().nbody.computing);return(await snapshot()).nbody;}
async function advanceTo(days){
 const started=Date.now();let reported=started;
 while(true){const n=(await snapshot()).nbody;if(n.error)throw Error(n.error);if(n.timeSeconds>=days*DAY)return n;
  if(Date.now()-started>240000)throw Error(`Did not reach ${days} days within the bounded wait; reached ${n.timeSeconds/DAY}`);
  if(Date.now()-reported>15000){console.log('PROGRESS '+JSON.stringify({elapsedDays:n.timeSeconds/DAY,wallSeconds:(Date.now()-started)/1000,rate:n.streaming.playbackRate,gaps:n.streaming.recentTrails.gaps,bytes:n.streaming.recentTrails.bytes,phase:n.phase}));reported=Date.now();}
  await page.waitForTimeout(1000);
 }
}
function parentAt(trail,time,branch){
 let i=1;while(i<trail.times.length&&trail.times[i]<time)i++;
 if(!trail.times.length||time<trail.times[0]-1e-5||i===trail.times.length)return null;
 const a=i-1,b=i,u=(time-trail.times[a])/(trail.times[b]-trail.times[a]);return trail[branch][a].map((x,k)=>x+(trail[branch][b][k]-x)*u);
}
function geometry(t,parent){
 let maxAngle=0,maxGap=0,covered=0,renderError=0;
 for(let i=0;i<t.times.length;i++){
  for(const branch of ['actual','baseline'])for(let k=0;k<3;k++)renderError=Math.max(renderError,Math.abs(t['rendered'+(branch==='actual'?'Actual':'Baseline')][i*3+k]-Math.fround(t[branch][i][k]*t.renderUnitsPerKm)));
  if(!i)continue;maxGap=Math.max(maxGap,t.times[i]-t.times[i-1]);
  for(const branch of ['actual','baseline']){const p=parentAt(parent,t.times[i-1],branch),q=parentAt(parent,t.times[i],branch);if(!p||!q)continue;const a=sub(t[branch][i-1],p),b=sub(t[branch][i],q);maxAngle=Math.max(maxAngle,Math.acos(Math.max(-1,Math.min(1,dot(a,b)/(norm(a)*norm(b)))))*180/Math.PI);covered++;}
 }
 return {count:t.count,maxGapDays:maxGap/DAY,maxAngleDegrees:maxAngle,parentCoveredSegments:covered,renderError,spanDays:(t.times.at(-1)-t.times[0])/DAY};
}
function trailChecks(label,n,all){
 const bad=[];let endpointError=0;
 for(const [id,t]of Object.entries(all)){
  if(t.count<1||t.count>513||t.times.length!==t.count||t.actual.length!==t.count||t.baseline.length!==t.count||t.renderedActual.length!==3*t.count||t.renderedBaseline.length!==3*t.count)bad.push(id+':layout');
  if(t.times.some((time,i)=>time>n.timeSeconds+1e-5||i&&time<=t.times[i-1]))bad.push(id+':time');
  if(Math.abs(t.times.at(-1)-n.timeSeconds)>1e-5)bad.push(id+':endpoint time');
  if([...t.actual.flat(),...t.baseline.flat(),...t.renderedActual,...t.renderedBaseline].some(x=>!Number.isFinite(x)))bad.push(id+':nonfinite');
  endpointError=Math.max(endpointError,norm(sub(t.actual.at(-1),n.currentBodies[id].positionKm)),norm(sub(t.baseline.at(-1),n.currentBodies[id].baselinePositionKm)));
 }
 check(`${label}: drawn trails are finite, past-only and end at actual/control physical positions`,!bad.length&&endpointError<.001,{bad,endpointErrorKm:endpointError,timeSeconds:n.timeSeconds});
 const mercury=geometry(all.mercury,all.sun),moonGap=Math.max(...all.phobos.times.slice(1).map((t,i)=>t-all.phobos.times[i]));
 check(`${label}: Mercury resolves smooth arcs instead of the old15-day chords`,mercury.count>80&&mercury.maxAngleDegrees<5&&mercury.maxGapDays<2&&mercury.parentCoveredSegments>20&&mercury.renderError===0,mercury);
 check(`${label}: fast Phobos history is also resolved and bounded`,all.phobos.count<=513&&all.phobos.count>50&&moonGap<600,{count:all.phobos.count,maxGapSeconds:moonGap,spanDays:(all.phobos.times.at(-1)-all.phobos.times[0])/DAY});
 const s=n.streaming.recentTrails;
 check(`${label}: all37 trail rings stay within fixed storage without forward gaps`,s.capacityPerBody===512&&s.storedPoints.length===37&&s.storedPoints.every(p=>p.count<=512)&&s.bytes>0&&s.bytes<3*1024*1024&&s.gaps===0&&s.droppedIntervals===0&&s.throughTimeSeconds===n.timeSeconds,{...s,storedPoints:s.storedPoints.filter(p=>['mercury','phobos'].includes(p.id))});
}
async function seek(time){
 const total=(await snapshot()).nbody.requestedSeconds;
 const during=await page.locator('#encounterProgress').evaluate((el,value)=>{const step=el.step;el.step='any';el.value=String(value);el.dispatchEvent(new Event('input',{bubbles:true}));el.step=step;return{n:solAtlasDiagnostics().nbody,t:solAtlasTrailDiagnostics('mercury')};},time/total);
 await wait(t=>{const n=solAtlasDiagnostics().nbody;return n.streaming.pendingSeekSeconds===null&&!n.streaming.playing&&Math.abs(n.timeSeconds-t)<1e-5;},time,60000);
 return during;
}
async function main(){
 evidence.sourceHash=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 page=await browser.newPage({viewport:{width:1000,height:800},reducedMotion:'no-preference'});
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(pathToFileURL(file).href);await wait(()=>document.getElementById('boot').classList.contains('done'),null,60000);
 await page.locator('#epochInput').fill('2027-03-07T23:27');await page.locator('#epochApply').click();await page.locator('#encounterToggle').click();
 await page.locator('#encounterPreset').selectOption('solar-intruder');await page.locator('#encounterVisitor').selectOption('halley');await page.locator('#encounterPassage').selectOption('custom');await page.locator('#encounterHorizon').selectOption('3652.56');
 const started=Date.now();await page.locator('#encounterRun').click();await advanceTo(90);let n=await pause(),all=await trails();
 evidence.first={timeSeconds:n.timeSeconds,wallSeconds:(Date.now()-started)/1000,thermal:n.climate.earth,currentBodies:n.currentBodies,trails:all};evidence.milestones.push({elapsedDays:n.timeSeconds/DAY,wallSeconds:(Date.now()-started)/1000,storage:n.streaming.recentTrails});
 console.log('FIRST_ORBIT '+JSON.stringify({elapsedDays:n.timeSeconds/DAY,wallSeconds:(Date.now()-started)/1000,errors,gaps:n.streaming.recentTrails.gaps,playbackRate:n.streaming.playbackRate}));
 trailChecks('After one Mercury orbit',n,all);
 const initial=JSON.stringify(n.initialBodies),generation=n.generation,earlyTime=n.timeSeconds,earlyBodies=n.currentBodies,earlyThermal=n.climate.earth,bytes=n.streaming.recentTrails.bytes;
 await page.locator('#encounterRun').click();await advanceTo(180);n=await pause();all=await trails();evidence.final={n,trails:all,wallSeconds:(Date.now()-started)/1000};
 check('the real±10-year input crosses two Mercury periods without a full-window precompute',n.requestedSeconds===7305.12*DAY&&n.timeSeconds>=180*DAY&&n.timeSeconds<n.requestedSeconds*.05&&n.status==='streaming'&&!n.collision,{requestedDays:n.requestedSeconds/DAY,elapsedDays:n.timeSeconds/DAY,wallSeconds:(Date.now()-started)/1000});
 trailChecks('After two Mercury orbits',n,all);
 check('fast-moon ring eviction does not grow history storage or alter launch physics',n.streaming.recentTrails.bytes===bytes&&n.streaming.recentTrails.storedPoints.find(p=>p.id==='phobos').discarded>0&&JSON.stringify(n.initialBodies)===initial&&n.generation===generation,{bytes,finalBytes:n.streaming.recentTrails.bytes,phobos:n.streaming.recentTrails.storedPoints.find(p=>p.id==='phobos')});
 const rows=await page.locator('#gravityTable .gravity-row').evaluateAll(rows=>rows.map(row=>[...row.children].map(c=>c.textContent)));
 const smallRows=rows.filter(r=>['Mercury','Venus','Earth','Mars'].includes(r[0]));
 check('unresolved tiny Halley differences display honest limits instead of precision noise',smallRows.length===4&&smallRows.every(r=>r[1]==='<1 mm/s'&&r[2]==='<1 m'),smallRows);
 await page.setViewportSize({width:1280,height:900});await page.locator('#objectSelect').selectOption('sun');await page.locator('#focusButton').click();
 await page.locator('#space').evaluate(el=>{for(let i=0;i<33;i++)el.dispatchEvent(new WheelEvent('wheel',{deltaY:120,bubbles:true,cancelable:true}));});await page.waitForTimeout(1800);
 await page.locator('#gravityTable').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(__dirname,'space-astra-trails-inner.png'),animations:'disabled',timeout:20000});
 const frontier=n.reachedSeconds,during=await seek(earlyTime);n=(await snapshot()).nbody;all=await trails();
 check('a pending cold seek hides old trails instead of joining unrelated times',during.n.streaming.pendingSeekSeconds!==null&&during.t.count===0&&during.t.renderedActual.length===0,{pending:during.n.streaming.pendingSeekSeconds,count:during.t.count});
 let positionError=0;for(const [id,p]of Object.entries(earlyBodies))positionError=Math.max(positionError,norm(sub(p.positionKm,n.currentBodies[id].positionKm)),norm(sub(p.baselinePositionKm,n.currentBodies[id].baselinePositionKm)));
 check('rewind preserves physical and thermal history while rebuilding only the available local trail',positionError<.1&&Math.abs(n.climate.earth.temperatureK-earlyThermal.temperatureK)<.01&&n.generation===generation&&n.reachedSeconds===frontier&&all.mercury.times.every(t=>t<=earlyTime+1e-5)&&all.mercury.times[0]>=Math.floor(earlyTime/(90*DAY))*90*DAY-1e-5,{positionErrorKm:positionError,thermalErrorK:n.climate.earth.temperatureK-earlyThermal.temperatureK,trailStart:all.mercury.times[0],timeSeconds:n.timeSeconds,frontier:n.reachedSeconds});
 const resumedAt=n.timeSeconds;await page.locator('#encounterRun').click();await wait(t=>solAtlasDiagnostics().nbody.timeSeconds>t+86400,resumedAt,60000);n=await pause();all=await trails();
 check('replay extends local trails continuously without restoring discarded future vertices',n.timeSeconds>resumedAt&&all.mercury.times.every(t=>t<=n.timeSeconds+1e-5)&&n.streaming.recentTrails.gaps===0&&n.reachedSeconds===frontier,{timeSeconds:n.timeSeconds,trailTimes:[all.mercury.times[0],all.mercury.times.at(-1)],gaps:n.streaming.recentTrails.gaps});
 await seek(0);await seek(frontier);
 const cancelled=await page.evaluate(time=>{const el=document.getElementById('encounterProgress');el.step='any';el.value=String(time/solAtlasDiagnostics().nbody.requestedSeconds);el.dispatchEvent(new Event('input',{bubbles:true}));const before=solAtlasDiagnostics().nbody;document.getElementById('encounterClear').click();return{pending:before.streaming.pendingSeekSeconds,generation:before.generation};},earlyTime);await page.waitForTimeout(300);n=(await snapshot()).nbody;
 check('Clear cancels reconstruction without reviving old trail geometry',cancelled.pending!==null&&n.phase==='idle'&&!n.computing&&n.generation>cancelled.generation&&(await page.evaluate(()=>solAtlasTrailDiagnostics('mercury').count))===0,{cancelled,phase:n.phase,generation:n.generation});
 check('trail browser checks have no runtime or console errors',errors.length===0,errors);
}
(async()=>{try{await main();}catch(error){console.error(error);checks.push({name:'runner completed',pass:false,evidence:String(error)});if(page&&!page.isClosed())try{evidence.failureState=(await snapshot()).nbody;}catch{}}finally{if(browser)await browser.close();fs.writeFileSync(path.join(__dirname,'space-astra-trails-report.json'),JSON.stringify({checks,errors,evidence},null,2));const failed=checks.filter(c=>!c.pass);console.log(`SUMMARY ${checks.length-failed.length}/${checks.length} passed; browser closed`);process.exitCode=failed.length?1:0;}})();
