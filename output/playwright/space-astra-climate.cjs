// Climate regressions: independent physical flux oracle and history-safe Earth heat storage.
// Run against the standalone page after the climate diagnostics/UI contract is integrated.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const file=path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html');
const historyOnly=process.argv.includes('--history-only');
const AU=149597870.7,SOLAR=1361,SIGMA=5.670374419e-8;
const planetIds=['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune'];
const checks=[],errors=[],evidence={};let browser,page;
const norm=v=>Math.hypot(...v),sub=(a,b)=>a.map((x,i)=>x-b[i]);
function check(name,pass,data){checks.push({name,pass:!!pass,evidence:data});console.log(`${pass?'PASS':'FAIL'} ${name}: ${JSON.stringify(data)}`);}
const wait=(predicate,arg,timeout=30000)=>page.waitForFunction(predicate,arg,{timeout,polling:30});
const snapshot=()=>page.evaluate(()=>solAtlasDiagnostics());
async function lab(){if(await page.locator('#detailPanel').getAttribute('aria-hidden')==='true')await page.locator('#encounterToggle').click();}
async function pause(){await lab();if((await snapshot()).nbody.streaming?.playing)await page.locator('#encounterRun').click();await wait(()=>!solAtlasDiagnostics().nbody.computing);return(await snapshot()).nbody;}
async function seek(time){
 const total=(await snapshot()).nbody.requestedSeconds;
 // Preserve the exact observed forward time despite the UI's normal0.001 step.
 // This changes only test input precision; the actual scrub handler and physics remain intact.
 await page.locator('#encounterProgress').evaluate((el,value)=>{const step=el.step;el.step='any';el.value=String(value);el.dispatchEvent(new Event('input',{bubbles:true}));el.step=step;},time/total);
 await wait(t=>{const n=solAtlasDiagnostics().nbody;return n.streaming.pendingSeekSeconds===null&&!n.streaming.playing&&Math.abs(n.timeSeconds-t)<1e-5&&!n.climate.seeking;},time);
 return(await snapshot()).nbody;
}
function thermal(n){return{timeSeconds:n.timeSeconds,temperatureK:n.climate.earth.temperatureK,referenceK:n.climate.earth.referenceK,deltaK:n.climate.earth.deltaK};}
function thermalError(a,b){return Math.max(...['temperatureK','referenceK','deltaK'].map(key=>Math.abs(a[key]-b[key])));}
function fluxOracle(n){
 const c=n.climate,sun=n.currentBodies.sun.positionKm,visitor=n.currentBodies.visitor.positionKm,luminosity=c.visitorRadiation.luminositySolar;
 return c.planets.map(row=>{
  const p=n.currentBodies[row.id].positionKm,sunAU=norm(sub(p,sun))/AU,visitorAU=norm(sub(p,visitor))/AU;
  const sunFlux=SOLAR/(sunAU*sunAU),visitorFlux=luminosity===null?null:SOLAR*luminosity/(visitorAU*visitorAU),total=sunFlux+(visitorFlux||0);
  const baselineAU=norm(sub(n.currentBodies[row.id].baselinePositionKm,n.currentBodies.sun.baselinePositionKm))/AU,baselineHeat=(1-row.albedo)*SOLAR/(4*baselineAU**2),normalHeat=(1-row.albedo)*row.totalFluxWm2/(4*row.fluxRelativeNormal);
  const expectedProxy=row.referenceK*((row.absorbedWm2+row.internalWm2)/(normalHeat+row.internalWm2))**.25,expectedBaseline=row.referenceK*((baselineHeat+row.internalWm2)/(normalHeat+row.internalWm2))**.25;
  return{id:row.id,distanceErrorAU:Math.abs(row.sunDistanceAU-sunAU),solarRelativeError:Math.abs(row.solarFluxWm2/sunFlux-1),visitorRelativeError:visitorFlux>0?Math.abs(row.visitorFluxWm2/visitorFlux-1):0,totalRelativeError:Math.abs(row.totalFluxWm2/total-1),equilibriumErrorK:Math.abs(row.equilibriumK-Math.pow(row.absorbedWm2/SIGMA,.25)),proxyErrorK:Math.abs(row.meanProxyK-expectedProxy),baselineProxyErrorK:Math.abs(row.baselineMeanProxyK-expectedBaseline)};
 });
}
function storage(n){const s=n.streaming;return{cachedBytes:s.climateCachedBytes,checkpointBytes:s.climateCheckpointBytes,cachedSegments:s.cachedSegments,segments:s.segmentCount};}
async function main(){
 evidence.sourceHash=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'no-preference'});
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(pathToFileURL(file).href);await wait(()=>document.getElementById('boot').classList.contains('done'),null,60000);
 await page.locator('#epochInput').fill('2027-01-22T16:14');await page.locator('#epochApply').click();await page.locator('#encounterToggle').click();
 await page.locator('#encounterPreset').selectOption('solar-intruder');await page.locator('#encounterPassage').selectOption('custom');await page.locator('#encounterHorizon').selectOption('30');
 await page.evaluate(()=>document.getElementById('encounterRun').addEventListener('click',()=>window.__climateLaunchAt=performance.now(),{once:true}));
 await page.locator('#encounterRun').click();await wait(()=>{const n=solAtlasDiagnostics().nbody;return n.climate?.ready&&n.timeSeconds>0;});
 let n=(await snapshot()).nbody;const firstClimateMs=await page.evaluate(()=>performance.now()-__climateLaunchAt),total=n.requestedSeconds,generation=n.generation;
 check('climate becomes available with early live motion rather than a precomputed window',firstClimateMs<3500&&n.reachedSeconds<total*.1&&n.streaming.playing,{firstClimateMs,timeSeconds:n.timeSeconds,reachedSeconds:n.reachedSeconds,total});
 await wait(t=>solAtlasDiagnostics().nbody.timeSeconds>t,total*.12);n=await pause();
 const a=thermal(n),frontierA=n.reachedSeconds; evidence.a={thermal:a,climate:n.climate};
 check('all eight planets expose finite surface or one-bar temperature proxies',JSON.stringify(n.climate.planets.map(p=>p.id))===JSON.stringify(planetIds)&&n.climate.planets.every((p,i)=>Number.isFinite(p.meanProxyK)&&p.meanProxyK>0&&Number.isFinite(p.baselineMeanProxyK)&&Number.isFinite(p.deltaK)&&Number.isFinite(p.equilibriumK)&&p.equilibriumK>0&&p.kind===(i<4?'surface':'1bar')),n.climate.planets);
 const oracle=fluxOracle(n),sunDisplacement=norm(n.currentBodies.sun.positionKm);
 check('planet temperatures use physical Sun and visitor flux plus the separate no-visitor positions',n.climate.visitorRadiation.known&&n.climate.visitorRadiation.luminositySolar===1&&sunDisplacement>1000&&oracle.every(r=>r.distanceErrorAU<1e-9&&r.solarRelativeError<1e-9&&r.visitorRelativeError<1e-9&&r.totalRelativeError<1e-9&&r.equilibriumErrorK<1e-5&&r.proxyErrorK<1e-5&&r.baselineProxyErrorK<1e-5),{sunDisplacementKm:sunDisplacement,oracle,radiation:n.climate.visitorRadiation});
 check('Earth thermal history and signed climate clock match displayed simulation time',Math.abs(n.climate.timeSeconds-n.timeSeconds)<1e-6&&Math.abs(n.climate.signedTimeSeconds-n.encounterTimeSeconds)<1e-6&&Math.abs(a.deltaK-(a.temperatureK-a.referenceK))<1e-9&&Number.isFinite(a.temperatureK)&&Number.isFinite(a.referenceK),{thermal:a,climateTime:n.climate.timeSeconds,signedTime:n.climate.signedTimeSeconds,encounterTime:n.encounterTimeSeconds});
 await page.waitForTimeout(600);n=(await snapshot()).nbody;
 check('Pause holds the complete Earth thermal state and forward frontier immutable',JSON.stringify(thermal(n))===JSON.stringify(a)&&n.reachedSeconds===frontierA&&!n.computing,{before:a,after:thermal(n),frontierBefore:frontierA,frontierAfter:n.reachedSeconds});
 const ui=await page.locator('#encounterClimateSection').innerText(),ozone=await page.locator('#encounterEarthOzone').innerText();
 const rendered=await page.locator('#encounterClimateTable tbody tr').evaluateAll(rows=>rows.map(row=>({id:row.dataset.climateBody,text:row.querySelector('[data-climate-temperature]').textContent})));
 check('climate UI labels all eight temperature proxies and does not invent an ozone forecast',n.climate.planets.every(p=>ui.toLowerCase().includes(p.name.toLowerCase()))&&/persist|proxy/i.test(ui)&&/°C/i.test(ui)&&/not estimated/i.test(ozone)&&/UV|spectrum/i.test(ozone)&&/chemistry/i.test(ozone)&&rendered.length===8&&rendered.every(row=>/°C/.test(row.text)),{ui,ozone,rendered});
 await page.locator('#encounterRun').click();await wait(t=>solAtlasDiagnostics().nbody.timeSeconds>t,total*.35);n=await pause();
 const b=thermal(n),frontierB=n.reachedSeconds; evidence.b={thermal:b,climate:n.climate,storage:storage(n)};
 check('Earth retains elapsed heating against its separately integrated visitor-free reference',Math.abs(b.deltaK)>.01&&Math.abs(b.temperatureK-a.temperatureK)>.01&&Math.abs(b.deltaK-(b.temperatureK-b.referenceK))<1e-9,{a,b});
 check('thermal history can be tested after its earlier dense physical page is evicted',!n.streaming.cachedIntervals.some(p=>a.timeSeconds>=p.startSeconds&&a.timeSeconds<=p.endSeconds),{timeA:a.timeSeconds,intervals:n.streaming.cachedIntervals});
 const cached=n.streaming.climateCachedBytes,checkpoint=n.streaming.climateCheckpointBytes;
 check('climate storage is bounded by dense pages and compact physical checkpoints',Number.isFinite(cached)&&cached>0&&cached<=12*(512*16+32)&&checkpoint===16*(n.streaming.segmentCount+1),storage(n));
 n=await seek(a.timeSeconds);const replayA=thermal(n);
 check('cold backward seek reconstructs Earth and reference temperature without reheating',thermalError(a,replayA)<.01&&n.reachedSeconds===frontierB&&n.generation===generation,{original:a,reconstructed:replayA,errorK:thermalError(a,replayA),frontier:n.reachedSeconds});
 await page.locator('#encounterRun').click();await wait(t=>solAtlasDiagnostics().nbody.timeSeconds>t,b.timeSeconds);await pause();n=await seek(b.timeSeconds);const replayB=thermal(n);
 check('forward replay reproduces the same physical-time thermal state',thermalError(b,replayB)<.01&&n.generation===generation,{original:b,replayed:replayB,errorK:thermalError(b,replayB)});
 if(historyOnly){await page.locator('#encounterClear').click();check('forward-history subset has no browser errors',errors.length===0,errors);return;}
 const queryCost=await page.evaluate(()=>{const start=performance.now();for(let i=0;i<40;i++)solAtlasDiagnostics().nbody.climate;return performance.now()-start;});
 check('repeated paused climate diagnostics remain responsive',queryCost<1000,{fortyFullDiagnosticQueriesMs:queryCost});
 await page.locator('#encounterClimateOpen').click();await page.locator('#encounterClimateSection').scrollIntoViewIfNeeded();
 evidence.earthDistanceText=await page.locator('#encounterEarthDistance').innerText();
 await page.screenshot({path:path.join(__dirname,'space-astra-climate-desktop.png'),animations:'disabled',timeout:20000});
 for(const width of [390,320]){
  await page.setViewportSize({width,height:width===390?844:720});if(await page.locator('#detailPanel').getAttribute('aria-hidden')!=='true')await page.locator('#detailClose').click();await page.locator('#encounterClimateOpen').click();
  await page.locator('#encounterClimateSection').scrollIntoViewIfNeeded();
  const layout=await page.evaluate(()=>{const table=document.getElementById('encounterClimateTable').getBoundingClientRect();return{width:innerWidth,documentWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,table:{left:table.left,right:table.right,width:table.width},text:document.getElementById('encounterClimateSection').innerText};});
  check(`${width}px climate controls remain readable without horizontal page overflow`,layout.documentWidth<=width&&layout.bodyWidth<=width&&layout.table.left>=0&&layout.table.right<=width+1&&planetIds.every(id=>layout.text.toLowerCase().includes(id)),layout);
  if(width===390){await page.screenshot({path:path.join(__dirname,'space-astra-climate-mobile.png'),animations:'disabled',timeout:20000});await page.locator('.climate-earth').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(__dirname,'space-astra-climate-earth-mobile.png'),animations:'disabled',timeout:20000});}
 }
 await page.setViewportSize({width:1280,height:900});await lab();
 const cancelled=await page.evaluate(time=>{const el=document.getElementById('encounterProgress');el.value=String(time/solAtlasDiagnostics().nbody.requestedSeconds);el.dispatchEvent(new Event('input',{bubbles:true}));const before=solAtlasDiagnostics().nbody;document.getElementById('encounterClear').click();return{pending:before.streaming.pendingSeekSeconds,generation:before.generation};},a.timeSeconds);
 await page.waitForTimeout(400);n=(await snapshot()).nbody;
 check('Clear cancels thermal history reconstruction and rejects stale temperatures',cancelled.pending!==null&&n.phase==='idle'&&!n.computing&&n.generation>cancelled.generation&&(!n.climate?.ready||n.climate.timeSeconds===0&&(!n.climate.earth||n.climate.earth.deltaK===0)),{cancelled,phase:n.phase,generation:n.generation,climate:n.climate});
 for(const visitor of ['white-dwarf','pulsar','magnetar','stellar-black-hole','apophis']){
  await lab();if((await snapshot()).nbody.phase!=='idle')await page.locator('#encounterClear').click();
  await page.locator('#encounterVisitor').selectOption(visitor);await page.locator('#encounterHorizon').selectOption('1');await page.locator('#encounterPassage').selectOption('custom');await page.locator('#encounterRun').click();
  await wait(()=>solAtlasDiagnostics().nbody.climate?.ready);n=await pause();
  const radiation=n.climate.visitorRadiation,unknown=visitor!=='apophis',text=await page.locator('#encounterClimateSection').innerText(),headline=await page.locator('#encounterEarthThermal').innerText();
  check(`${visitor}: radiation assumptions are explicit and no luminosity is fabricated`,unknown?radiation.known===false&&radiation.luminositySolar===null&&n.climate.planets.every(p=>p.radiationKnown===false&&(p.visitorFluxWm2===0||p.visitorFluxWm2===null))&&/radiation unknown/i.test(headline):radiation.known===true&&radiation.luminositySolar===0&&n.climate.planets.every(p=>p.visitorFluxWm2===0),{radiation,earth:n.climate.earth,headline,text});
 }
 await page.locator('#encounterClear').click();check('climate browser tests have no uncaught or console errors',errors.length===0,errors);
}
(async()=>{try{await main();}catch(error){console.error(error);checks.push({name:'runner completed',pass:false,evidence:String(error)});if(page&&!page.isClosed())try{evidence.failureState=(await snapshot()).nbody;}catch{}}finally{if(browser)await browser.close();fs.writeFileSync(path.join(__dirname,historyOnly?'space-astra-climate-history-report.json':'space-astra-climate-report.json'),JSON.stringify({checks,errors,evidence},null,2));const failed=checks.filter(c=>!c.pass);console.log(`SUMMARY ${checks.length-failed.length}/${checks.length} passed; browser closed`);process.exitCode=failed.length?1:0;}})();
