// Run-button regression: real pointer sequencing, explicit playback, and launch errors.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const file=path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html'),target=pathToFileURL(file).href;
const checks=[],runtimeErrors=[];
const norm=v=>Math.hypot(...v),sub=(a,b)=>a.map((v,i)=>v-b[i]);
function check(name,pass,evidence){checks.push({name,pass:!!pass,evidence});console.log(`${pass?'PASS':'FAIL'} ${name}: ${JSON.stringify(evidence)}`);}
async function snapshot(page){return page.evaluate(()=>window.solAtlasDiagnostics());}
async function open(browser,motion='no-preference',injectedSource){
 const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:motion}),page=await context.newPage();
 page.on('pageerror',e=>runtimeErrors.push(String(e)));page.on('console',m=>{if(m.type()==='error')runtimeErrors.push(m.text());});
 let url=target;
 if(injectedSource){
  url='http://astra-regression.invalid/space-openai-6.0-astra-ultra.html';
  await page.route('http://astra-regression.invalid/**',route=>{
   const requestUrl=route.request().url();
   if(requestUrl===url)return route.fulfill({status:200,contentType:'text/html',body:injectedSource});
   const pathname=decodeURIComponent(new URL(requestUrl).pathname);
   if(pathname==='/favicon.ico')return route.fulfill({status:204,body:''});
   const local=path.resolve(path.dirname(file),'.'+pathname);
   if(local.startsWith(path.dirname(file)+path.sep)&&fs.existsSync(local)&&fs.statSync(local).isFile())return route.fulfill({path:local});
   return route.fulfill({status:404,contentType:'text/plain',body:'Missing local fixture asset'});
  });
 }
 await page.goto(url);await page.waitForFunction(()=>document.getElementById('boot').classList.contains('done'));await page.locator('#encounterToggle').click();
 return {context,page};
}
async function autoplay(page){
 await page.waitForFunction(()=>{const n=window.solAtlasDiagnostics().nbody;return !n.computing&&n.frames>0&&n.timeSeconds>0;},null,{timeout:90000});
 return snapshot(page);
}
async function checkError(page,needle,name){
 await page.waitForFunction(text=>document.getElementById('encounterError')?.textContent.includes(text),needle);
 const s=await snapshot(page),error=page.locator('#encounterError');
 check(name,await error.isVisible()&&(await error.innerText()).includes(needle)&&await page.locator('#encounterRun').isEnabled()&&/retry/i.test(await page.locator('#encounterRun').innerText())&&!s.nbody.computing,{phase:s.encounter.phase,error:await error.innerText(),button:await page.locator('#encounterRun').innerText(),computing:s.nbody.computing});
}
async function main(){
 const browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 try{
  let {context,page}=await open(browser);
  await page.evaluate(()=>{window.__idleRunText=document.getElementById('encounterRun').firstChild;window.__idleRunValue=window.__idleRunText.textContent;});
  await page.evaluate(()=>new Promise(resolve=>{let frames=0;const step=()=>++frames>=12?resolve():requestAnimationFrame(step);requestAnimationFrame(step);}));
  const stable=await page.evaluate(()=>({sameNode:document.getElementById('encounterRun').firstChild===window.__idleRunText,text:document.getElementById('encounterRun').textContent,initial:window.__idleRunValue}));
  check('idle Run text node survives repeated render refreshes',stable.sameNode&&stable.text===stable.initial,stable);
  await page.locator('#encounterRun').click();let s=await snapshot(page);
  check('default normal-motion Run visibly enters computation',s.nbody.computing&&s.encounter.visible&&/comput/i.test(await page.locator('#encounterState').innerText())&&await page.locator('#encounterClear').isEnabled(),{phase:s.encounter.phase,status:await page.locator('#encounterState').innerText(),visitor:s.encounter.visitorId});
  await page.waitForFunction(()=>{const p=document.getElementById('encounterComputeProgress');return p&&!p.hidden&&p.value>0;},null,{timeout:10000});
  const progress=await page.locator('#encounterComputeProgress').evaluate(el=>({value:el.value,max:el.max,hidden:el.hidden}));
  check('calculation indicator exposes real worker progress',!progress.hidden&&progress.value>0&&progress.value<=progress.max&&await page.locator('#encounterComputeProgress').isVisible(),progress);
  s=await autoplay(page);
  const initial=Object.fromEntries(s.nbody.initialBodies.map(b=>[b.id,b]));
  check('default run automatically advances its physical clock and natural-body positions',s.encounter.phase==='running'&&s.nbody.timeSeconds>0&&['sun','earth','jupiter'].every(id=>norm(sub(s.nbody.currentBodies[id].positionKm,initial[id].positionKm))>0),{phase:s.encounter.phase,timeSeconds:s.nbody.timeSeconds,earthTravelKm:norm(sub(s.nbody.currentBodies.earth.positionKm,initial.earth.positionKm))});
  await page.locator('#encounterClear').click();
  await page.locator('#encounterSpeed').fill('81.5');
  await page.locator('#encounterRun').scrollIntoViewIfNeeded();
  const rect=await page.locator('#encounterRun').boundingBox();
  await page.evaluate(()=>{window.__runPointerEvents=[];for(const name of ['pointerdown','pointerup','click'])document.getElementById('encounterRun').addEventListener(name,event=>window.__runPointerEvents.push({name,eventTime:event.timeStamp}),true);});
  await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await page.mouse.down();await page.waitForTimeout(350);await page.mouse.up();
  await page.waitForFunction(()=>window.solAtlasDiagnostics().nbody.computing,null,{timeout:10000});s=await snapshot(page);
  const pointerEvents=await page.evaluate(()=>window.__runPointerEvents);
  check('dirty numeric field followed by a held pointer click starts the edited run',s.nbody.computing&&s.encounter.speedInfinityKmS===81.5&&pointerEvents.some(e=>e.name==='click')&&pointerEvents.find(e=>e.name==='pointerup').eventTime-pointerEvents.find(e=>e.name==='pointerdown').eventTime>=340,{speed:s.encounter.speedInfinityKmS,phase:s.encounter.phase,pointerEvents});
  await page.locator('#encounterClear').click();await context.close();

  ({context,page}=await open(browser,'reduce'));await page.locator('#encounterPreset').selectOption('comet');await page.locator('#encounterRun').click();s=await autoplay(page);
  check('explicit Run autoplays even when reduced motion is preferred',s.encounter.phase==='running'&&s.nbody.timeSeconds>0,{phase:s.encounter.phase,timeSeconds:s.nbody.timeSeconds,reducedMotion:await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)});
  await page.locator('#encounterClear').click();await context.close();

  ({context,page}=await open(browser,'reduce'));await page.locator('#encounterPreset').selectOption('comet');
  await page.evaluate(()=>{window.__originalWorker=window.Worker;window.Worker=function(){throw new Error('Injected Worker constructor failure');};});
  await page.locator('#encounterRun').click();await checkError(page,'Injected Worker constructor failure','Worker creation failure is visible beside Run and leaves Retry enabled');
  await page.locator('#encounterRun').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(__dirname,'space-astra-run-worker-error.png'),fullPage:true});
  await page.evaluate(()=>{window.Worker=window.__originalWorker;});await page.locator('#encounterRun').click();s=await autoplay(page);
  check('Retry recovers from a Worker construction failure',s.encounter.phase==='running'&&s.nbody.timeSeconds>0&&!(await page.locator('#encounterError').isVisible()),{phase:s.encounter.phase,timeSeconds:s.nbody.timeSeconds,error:s.nbody.error});
  await page.locator('#encounterClear').click();await context.close();

  const source=fs.readFileSync(file,'utf8'),needle=/encounter\.input\s*=\s*nbodyInitialInput\(\);/g,matches=[...source.matchAll(needle)];
  if(matches.length!==1)throw Error(`Expected one launch initial-input call, found ${matches.length}`);
  const injected=source.replace(needle,"throw new Error('Injected N-body initialization failure'); encounter.input=nbodyInitialInput();");
  ({context,page}=await open(browser,'reduce',injected));await page.locator('#encounterRun').click();
  await checkError(page,'Injected N-body initialization failure','pre-worker initialization failure is caught and visibly recoverable');
  await page.locator('#encounterRun').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(__dirname,'space-astra-run-init-error.png'),fullPage:true});await context.close();
  check('Run regression has no uncaught browser errors',runtimeErrors.length===0,runtimeErrors);
 }finally{await browser.close();}
 const failed=checks.filter(c=>!c.pass);console.log(`SUMMARY ${checks.length-failed.length}/${checks.length} checks passed`);process.exitCode=failed.length?1:0;
}
main().catch(e=>{console.error(e);process.exitCode=2;});
