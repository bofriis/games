/* Focused real-browser regression for live post-contact variable-topology physics. */
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const file=path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html'),checks=[],errors=[],evidence={};let browser,page;
const wait=(fn,arg,timeout=20000)=>page.waitForFunction(fn,arg,{timeout,polling:50});
const snap=()=>page.evaluate(()=>solAtlasDiagnostics());
function check(name,pass,data){checks.push({name,pass:!!pass,evidence:data});console.log(`${pass?'PASS':'FAIL'} ${name}: ${JSON.stringify(data)}`);}
const norm=v=>Math.hypot(...v),dist=(a,b)=>norm(a.map((x,k)=>x-b[k]));
const controls=c=>Object.fromEntries(['focusId','viewMode','distanceGoal','yawGoal','pitchGoal','fovGoal','panOffset'].map(k=>[k,c?.[k]]));
async function pause(){await page.locator('#impactHudPlay').evaluate(el=>{if(solAtlasDiagnostics().nbody.impact?.playing)el.click();});await wait(()=>!solAtlasDiagnostics().nbody.impact?.jobInFlight);await page.waitForTimeout(300);return(await snap()).nbody;}
async function seekDebris(t){await page.locator('#impactProgress').evaluate((el,t)=>{el.value=String(t);el.dispatchEvent(new Event('input',{bubbles:true}));},t);await page.waitForTimeout(200);return(await snap()).nbody;}
async function contact(label){
  const start=Date.now();let previous=null,n;
  while(true){n=(await snap()).nbody;if(n.error||n.impactError||n.impact?.error)throw Error(n.error||n.impactError||n.impact.error);
    if(n.impact?.snapshot)break;if(!n.impact&&n.timeSeconds>10000)previous=n;
    if(Date.now()-start>90000)throw Error(label+' contact timeout');await page.waitForTimeout(150);
  }
  evidence[label+'PreContact']=previous;evidence[label+'Contact']=n;
  check(label+' camera controls do not change at actual contact',!!previous&&JSON.stringify(controls(previous.camera))===JSON.stringify(controls(n.impact.camera)),{before:controls(previous?.camera),after:controls(n.impact.camera)});
  return n;
}
async function capture(name){await page.screenshot({path:path.join(__dirname,'space-astra-debris-'+name+'.png'),animations:'disabled',timeout:20000});}
async function main(){
  evidence.sourceHash=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
  page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'no-preference'});
  page.on('pageerror',e=>errors.push(e.stack||String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addInitScript(()=>{const Native=Worker;window.__debrisSeeds=[];window.Worker=class extends Native{postMessage(message,...rest){if(message?.task==='init'&&message.seed?.bodies)window.__debrisSeeds.push(structuredClone(message.seed));return super.postMessage(message,...rest);}};});
  await page.goto(pathToFileURL(file).href);await wait(()=>document.getElementById('boot').classList.contains('done'),null,60000);
  await page.locator('#epochInput').fill('2026-11-20T00:00');await page.locator('#epochApply').click();await page.locator('#encounterToggle').click();
  await page.locator('#encounterPreset').selectOption('earth-impact');
  await page.locator('#encounterPassage').selectOption('custom');await page.locator('#encounterPeriapsis').fill('215');await page.locator('#encounterTarget').click();
  await page.locator('#encounterImpactRun').click();let n=await contact('Chicxulub');
  check('explicit Impact action changes Custom215 into an actual Earth contact',n.collision?.branch==='actual'&&n.collision.ids.includes('earth')&&n.collision.ids.includes('visitor')&&n.impact.contact.confirmed,{collision:n.collision,bodyCount:n.impact.bodyCount});
  await wait(()=>solAtlasDiagnostics().nbody.impact.seconds>30,null,45000);n=await pause();evidence.chicxulubLive=n;
  const i=n.impact,seed=(await page.evaluate(()=>window.__debrisSeeds))[0],seedById=Object.fromEntries(seed.bodies.map(b=>[b.id,b]));
  check('Earth, Moon and other planets share an advancing post-contact physical clock',n.timeSeconds>n.collision.timeSeconds&&Math.abs(n.timeSeconds-n.collision.timeSeconds-i.seconds)<1e-7&&['earth','moon','mars'].every(id=>dist(n.currentBodies[id].positionKm,seedById[id].positionKm)>1),{seconds:i.seconds,systemTime:n.timeSeconds,contact:n.collision.timeSeconds,displacements:Object.fromEntries(['earth','moon','mars'].map(id=>[id,dist(n.currentBodies[id].positionKm,seedById[id].positionKm)]))});
  check('post-contact fragments have positive mass, velocity and draw as physical meshes/markers',i.fragmentCount>0&&i.bodyCount<=64&&i.snapshot.bodies.filter(b=>b.isFragment).every(b=>b.massKg>0&&b.muKm3S2>0&&b.velocityKmS.every(Number.isFinite))&&(i.renderer?.meshCount>0||i.renderer?.markerCount>0),{bodyCount:i.bodyCount,fragments:i.fragmentCount,renderer:i.renderer});
  check('consumed projectile has no live state; baseline comparisons end explicitly',!n.currentBodies.visitor&&i.baselineAvailable===false&&i.physicalClockFrozen===false&&Object.values(n.currentBodies).every(b=>b.baselinePositionKm===null&&b.shiftKm===null),{ids:Object.keys(n.currentBodies),baselineAvailable:i.baselineAvailable});
  const settled=JSON.stringify(i.snapshot),frontier=i.frontier;await page.waitForTimeout(800);let paused=(await snap()).nbody;
  check('pause halts motion and computation after the inflight slice',JSON.stringify(paused.impact.snapshot)===settled&&paused.impact.frontier===frontier&&!paused.impact.playing,{seconds:paused.impact.seconds,frontier});
  const low=i.history.earliestSeconds,seek=low+(i.seconds-low)*.5;const seeked=await seekDebris(seek);
  check('retained history seek changes the actual world and stays paused',Math.abs(seeked.impact.seconds-seek)<1e-8&&!seeked.impact.playing&&Math.abs(seeked.timeSeconds-seeked.collision.timeSeconds-seek)<1e-7,{requested:seek,actual:seeked.impact.seconds});
  const same=await seekDebris(i.seconds),sameBodies=same.impact.snapshot.bodies;
  const sameIds=JSON.stringify(sameBodies.map(b=>b.id))===JSON.stringify(i.snapshot.bodies.map(b=>b.id));
  const maxPositionError=sameIds?Math.max(...sameBodies.map((b,j)=>dist(b.positionKm,i.snapshot.bodies[j].positionKm))):Infinity;
  const maxVelocityError=sameIds?Math.max(...sameBodies.map((b,j)=>dist(b.velocityKmS,i.snapshot.bodies[j].velocityKmS))):Infinity;
  // HTML range values round to a decimal string; do not demand bit identity at
  // a different last-bit time. The physical tolerance is10mm, below frame error.
  check('return to sampled time reconstructs body topology and physical states within input precision',sameIds&&Math.abs(same.impact.seconds-i.seconds)<1e-8&&maxPositionError<1e-5&&maxVelocityError<1e-9,{seconds:i.seconds,actualSeconds:same.impact.seconds,bodyCount:same.impact.bodyCount,maxPositionErrorKm:maxPositionError,maxVelocityErrorKmS:maxVelocityError});
  check('physical history remains bounded and no future collision is displayed',same.impact.history.bytes<=16*1024*1024&&same.impact.history.segments<=64&&same.impact.events.every(e=>e.timeSeconds<=same.impact.seconds),same.impact.history);
  await page.locator('#detailClose').evaluate(el=>el.click());await capture('chicxulub-live');
  await page.locator('#impactHudDetails').click();await page.locator('#impactPanel').scrollIntoViewIfNeeded();await capture('chicxulub-details');
  check('collision text has human labels and honest post-impact reference status',!(await page.locator('#impactCollisionList').textContent()).includes('[object Object]')&&(await page.locator('#gravitySummary').textContent()).includes('comparison ends'),{collisionText:await page.locator('#impactCollisionList').textContent()});
  const cameraBefore=controls(same.impact.camera);await page.locator('#impactReplay').click();await wait(()=>solAtlasDiagnostics().nbody.impact?.snapshot);let restarted=await pause();
  const seeds=await page.evaluate(()=>window.__debrisSeeds);check('Restart debris uses original contact states and preserves camera goals',seeds.length===2&&JSON.stringify(seeds[0])===JSON.stringify(seeds[1])&&restarted.impact.seconds<i.seconds&&JSON.stringify(controls(restarted.impact.camera))===JSON.stringify(cameraBefore),{seconds:restarted.impact.seconds,seedCount:seeds.length});
  await page.locator('#encounterProgress').evaluate(el=>{el.value='0.25';el.dispatchEvent(new Event('input',{bubbles:true}));});await wait(()=>solAtlasDiagnostics().nbody.streaming.pendingSeekSeconds===null);
  n=(await snap()).nbody;check('pre-contact seek returns to paired37-body physical world and removes debris',!n.impact&&Object.keys(n.currentBodies).length===37&&!!n.currentBodies.visitor&&n.timeSeconds<n.collision.timeSeconds,{timeSeconds:n.timeSeconds,count:Object.keys(n.currentBodies).length});
  await page.locator('#encounterClear').evaluate(el=>el.click());await page.locator('#encounterPreset').selectOption('earth-disruption');await page.locator('#encounterImpactRun').click();n=await contact('Disruption');
  await wait(()=>solAtlasDiagnostics().nbody.impact.seconds>10,null,45000);n=await pause();evidence.disruption=n;
  check('disruption removes both original Earth/projectile states and retains gravitational remnant/fragments',!n.currentBodies.earth&&!n.currentBodies.visitor&&n.impact.snapshot.bodies.some(b=>b.isRemnant)&&n.impact.fragmentCount>0&&n.impact.bodyCount<=64,{ids:Object.keys(n.currentBodies),renderer:n.impact.renderer});
  await page.locator('#detailClose').evaluate(el=>el.click());await capture('disruption-desktop');await page.setViewportSize({width:390,height:844});await page.waitForTimeout(400);await capture('disruption-mobile');
  await page.locator('#impactHudDetails').click();await page.locator('#impactPanel').scrollIntoViewIfNeeded();await capture('disruption-mobile-details');
  const layout=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,buttons:['impactPlay','impactReplay','impactFocus','impactRate'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return{id,left:r.left,right:r.right};})}));
  check('mobile controls fit the viewport without horizontal overflow',layout.scrollWidth<=layout.width+1&&layout.buttons.every(b=>b.left>=0&&b.right<=layout.width+1),layout);
  const gl=await page.evaluate(()=>solAtlasLightingDiagnostics.snapshot().glError);check('integrated renderer shaders run without runtime or WebGL errors',gl===0&&errors.length===0,{gl,errors});
  await page.locator('#encounterClear').evaluate(el=>el.click());n=(await snap()).nbody;check('Clear cancels workers/history and removes impact HUD',!n?.impact&&!await page.locator('#impactHudControls').isVisible(),{phase:n?.phase});
}
(async()=>{try{await main();}catch(error){console.error(error);checks.push({name:'runner completed',pass:false,evidence:String(error)});if(page&&!page.isClosed())try{evidence.failureState=await snap();await capture('failure');}catch{}}finally{if(browser)await browser.close();fs.writeFileSync(path.join(__dirname,'space-astra-debris-browser-report.json'),JSON.stringify({checks,errors,evidence},null,2));const failures=checks.filter(c=>!c.pass);console.log(`SUMMARY ${checks.length-failures.length}/${checks.length} passed; browser closed`);process.exitCode=failures.length?1:0;}})();
