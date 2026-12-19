// Focused retest of endpoint rounding and genuine blur-committed flight fields.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const target=pathToFileURL(path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html')).href;
const checks=[],errors=[];
const norm=v=>Math.hypot(...v),sub=(a,b)=>a.map((v,i)=>v-b[i]);
function check(name,pass,evidence){checks.push({name,pass:!!pass,evidence});console.log(`${pass?'PASS':'FAIL'} ${name}: ${JSON.stringify(evidence)}`);}
async function snapshot(page){return page.evaluate(()=>window.solAtlasDiagnostics());}
async function solve(page){await page.locator('#encounterRun').click();await page.waitForFunction(()=>{const n=window.solAtlasDiagnostics().nbody;return !n.computing&&n.frames>0;},null,{timeout:90000});}
async function endpoint(page){await page.locator('#encounterProgress').evaluate(el=>{el.value=el.max;el.dispatchEvent(new Event('input',{bubbles:true}));});await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));return snapshot(page);}
async function main(){
 const browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),page=await context.newPage();
  page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(target);await page.waitForFunction(()=>document.getElementById('boot').classList.contains('done'));await page.locator('#encounterToggle').click();
  const fields=[['encounterSpeed','speedInfinityKmS',94.5],['encounterPeriapsis','periapsisRadii',246.75],['encounterInclination','inclinationDeg',31],['encounterAzimuth','headingDeg',77]];
  for(const[id,key,value]of fields){
   await page.locator('#'+id).fill(String(value));await page.locator('#labelsToggle').click();const s=await snapshot(page);
   check(`${id} commits the entered value on real blur`,Number(await page.locator('#'+id).inputValue())===value&&s.encounter[key]===value,{input:await page.locator('#'+id).inputValue(),diagnostic:s.encounter[key],value});
  }
  await page.locator('#encounterPreset').selectOption('comet');await solve(page);let s=await endpoint(page),n=s.nbody;
  const ids=n.collision?.ids||[],branch=n.collision?.branch==='baseline'?'baselinePositionKm':'positionKm';
  const distance=ids.length===2?norm(sub(n.currentBodies[ids[0]][branch],n.currentBodies[ids[1]][branch])):NaN;
  check('contact endpoint snaps to exact computed time and terminal phase',n.status==='contact'&&n.phase==='limited'&&n.timeSeconds===n.reachedSeconds&&Math.abs(n.progress-n.reachedSeconds/n.requestedSeconds)<1e-15,{phase:n.phase,status:n.status,progress:n.progress,timeSeconds:n.timeSeconds,reachedSeconds:n.reachedSeconds});
  check('contact stops at physical Jupiter and visitor surfaces',ids.join(',')==='jupiter,visitor'&&Math.abs(distance-n.collision.contactDistanceKm)<.001,{ids,distance,contactDistanceKm:n.collision?.contactDistanceKm});
  check('contact endpoint exposes physical time accessibly',/partial/i.test(await page.locator('#encounterState').innerText())&&/contact/i.test(await page.locator('#encounterClock').innerText())&&!!(await page.locator('#encounterProgress').getAttribute('aria-valuetext')),{state:await page.locator('#encounterState').innerText(),clock:await page.locator('#encounterClock').innerText(),ariaValueText:await page.locator('#encounterProgress').getAttribute('aria-valuetext')});
  await page.locator('#encounterClear').click();await page.locator('#encounterPreset').selectOption('solar-intruder');await page.locator('#encounterHorizon').selectOption('30');
  await page.evaluate(()=>{const OriginalWorker=window.Worker;window.Worker=class extends OriginalWorker{postMessage(input,...rest){super.postMessage({...input,maxSteps:20},...rest);}};});
  await solve(page);s=await endpoint(page);n=s.nbody;
  const clock=await page.locator('#encounterClock').innerText(),maximum=Number(await page.locator('#encounterProgress').getAttribute('max'));
  check('work budget endpoint snaps to exact reached time and terminal phase',['storage-limit','step-limit','time-limit'].includes(n.status)&&n.phase==='limited'&&n.timeSeconds===n.reachedSeconds&&n.reachedSeconds<n.requestedSeconds,{phase:n.phase,status:n.status,progress:n.progress,timeSeconds:n.timeSeconds,reachedSeconds:n.reachedSeconds,requestedSeconds:n.requestedSeconds,frames:n.frames,steps:n.steps});
  check('partial computation states its budget reason and preserves the full requested timeline',clock.toLowerCase().includes(n.status.replaceAll('-',' '))&&/partial/i.test(await page.locator('#encounterState').innerText())&&maximum===1&&Math.abs(Number(await page.locator('#encounterProgress').inputValue())-n.reachedSeconds/n.requestedSeconds)<1e-12,{maximum,value:await page.locator('#encounterProgress').inputValue(),state:await page.locator('#encounterState').innerText(),clock});
  await page.locator('#encounterProgress').evaluate((el,value)=>{el.value=String(value);el.dispatchEvent(new Event('input',{bubbles:true}));},n.reachedSeconds/n.requestedSeconds*.5);s=await snapshot(page);
  check('partial path remains scrubbable strictly within computed time',s.nbody.phase==='paused'&&s.nbody.timeSeconds>0&&s.nbody.timeSeconds<n.reachedSeconds,{timeSeconds:s.nbody.timeSeconds,reachedSeconds:n.reachedSeconds,phase:s.nbody.phase});
  await endpoint(page);await page.locator('#encounterExport').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(__dirname,'space-astra-nbody-limit.png'),fullPage:true});
  check('final endpoint and field retest has no runtime errors',errors.length===0,errors);
  await context.close();
 }finally{await browser.close();}
 const failed=checks.filter(c=>!c.pass);console.log(`SUMMARY ${checks.length-failed.length}/${checks.length} checks passed`);process.exitCode=failed.length?1:0;
}
main().catch(e=>{console.error(e);process.exitCode=2;});
