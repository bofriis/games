const { chromium } = require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const file = pathToFileURL(path.resolve(__dirname, '../../space-openai-6.0-astra-ultra.html')).href;
(async () => {
 const browser = await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 try {
  const page = await browser.newPage({viewport:{width:1440,height:900}});
  page.on('pageerror',e=>console.log('PAGE ERROR',String(e)));
  page.on('console',m=>{if(m.type()==='error')console.log('CONSOLE ERROR',m.text());});
  const report = async label => console.log(label, await page.evaluate(()=> {
   const d=solAtlasDiagnostics(),n=d.nbody;
   return {phase:n.phase,computing:n.computing,frames:n.frames,time:n.timeSeconds,error:n.error,visible:d.encounter.visible,playing:d.playing,button:document.getElementById('encounterRun').textContent,state:document.getElementById('encounterState').textContent,events:window.runEvents};
  }));
  await page.goto(file);await page.waitForFunction(()=>document.getElementById('boot').classList.contains('done'));
  await page.evaluate(()=>{window.runEvents=[];for(const type of ['pointerdown','mousedown','change','blur','mouseup','click'])document.addEventListener(type,e=>{if(e.target.id?.startsWith('encounter'))runEvents.push([type,e.target.id]);},true);});
  await page.locator('#encounterToggle').click();
  await page.locator('#encounterRun').click();await report('DEFAULT IMMEDIATE');
  await page.waitForTimeout(1500);await report('DEFAULT AFTER 1.5S');
  await page.screenshot({path:path.join(__dirname,'space-astra-run-repro.png')});
  await page.waitForFunction(()=>!solAtlasDiagnostics().nbody.computing,null,{timeout:60000});await report('DEFAULT RESULT');
  await page.locator('#encounterClear').click();
  await page.locator('#encounterSpeed').fill('94.5');
  await page.locator('#encounterRun').click();await report('DIRTY SPEED IMMEDIATE');
  await page.waitForTimeout(1500);await report('DIRTY SPEED AFTER 1.5S');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
