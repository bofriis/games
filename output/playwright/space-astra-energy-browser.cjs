// Real impact energy HUD and shader verification, including mobile scene visibility.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const file=path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html'),checks=[],errors=[],evidence={};let browser,page;
const controls=c=>Object.fromEntries(['focusId','viewMode','distanceGoal','yawGoal','pitchGoal','fovGoal','panOffset'].map(k=>[k,c?.[k]]));
function check(name,pass,data){checks.push({name,pass:!!pass,evidence:data});console.log(`${pass?'PASS':'FAIL'} ${name}: ${JSON.stringify(data)}`);}
async function main(){
 evidence.sourceHash=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'no-preference'});
 page.on('pageerror',e=>errors.push(e.stack||String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(pathToFileURL(file).href);await page.waitForFunction(()=>document.getElementById('boot').classList.contains('done'),null,{timeout:60000});
 await page.locator('#epochInput').fill('2026-11-20T00:00');await page.locator('#epochApply').click();await page.locator('#encounterToggle').click();
 await page.locator('#encounterPreset').selectOption('earth-impact');await page.locator('#encounterRun').click();
 const started=Date.now();let before=null,contact=null,n;
 while(true){
  n=await page.evaluate(()=>solAtlasDiagnostics().nbody);
  if(n.error||n.impactError||n.impact?.error)throw Error(n.error||n.impactError||n.impact.error);
  if(!n.impact&&n.timeSeconds>10000)before=controls(n.camera);
  if(n.impact?.snapshot&&!contact)contact=n;
  if(n.impact?.thermal?.emitting)break;
  if(Date.now()-started>90000)throw Error('Ordinary Run did not reach live post-contact state within90s');await page.waitForTimeout(150);
 }
 evidence.live=n;
 const released=n.impact.events.find(e=>e.id===1)?.energy.dissipatedJ;
 const hud=await page.locator('#impactHudEnergy').textContent(),tnt=await page.locator('#impactHudEnergyDetail').textContent();
 check('visible release readout uses the actual contact ledger in joules and TNT equivalent',released>0&&n.impact.primaryReleasedEnergyJ===released&&hud.includes(released.toExponential(2))&&tnt.includes((released/4.184e15).toExponential(2)),{released,hud,tnt});
 check('thermal effect uses modeled kilometres without an energy-sized screen flare',n.impact.renderer.thermalCount===1&&!n.impact.renderer.screenEnergyGlow&&n.impact.renderer.thermalDepthTested&&n.impact.renderer.thermalRadiusKm===n.impact.thermalModel.radiusKm&&n.impact.thermal.powerW>0,{renderer:n.impact.renderer,thermal:n.impact.thermal,model:n.impact.thermalModel});
 check('ordinary Run reaches real Earth contact and a physical thermal pulse',n.collision?.branch==='actual'&&n.collision.ids.includes('earth')&&n.collision.ids.includes('visitor')&&n.impact.seconds>2&&n.impact.playing&&n.timeSeconds>n.collision.timeSeconds,{collision:n.collision,seconds:n.impact.seconds,count:n.impact.bodyCount});
 check('contact preserves every camera control goal',!!before&&JSON.stringify(before)===JSON.stringify(controls(n.impact.camera)),{before,after:controls(n.impact.camera)});
 const hidden=await page.evaluate(()=>['reactionLegend','gravityTable'].map(id=>{const e=document.getElementById(id);return{id,hidden:e.hidden,display:getComputedStyle(e).display,rectangles:e.getClientRects().length};}));
 check('reference legend and table are actually hidden by computed CSS after contact',hidden.every(e=>e.hidden&&e.display==='none'&&e.rectangles===0),hidden);
 const oldTime=n.impact.seconds,oldMars=n.currentBodies.mars.positionKm;await page.waitForFunction(t=>solAtlasDiagnostics().nbody.impact.seconds>t+.1,oldTime,{timeout:15000});n=await page.evaluate(()=>solAtlasDiagnostics().nbody);
 check('worker advances physical bodies without error after first contact',n.impact.seconds>oldTime&&Math.hypot(...n.currentBodies.mars.positionKm.map((v,k)=>v-oldMars[k]))>0&&!n.impact.error&&!n.impactError&&n.impact.bodyCount<=64,{beforeSeconds:oldTime,afterSeconds:n.impact.seconds,frontier:n.impact.frontier});
 await page.waitForFunction(()=>{const i=solAtlasDiagnostics().nbody.impact;return i.seconds>60&&i.events.length>1;},null,{timeout:15000});
 const fallback=await page.evaluate(()=>solAtlasDiagnostics().nbody.impact);
 check('minor fallback collisions preserve the original energy-bounded thermal pulse',fallback.thermal.available&&fallback.thermal.emitting&&fallback.thermal.radiatedSoFarJ<fallback.thermalModel.radiatedBudgetJ,{seconds:fallback.seconds,eventCount:fallback.events.length,phase:fallback.thermal.phase});
 await page.locator('#impactHudPlay').evaluate(el=>{if(solAtlasDiagnostics().nbody.impact.playing)el.click();});await page.waitForFunction(()=>!solAtlasDiagnostics().nbody.impact.jobInFlight,null,{timeout:15000});
 const paused=await page.evaluate(()=>solAtlasDiagnostics().nbody.impact);await page.waitForTimeout(250);
 const still=await page.evaluate(()=>solAtlasDiagnostics().nbody.impact);
 check('pause freezes the thermal pulse on its physical clock',paused.seconds===still.seconds&&JSON.stringify(paused.thermal)===JSON.stringify(still.thermal),{seconds:still.seconds});
 await page.locator('#impactProgress').evaluate((el,t)=>{el.value=t;el.dispatchEvent(new Event('input',{bubbles:true}));},n.impact.thermalModel.peakSeconds*.5);
 const rewound=await page.evaluate(()=>solAtlasDiagnostics().nbody.impact);
 check('seeking before radiation peak rewinds the pulse without changing camera',!rewound.thermal.emitting&&rewound.thermal.radiatedSoFarJ===0&&JSON.stringify(controls(rewound.camera))===JSON.stringify(controls(still.camera)),{seconds:rewound.seconds,phase:rewound.thermal.phase});
 await page.locator('#impactProgress').evaluate((el,t)=>{el.value=t;el.dispatchEvent(new Event('input',{bubbles:true}));},paused.seconds);
 await page.locator('#detailClose').evaluate(el=>el.click());
 await page.screenshot({path:path.join(__dirname,'space-astra-energy-desktop.png'),animations:'disabled',timeout:20000});
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(400);
 const mobile=await page.locator('#impactHudEnergy').evaluate(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:innerWidth,visible:!!el.getClientRects().length};});
 check('energy remains visible without opening details on mobile',mobile.visible&&mobile.left>=0&&mobile.right<=mobile.width&&mobile.bottom<600,mobile);
 await page.screenshot({path:path.join(__dirname,'space-astra-energy-mobile.png'),animations:'disabled',timeout:20000});
 await page.locator('#impactHudDetails').click();await page.locator('#impactPanel').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(__dirname,'space-astra-energy-browser.png'),animations:'disabled',timeout:20000});
 const gl=await page.evaluate(()=>solAtlasLightingDiagnostics.snapshot().glError);check('final code has no runtime, worker or WebGL errors',errors.length===0&&gl===0,{errors,gl});
 await page.locator('#encounterClear').evaluate(el=>el.click());await page.waitForTimeout(300);n=await page.evaluate(()=>solAtlasDiagnostics().nbody);
 check('Clear returns to idle without impact world or stale debris IDs',n.phase==='idle'&&!n.impact&&!Object.keys(n.currentBodies||{}).some(id=>id.startsWith('debris-')||id.startsWith('remnant-'))&&!await page.locator('#impactHudControls').isVisible(),{phase:n.phase,bodyCount:Object.keys(n.currentBodies||{}).length});
}
(async()=>{try{await main();}catch(error){console.error(error);checks.push({name:'runner completed',pass:false,evidence:String(error)});if(page&&!page.isClosed())try{evidence.failureState=await page.evaluate(()=>solAtlasDiagnostics());}catch{}}finally{if(browser)await browser.close();fs.writeFileSync(path.join(__dirname,'space-astra-energy-browser-report.json'),JSON.stringify({checks,errors,evidence},null,2));const failures=checks.filter(c=>!c.pass);console.log(`SUMMARY ${checks.length-failures.length}/${checks.length} passed; browser closed`);process.exitCode=failures.length?1:0;}})();
