const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const target=pathToFileURL(path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html')).href;
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 const errors=[];let checks=0;
 try{
  for(const width of [1440,320]){
   const context=await browser.newContext({viewport:{width,height:width===320?844:900},reducedMotion:'reduce',isMobile:width===320,hasTouch:width===320});
   const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
   await page.goto(target);await page.waitForFunction(()=>document.getElementById('boot').classList.contains('done'));
   await page.locator('#encounterToggle').click();await page.locator('#encounterPreset').selectOption('asteroid');
   for(const [id,value] of [['encounterSpeed','1'],['encounterPeriapsis','1.5']]){await page.locator('#'+id).fill(value);await page.locator('#'+id).dispatchEvent('change');await page.locator('#'+id).blur();}
   if(width===320){
    const layout=await page.evaluate(()=>{const p=document.getElementById('detailPanel').getBoundingClientRect();return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,controls:['encounterSpeed','encounterPeriapsis','encounterInclination','encounterAzimuth'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return {id,left:r.left,right:r.right,inside:r.left>=p.left&&r.right<=p.right};})};});
    if(layout.scrollWidth>width||layout.controls.some(c=>!c.inside))throw Error('Mobile flight fields overflow: '+JSON.stringify(layout));checks++;console.log('PASS320px mobile flight fields fit: '+JSON.stringify(layout));
    await page.locator('#encounterSpeed').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(__dirname,'space-astra-final-mobile-flight.png'),fullPage:true});
    await page.locator('#encounterExport').scrollIntoViewIfNeeded();
    const actions=await page.evaluate(()=>{const panel=document.getElementById('detailPanel').getBoundingClientRect(),timeline=document.querySelector('.timeline').getBoundingClientRect();return {columns:getComputedStyle(document.querySelector('.encounter-actions')).gridTemplateColumns,overflow:document.documentElement.scrollWidth>innerWidth,gap:timeline.top-panel.bottom,buttons:[...document.querySelectorAll('.encounter-actions button')].map(el=>{const r=el.getBoundingClientRect();return {id:el.id,left:r.left,right:r.right,top:r.top,bottom:r.bottom};})};});
    if(actions.overflow||actions.gap<8||actions.buttons.some(b=>b.left<0||b.right>width||b.top<0||b.bottom>844))throw Error('Mobile encounter actions do not fit: '+JSON.stringify(actions));checks++;console.log('PASS320px mobile action grid fits: '+JSON.stringify(actions));
    await page.screenshot({path:path.join(__dirname,'space-astra-final-mobile-actions.png'),fullPage:true});
   }else{
    await page.locator('#scaleToggle').click();await page.locator('#encounterRun').click();await page.locator('#encounterSystemView').click();
    await page.locator('#orbitsToggle').click();await page.locator('#labelsToggle').click();
    await page.locator('#encounterToggle').click();await page.locator('#encounterReadout').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);await page.screenshot({path:path.join(__dirname,'space-astra-final-target-hyperbola.png'),fullPage:true});
    const d=await page.evaluate(()=>window.solAtlasDiagnostics().encounter);if(d.cameraMode!=='target'||d.conic.collision||d.conic.deflectionRadians<2)throw Error('Strongly curved target view missing');checks++;console.log('PASS gravity-focused target capture: '+JSON.stringify({mode:d.cameraMode,deflectionDegrees:d.conic.deflectionRadians*180/Math.PI,periapsisKm:d.conic.periapsisKm,peakSpeedKmS:d.conic.peakSpeedKmS}));
   }
   await context.close();
  }
  if(errors.length)throw Error(JSON.stringify(errors));checks++;console.log('PASS capture runtime has no errors');console.log(`SUMMARY ${checks}/${checks} checks passed`);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
