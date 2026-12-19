// Bounded ordinary-Run reproduction of the user's manual Surface strike setup.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const file=path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html'),checks=[],errors=[],evidence={};let browser,page;
const wait=(fn,arg,timeout=15000)=>page.waitForFunction(fn,arg,{timeout,polling:40});
const snap=()=>page.evaluate(()=>solAtlasDiagnostics());
function check(name,pass,data){checks.push({name,pass:!!pass,evidence:data});console.log(`${pass?'PASS':'FAIL'} ${name}: ${JSON.stringify(data)}`);}
async function main(){
 evidence.sourceHash=createHash('sha256').update(fs.readFileSync(file)).digest('hex');evidence.referenceUtc='2026-11-20T00:00:00Z';evidence.assumption='Screenshot date supplied without time; midnight UTC selected.';
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'no-preference'});
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(pathToFileURL(file).href);await wait(()=>document.getElementById('boot').classList.contains('done'),null,60000);
 await page.locator('#epochInput').fill('2026-11-20T00:00');await page.locator('#epochApply').click();await page.locator('#encounterToggle').click();
 await page.locator('#encounterVisitor').selectOption('chicxulub');await page.locator('#encounterPassage').selectOption('impact');await page.locator('#encounterTarget').selectOption('earth');await page.locator('#encounterHorizon').selectOption('1');
 let d=await snap();
 check('saved file visibly contains the new impact action and correct manual Surface strike settings',await page.locator('#encounterImpactRun').isVisible()&&await page.locator('#encounterPassage').inputValue()==='impact'&&d.encounter.targetId==='earth'&&d.encounter.visitorId==='chicxulub'&&d.encounter.speedInfinityKmS===20&&d.encounter.inclinationDeg===20&&d.encounter.headingDeg===45&&d.encounter.horizonDays===1,{sourceHash:evidence.sourceHash,configuration:d.encounter,actionText:await page.locator('#encounterImpactRun').textContent()});
 await page.screenshot({path:path.join(__dirname,'space-astra-impact-manual-settings.png'),animations:'disabled'});
 const started=Date.now();await page.locator('#encounterRun').click();await wait(()=>solAtlasDiagnostics().nbody.timeSeconds>0);
 let n=(await snap()).nbody;
 check('ordinary Run starts targeting and physical motion without premature effects',n.targeting?.status==='planned'&&n.timeSeconds>0&&!n.impact,{targeting:n.targeting,timeSeconds:n.timeSeconds});
 while(!(n=(await snap()).nbody).impact){
  if(n.error||n.impactError)throw Error(n.error||n.impactError);if(Date.now()-started>90000)throw Error('Ordinary Run did not produce selected impact within90s');await page.waitForTimeout(250);
 }
 evidence.contact=n;evidence.wallSecondsToImpact=(Date.now()-started)/1000;
 const separation=Math.hypot(...n.currentBodies.earth.positionKm.map((v,i)=>v-n.currentBodies.visitor.positionKm[i]));
 check('ordinary Run reaches actual Earth contact and automatically starts the impact HUD',n.collision.branch==='actual'&&n.collision.ids.includes('earth')&&n.collision.ids.includes('visitor')&&Math.abs(separation-6376.5084)<.001&&n.timeSeconds===n.collision.timeSeconds&&n.impact.playing&&await page.locator('#impactHudControls').isVisible(),{wallSeconds:evidence.wallSecondsToImpact,collision:n.collision,separationKm:separation,impactMode:n.impact.model.animation.mode,playing:n.impact.playing});
 await page.locator('#impactHudPlay').click();await page.locator('#impactProgress').evaluate(el=>{el.value='.35';el.dispatchEvent(new Event('input',{bubbles:true}));});await page.waitForTimeout(500);
 n=(await snap()).nbody;
 check('surface aftermath is rendered with Earth retained and projectile removed',n.impact.seconds>0&&!n.impact.hideTarget&&n.impact.hideVisitor&&n.impact.particleCount>0&&page.locator('#impactPanel')&&await page.evaluate(()=>solAtlasLightingDiagnostics.snapshot().glError===0),{seconds:n.impact.seconds,particles:n.impact.particleCount,hideTarget:n.impact.hideTarget,hideVisitor:n.impact.hideVisitor});
 await page.screenshot({path:path.join(__dirname,'space-astra-impact-manual-contact.png'),animations:'disabled',timeout:20000});
 await page.locator('#impactHudDetails').click();await page.locator('#impactPanel').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(__dirname,'space-astra-impact-manual-details.png'),animations:'disabled',timeout:20000});
 check('manual ordinary-Run reproduction has no runtime or console errors',errors.length===0,errors);
}
(async()=>{try{await main();}catch(error){console.error(error);checks.push({name:'runner completed',pass:false,evidence:String(error)});if(page&&!page.isClosed())try{evidence.failureState=await snap();}catch{}}finally{if(browser)await browser.close();fs.writeFileSync(path.join(__dirname,'space-astra-impact-manual-report.json'),JSON.stringify({checks,errors,evidence},null,2));const failures=checks.filter(c=>!c.pass);console.log(`SUMMARY ${checks.length-failures.length}/${checks.length} passed; browser closed`);process.exitCode=failures.length?1:0;}})();
