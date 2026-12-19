// Real UI launch and post-contact continuation for the fixed compact-object case.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const file=path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html'),checks=[],errors=[],evidence={};let browser,page;
function check(name,pass,data){checks.push({name,pass:!!pass,evidence:data});console.log(`${pass?'PASS':'FAIL'} ${name}: ${JSON.stringify(data)}`);}
const controls=c=>Object.fromEntries(['focusId','viewMode','distanceGoal','yawGoal','pitchGoal','fovGoal','panOffset'].map(k=>[k,c?.[k]]));
async function main(){
 evidence.sourceHash=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'no-preference'});
 page.on('pageerror',e=>errors.push(e.stack||String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(pathToFileURL(file).href);await page.waitForFunction(()=>document.getElementById('boot').classList.contains('done'),null,{timeout:60000});
 await page.locator('#epochInput').fill('2026-11-20T00:00');await page.locator('#epochApply').click();await page.locator('#encounterToggle').click();
 await page.locator('#encounterPreset').selectOption('earth-impact');await page.locator('#encounterVisitor').selectOption('pulsar');
 evidence.settings=await page.evaluate(()=>({visitor:document.getElementById('encounterVisitor').value,target:document.getElementById('encounterTarget').value,passage:document.getElementById('encounterPassage').value,speed:document.getElementById('encounterSpeed').value,horizon:document.getElementById('encounterHorizon').value}));
 await page.locator('#encounterRun').click();let n,before=null;const started=Date.now();
 while(true){n=await page.evaluate(()=>solAtlasDiagnostics().nbody);
  if(n.error||n.impactError||n.impact?.error)throw Error(n.error||n.impactError||n.impact.error);
  if(!n.impact&&n.timeSeconds>0)before=controls(n.camera);
  if(n.impact?.seconds>2)break;
  if(Date.now()-started>120000)throw Error('Pulsar contact/continuation timed out120s');await page.waitForTimeout(150);
 }
 evidence.live=n;const i=n.impact,survivor=i.snapshot.bodies.find(b=>b.sourceIds?.includes('earth')&&b.sourceIds?.includes('visitor'));
 check('ordinary Fast pulsar surface strike reaches actual Earth contact and leaves Resolving',n.collision?.branch==='actual'&&n.collision.ids.includes('earth')&&n.collision.ids.includes('visitor')&&i.seconds>2&&i.playing&&!i.error,{collision:n.collision,seconds:i.seconds,status:await page.locator('#encounterState').textContent(),wallSeconds:(Date.now()-started)/1000});
 check('compact survivor keeps its10km radius and contains both positive masses',survivor?.kind==='compact'&&survivor.radiusKm===10&&Math.abs(survivor.massKg-(1.4*1.98847e30+398600.435507/6.67430e-20))/(1.4*1.98847e30)<1e-12&&!n.currentBodies.earth&&i.fragmentCount===0,{survivor,bodyCount:i.bodyCount,fragments:i.fragmentCount});
 check('compact contact preserves user camera controls',!!before&&JSON.stringify(before)===JSON.stringify(controls(i.camera)),{before,after:controls(i.camera)});
 const first={time:i.seconds,frontier:i.frontier,position:survivor.positionKm};await page.waitForFunction(t=>solAtlasDiagnostics().nbody.impact.seconds>t+.1,first.time,{timeout:20000});n=await page.evaluate(()=>solAtlasDiagnostics().nbody);
 const next=n.impact.snapshot.bodies.find(b=>b.sourceIds?.includes('earth')&&b.sourceIds?.includes('visitor'));
 check('post-contact clock, frontier and compact physical position advance',n.impact.seconds>first.time&&n.impact.frontier>=first.frontier&&Math.hypot(...next.positionKm.map((v,k)=>v-first.position[k]))>0,{before:first,after:{time:n.impact.seconds,frontier:n.impact.frontier,position:next.positionKm}});
 await page.locator('#impactHudPlay').evaluate(el=>{if(solAtlasDiagnostics().nbody.impact.playing)el.click();});await page.waitForFunction(()=>!solAtlasDiagnostics().nbody.impact.jobInFlight,null,{timeout:20000});
 const wording=await page.evaluate(()=>({state:document.getElementById('encounterState').textContent,verdict:document.getElementById('impactVerdict').textContent,limits:document.getElementById('impactModelLimits').textContent,hud:document.getElementById('encounterHudPhase').textContent,error:document.getElementById('encounterError').textContent}));evidence.wording=wording;
 check('HUD reports resolved live debris rather than an energy/Resolving error',!Object.values(wording).some(t=>/exceeds available mechanical energy|Resolving contact/.test(t))&&/paused/i.test(wording.state),wording);
 await page.locator('#impactHudDetails').click();await page.locator('#impactPanel').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(__dirname,'space-astra-compact-contact-browser.png'),animations:'disabled',timeout:20000});
 const gl=await page.evaluate(()=>solAtlasLightingDiagnostics.snapshot().glError);check('no worker, runtime, console or WebGL errors',errors.length===0&&gl===0,{errors,gl});
 await page.locator('#encounterClear').evaluate(el=>el.click());await page.waitForTimeout(250);n=await page.evaluate(()=>solAtlasDiagnostics().nbody);check('Clear removes compact continuation cleanly',n.phase==='idle'&&!n.impact&&Object.keys(n.currentBodies||{}).length===0,{phase:n.phase});
}
(async()=>{try{await main();}catch(error){console.error(error);checks.push({name:'runner completed',pass:false,evidence:String(error)});if(page&&!page.isClosed())try{evidence.failureState=await page.evaluate(()=>solAtlasDiagnostics());}catch{}}finally{if(browser)await browser.close();fs.writeFileSync(path.join(__dirname,'space-astra-compact-contact-browser-report.json'),JSON.stringify({checks,errors,evidence},null,2));const failures=checks.filter(c=>!c.pass);console.log(`SUMMARY ${checks.length-failures.length}/${checks.length} passed; browser closed`);process.exitCode=failures.length?1:0;}})();
