// Force small positive-progress intervals to verify global contact time beyond interval zero.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path');
const file=path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const source=fs.readFileSync(file,'utf8'),needle='if(encounter.input.durationSeconds>2*365.256*86400)nbodyStartStream(fail);';
  if(source.split(needle).length!==2)throw Error('Expected exactly one threshold');
  const injected=source.replace(needle,'if(true)nbodyStartStream(fail);'),url='http://astra-regression.invalid/space-openai-6.0-astra-ultra.html';
  await page.route('http://astra-regression.invalid/**',route=>{
   const request=route.request().url();if(request===url)return route.fulfill({status:200,contentType:'text/html',body:injected});
   const pathname=decodeURIComponent(new URL(request).pathname);if(pathname==='/favicon.ico')return route.fulfill({status:204,body:''});
   const local=path.resolve(path.dirname(file),'.'+pathname);
   if(local.startsWith(path.dirname(file)+path.sep)&&fs.existsSync(local)&&fs.statSync(local).isFile())return route.fulfill({path:local});
   return route.fulfill({status:404,body:'Missing local fixture asset'});
  });
  await page.goto(url);await page.waitForFunction(()=>document.getElementById('boot').classList.contains('done'));
  await page.locator('#epochInput').fill('2027-01-22T16:14');await page.locator('#epochApply').click();await page.locator('#encounterToggle').click();await page.locator('#encounterPreset').selectOption('comet');
  await page.evaluate(()=>{window.__statuses=[];const Base=Worker;window.Worker=class extends Base{constructor(...a){super(...a);this.addEventListener('message',e=>{if(e.data.type==='result')__statuses.push({status:e.data.result.status,time:e.data.result.reachedTimeSeconds,contact:e.data.result.collision?.timeSeconds});});}postMessage(input,...a){return super.postMessage({...input,maxSteps:50},...a);}};});
  await page.locator('#encounterRun').click();await page.waitForFunction(()=>{const n=solAtlasDiagnostics().nbody;return !!n.collision&&!n.computing;},null,{timeout:90000});
  let n=await page.evaluate(()=>solAtlasDiagnostics().nbody);await page.locator('#encounterProgress').evaluate((el,f)=>{el.value=String(f);el.dispatchEvent(new Event('input',{bubbles:true}));},n.reachedSeconds/n.requestedSeconds);
  await page.waitForFunction(()=>{const n=solAtlasDiagnostics().nbody;return n.streaming.pendingSeekSeconds===null&&n.timeSeconds===n.reachedSeconds;});
  n=await page.evaluate(()=>solAtlasDiagnostics().nbody);const statuses=await page.evaluate(()=>__statuses),last=statuses.at(-1),contact=n.collision,ids=contact.bodyIds||contact.ids;
  const a=n.currentBodies[ids[0]],b=n.currentBodies[ids[1]],separation=Math.hypot(...a.positionKm.map((x,i)=>x-b.positionKm[i]));
  const radius=ids.map(id=>n.initialBodies.find(x=>x.id===id).radiusKm).reduce((a,b)=>a+b,0),offset=n.streaming.activeStartSeconds;
  const pass=n.streaming.segmentCount>1&&offset>0&&Math.abs(contact.timeSeconds-(offset+last.contact))<1e-6&&n.timeSeconds===contact.timeSeconds&&Math.abs(separation-radius)<.01&&n.phase==='limited'&&n.streaming.jobKind===null&&errors.length===0;
  console.log(JSON.stringify({pass,segments:n.streaming.segmentCount,offsetSeconds:offset,finalLocalContactSeconds:last.contact,globalContactSeconds:contact.timeSeconds,timeSeconds:n.timeSeconds,separationKm:separation,radiusKm:radius,statuses,errors}));
  await page.locator('#encounterClear').click();if(!pass)throw Error('Global contact offset regression failed');
 }finally{await browser.close();console.log('Browser closed');}
})().catch(e=>{console.error(e);process.exitCode=1;});
