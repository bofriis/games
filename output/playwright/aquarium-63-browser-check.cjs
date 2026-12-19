'use strict';
// Run with a local Playwright installation. Set CHROMIUM to override its bundled browser.
const { chromium } = require('playwright');
const path = require('node:path');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const url = pathToFileURL(path.resolve(__dirname, '../../aquarium-openai-6.3-astra-ultra.html')).href;
const errors = [];
let checks = 0;
const check = (v, msg) => { assert.ok(v, msg); checks++; };
const shot = (page, name) => page.screenshot({path: path.join(__dirname, 'aquarium-63-' + name + '.png')});
const count = page => page.evaluate(() => pellets.length+eaten+expired);
async function layout(page) {
  const issues = await page.evaluate(() => {
    const issues = [];
    if(document.documentElement.scrollWidth>innerWidth) issues.push('horizontal overflow');
    for (const b of document.querySelectorAll('main button')) {
      const r=b.getBoundingClientRect();
      if (!r.width) continue;
      if (r.left<0 || r.right>innerWidth || r.top<0 || r.bottom>innerHeight) issues.push(b.id+' outside viewport');
      if (!(b.innerText.trim() || b.ariaLabel)) issues.push(b.id+' missing accessible name');
      if (document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')!==b) issues.push(b.id+' covered');
    }
    return issues;
  });
  check(!issues.length,'layout errors '+JSON.stringify(issues));
}
async function open(browser,width,height,mode) {
  const mobile = mode==='mobile';
  const page=await browser.newPage({offline:true,viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1});
  page.setDefaultTimeout(15000);
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
  if (mode==='soft') await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){return type.includes('webgl') ? null : get.call(this,type,...args)};
  });
  await page.goto(url);
  await page.waitForFunction(()=>time>.12);
  check(await page.evaluate(()=>fish.length===28 && new Set(fish.map(f=>f.type)).size===4),'population');
  check(await page.evaluate(()=>canvas.id)===(mode==='soft'?'paper':'tank'),'renderer '+mode);
  check(await page.isHidden('#error'),'no drawing errors');
  await layout(page);
  return page;
}
async function desktop(browser) {
  const page=await open(browser,1440,900,'desktop');
  const start=await page.evaluate(()=>fish.map(f=>f.p));
  await shot(page,'day');
  await page.waitForFunction(p=>fish.every((f,i)=>distance(p[i],f.p)>.03),start);
  await page.click('#feed');
  await page.waitForFunction(()=>pellets.some(p=>p.hunter));
  check(await count(page)===8,'feed button');
  await shot(page,'feeding');
  await page.waitForFunction(()=>eaten===8);
  check(await page.evaluate(()=>fish.filter(f=>f.fed).length>1 && !expired),'multiple fish ate');
  await page.click('#guide');
  await page.waitForSelector('dialog[open]');
  check(await page.locator('#species li').count()===4,'field guide');
  check((await page.innerText('#eaten')).trim()==='8','visible feeding count');
  await shot(page,'guide');
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog',{state:'hidden'});
  await page.click('#pause');
  await page.waitForFunction(()=>paused);
  const t=await page.evaluate(()=>time);
  await page.mouse.click(720,455);
  await page.waitForTimeout(225);
  check(await page.evaluate(()=>time)===t && await count(page)===8,'pause freezes time and feeding');
  await page.keyboard.press('p');
  await page.waitForFunction(t=>time>t,t);
  await page.mouse.move(620,410);
  await page.mouse.down();
  await page.mouse.move(878,476,{steps:10});
  await page.mouse.up();
  await page.waitForFunction(()=>Math.abs(camera.yaw)>.01 || Math.abs(camera.x)>.1);
  check(await count(page)===8,'no food on drag');
  await page.click('#closer');
  await page.waitForFunction(()=>camera.zoom>1.025);
  await shot(page,'close');
  await page.click('#reset');
  await page.waitForFunction(()=>Math.abs(camera.zoom-1)<.01 && Math.abs(camera.x)<.01 && Math.abs(camera.yaw)<.01);
  await page.focus('#glass');
  await page.keyboard.press('Space');
  check(await count(page)===16,'feed with keyboard');
  await page.mouse.click(950,380);
  check(await count(page)===24,'feed with mouse');
  await page.click('#light');
  await page.waitForFunction(()=>day<.05);
  await shot(page,'moonlight');
  await page.waitForFunction(()=>eaten===24);
  await page.keyboard.press('l');
  await page.waitForFunction(()=>day>.95);
  if(await page.isVisible('#fullscreen')){
    await page.click('#fullscreen');
    await page.waitForFunction(()=>!!document.fullscreenElement);
    await page.keyboard.press('f');
    await page.waitForFunction(()=>!document.fullscreenElement);
  }
  check(await page.evaluate(()=>canvas.getContext('webgl2').getError())===0,'no GL errors');
  console.log('Desktop swimming, feeding, camera, field guide, pause, moonlight and fullscreen passed');
  const loss=await page.evaluate(()=>{
    const ext=window.testLoss=canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
    if(!ext) return false;
    ext.loseContext();
    return true;
  });
  if(loss) {
    await page.waitForFunction(()=>canvas.id==='paper');
    await page.click('#feed');
    await page.waitForFunction(()=>eaten===32);
    check(await page.isHidden('#error'),'context loss preserves simulation and feeding');
    await page.evaluate(()=>window.testLoss.restoreContext());
    await page.waitForFunction(()=>canvas.id==='tank' && !canvas.getContext('webgl2').isContextLost());
    await page.click('#feed');
    await page.waitForFunction(()=>eaten===40);
    check(await page.evaluate(()=>canvas.id==='tank' && !canvas.getContext('webgl2').getError()),'context restoration');
    console.log('WebGL context loss and restoration passed');
  }
  await page.close();
}
async function mobile(browser) {
  const page=await open(browser,390,844,'mobile');
  await shot(page,'portrait');
  await page.touchscreen.tap(155,350);
  check(await count(page)===8,'touch feed');
  await page.waitForFunction(()=>eaten===8);
  await page.tap('#guide');
  await page.waitForSelector('dialog[open]');
  await shot(page,'portrait-guide');
  await page.tap('#close');
  const cdp=await page.context().newCDPSession(page);
  const pinch=(type,spread)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:spread?[-1,1].map((s,id)=>({x:195+s*spread,y:430,id})):[]});
  await pinch('touchStart',40);
  await pinch('touchMove',66);
  await pinch('touchEnd',0);
  await page.waitForFunction(()=>camera.zoom>1.3);
  check(await count(page)===8,'no food on pinch');
  await page.tap('#reset');
  for(const [width,height] of [[320,568],[844,390],[640,560]]){
    await page.setViewportSize({width,height});
    await page.waitForFunction(()=>Math.abs(canvas.width/canvas.height - innerWidth/innerHeight)<.01);
    await layout(page);
    await shot(page,'width-'+width);
  }
  await page.tap('#feed');
  await page.waitForFunction(()=>eaten===16);
  check(await count(page)===16,'touch feed after resizing');
  console.log('Mobile feeding, guide and layouts passed');
  await page.close();
}
async function soft(browser) {
  const page=await open(browser,1280,800,'soft');
  await shot(page,'fallback');
  await page.mouse.click(455,285);
  await page.waitForFunction(()=>eaten===8);
  check(await count(page)===8,'software feed');
  console.log('Canvas fallback passed');
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true});
  try {
    for(const run of [desktop,mobile,soft]) if(process.argv.length===2 || process.argv.includes(run.name))await run(browser);
    check(errors.length===0,'no script errors or external requests');
    console.log({checks,errors});
  } finally { if(errors.length)console.error(errors);await browser.close() }
})().catch(err=>{console.error(err);process.exitCode=1});
