// Focused end-to-end scientific and UTC-control checks; no new dependencies.
const { chromium } = require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const target = pathToFileURL(path.resolve(__dirname, '../../space-openai-6.0-astra-ultra.html')).href;
const checks = [], errors = [], requests = [];
function check(name, pass, evidence) {
  checks.push({name, pass: !!pass, evidence});
  process.stdout.write(`${pass ? 'PASS' : 'FAIL'} ${name}: ${JSON.stringify(evidence)}\n`);
}
async function epoch(page, value) {
  await page.locator('#epochInput').fill(value);
  await page.locator('#epochApply').click();
}
async function sample(page) {
  return page.evaluate(() => ({...window.solAtlasDiagnostics(), facts: document.getElementById('observationFacts').innerText,
    phaseVisible: getComputedStyle(document.getElementById('phaseDisc')).display !== 'none',
    factCount: document.getElementById('observationFacts').children.length,
    viewDisabled: document.getElementById('measureView').disabled,
    context: document.getElementById('measureContext').textContent}));
}
async function boot(context) {
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
  page.on('request', r => { if (/^https?:/.test(r.url())) requests.push(r.url()); });
  await page.goto(target);
  await page.waitForFunction(() => document.getElementById('boot').classList.contains('done'));
  return page;
}
(async () => {
  const browser = await chromium.launch({headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader']});
  try {
    const context = await browser.newContext({viewport:{width:1440,height:900}, reducedMotion:'reduce'});
    const page = await boot(context);
    await page.waitForFunction(() => window.solAtlasDiagnostics().surfaceMaps.bodies.earth.state === 'ready');
    const earthMap = await page.evaluate(() => window.solAtlasDiagnostics().surfaceMaps.bodies.earth);
    check('Earth uses the embedded 2048px natural-colour Blue Marble map', earthMap.width===2048 && earthMap.height===1024 && earthMap.label.includes('Blue Marble 2002') && earthMap.delivery==='embedded-offline', earthMap);
    await epoch(page, '2000-01-01T12:00');
    let s = await sample(page);
    check('UTC J2000 jump sets exact epoch and pauses', s.simDay === 0 && await page.locator('#playButton').getAttribute('aria-pressed') === 'false', {simDay:s.simDay});
    const moonDistance = Math.hypot(...s.bodies.moon.physicalPositionKm.map((n,i)=>n-s.bodies.earth.physicalPositionKm[i]));
    const m = s.observation;
    check('Earth-Moon observations agree with physical geometry', m.originId==='earth' && m.targetId==='moon' && Math.abs(m.distanceKm-moonDistance)<1e-6 && Math.abs(m.lightSeconds-moonDistance/299792.458)<1e-10 && m.angularDiameterDeg>.4 && m.angularDiameterDeg<.6 && m.illuminatedFraction>=0 && m.illuminatedFraction<=1 && s.factCount===6, m);
    await page.locator('#measureOrigin').selectOption('moon');
    s=await sample(page);
    check('same origin and target clears readings and disables view', !s.observation && s.factCount===0 && s.viewDisabled && !s.phaseVisible, {observation:s.observation,factCount:s.factCount,viewDisabled:s.viewDisabled,phaseVisible:s.phaseVisible});
    await page.locator('#measureOrigin').selectOption('earth');
    s=await sample(page);
    check('restoring a valid pair restores all observation readings', s.factCount===6 && !s.viewDisabled && s.phaseVisible, {factCount:s.factCount,viewDisabled:s.viewDisabled,phaseVisible:s.phaseVisible});
    await page.locator('#measureTarget').selectOption('sun');
    s=await sample(page);
    check('Sun measurements use self-luminous display', s.observation.angularDiameterDeg>.5 && s.observation.angularDiameterDeg<.56 && s.observation.lightSeconds>480 && s.observation.lightSeconds<510 && s.observation.illuminatedFraction===null && !s.phaseVisible && s.facts.includes('Self-luminous'), {observation:s.observation,phaseVisible:s.phaseVisible,facts:s.facts});
    await page.locator('#measureTarget').selectOption('voyager-1');
    s=await sample(page);
    check('spacecraft measurements identify schematic markers without invented diameter', s.observation.angularDiameterDeg===null && s.observation.illuminatedFraction===null && !s.phaseVisible && s.facts.includes('Schematic marker') && s.facts.includes('Not modelled'), {observation:s.observation,phaseVisible:s.phaseVisible,facts:s.facts});
    await page.locator('#measureTarget').selectOption('moon');
    await page.locator('#measureView').click();
    await page.waitForFunction(() => document.getElementById('observerReadout').dataset.targetId === 'moon');
    const sky=await page.locator('#observerReadout').evaluate(el=>({...el.dataset,origin:document.getElementById('observerOrigin').textContent}));
    check('Observation desk opens the selected true-angle sky', sky.targetId==='moon' && sky.origin.includes('Earth'), sky);
    await page.locator('#exitObserverButton').click();
    await epoch(page,'2090-01-01T12:00');
    check('dates beyond JPL fit show extrapolation disclosure', (await page.locator('#epochNote').innerText()).includes('extrapolated'), await page.locator('#epochNote').innerText());
    const beforeInvalid=(await sample(page)).simDay;
    await epoch(page,'1800-01-01T12:00');
    s=await sample(page);
    check('out-of-range UTC date is rejected without changing epoch', s.simDay===beforeInvalid && await page.locator('#epochInput').getAttribute('aria-invalid')==='true' && (await page.locator('#epochError').innerText()).includes('1900'), {before:beforeInvalid,after:s.simDay,error:await page.locator('#epochError').innerText()});
    await page.locator('#epochInput').fill('');
    await page.locator('#epochApply').click();
    check('empty UTC input is rejected without changing epoch', (await sample(page)).simDay===beforeInvalid && await page.locator('#epochInput').getAttribute('aria-invalid')==='true', {error:await page.locator('#epochError').innerText()});
    await epoch(page,'2000-01-01T12:00');
    await page.locator('#epochForward').click();
    check('one-day advance is exactly one UTC day and clears validation state', (await sample(page)).simDay===1 && !(await page.locator('#epochInput').getAttribute('aria-invalid')), {day:(await sample(page)).simDay,input:await page.locator('#epochInput').inputValue()});
    await page.locator('#epochBack').click();
    check('one-day reverse restores epoch', (await sample(page)).simDay===0, {day:(await sample(page)).simDay});
    await epoch(page,'1900-01-01T12:00');
    const lower=(await sample(page)).simDay;
    await page.locator('#epochBack').click();
    check('backward step clamps at lower epoch limit', (await sample(page)).simDay===lower, {lower,actual:(await sample(page)).simDay});
    await epoch(page,'2100-01-01T12:00');
    const upper=(await sample(page)).simDay;
    await page.locator('#epochForward').click();
    check('forward step clamps at upper epoch limit', (await sample(page)).simDay===upper, {upper,actual:(await sample(page)).simDay});
    await epoch(page,'2026-09-24T12:00');
    await page.locator('#playButton').click();
    await page.locator('#epochInput').fill('2001-02-03T04:05');
    await page.locator('#epochInput').blur();
    await page.waitForTimeout(400);
    check('in-progress UTC edit survives running playback', await page.locator('#epochInput').inputValue()==='2001-02-03T04:05', {input:await page.locator('#epochInput').inputValue()});
    await page.locator('#epochApply').click();
    await page.locator('#encounterRun').click();
    await page.locator('#epochForward').click();
    s=await sample(page);
    check('epoch change clears encounter launched at the previous date', !s.encounter.visible && s.encounter.phase==='idle', {visible:s.encounter.visible,phase:s.encounter.phase});
    await page.locator('#eclipseDemo').click();
    s=await sample(page);
    const eclipseDate=await page.locator('#epochInput').inputValue();
    check('lunar eclipse demo sets UTC epoch and distinguishes shadow from phase', eclipseDate==='2025-09-07T18:12' && s.observation.originId==='earth' && s.observation.targetId==='moon' && s.observation.illuminatedFraction>.99 && s.observation.centreSunVisibility===0 && s.context.includes('In eclipse') && await page.locator('#objectName').innerText()==='Moon' && await page.locator('#playButton').getAttribute('aria-pressed')==='false', {date:eclipseDate,observation:s.observation,context:s.context});
    await page.screenshot({path:path.join(__dirname,'space-astra-science-desktop.png'),fullPage:true});
    await context.close();
    for(const width of [390,320]) {
      const mobile=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
      const p=await boot(mobile);
      await p.locator('.rail-button[data-focus="earth"]').click();
      await p.locator('#infoToggle').click();
      if(!(await p.locator('#detailPanel').evaluate(el=>el.classList.contains('open')))) await p.locator('#infoToggle').click();
      await p.waitForTimeout(200);
      const layout=await p.evaluate(()=>{
        const r=id=>{const b=document.querySelector(id).getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom};};
        return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,panel:r('#detailPanel'),timeline:r('.timeline'),input:r('#epochInput'),button:r('#epochApply'),forward:r('#epochForward')};
      });
      check(`${width}px mobile UTC controls and drawer fit the viewport`, layout.scrollWidth<=width && layout.panel.bottom<=layout.timeline.top && [layout.input,layout.button,layout.forward].every(r=>r.left>=0 && r.right<=width && r.top>=0 && r.bottom<=844),layout);
      await p.locator('#measureTarget').selectOption('mars');
      await p.locator('#measureView').click();
      await p.waitForFunction(() => document.getElementById('observerReadout').dataset.targetId === 'mars');
      const view=await p.evaluate(()=>({open:document.getElementById('detailPanel').classList.contains('open'),target:document.getElementById('observerReadout').dataset.targetId,scrollWidth:document.documentElement.scrollWidth}));
      check(`${width}px observation action opens unobstructed sky`, !view.open && view.target==='mars' && view.scrollWidth<=width,view);
      await p.screenshot({path:path.join(__dirname,`space-astra-science-mobile-${width}.png`),fullPage:true});
      await mobile.close();
    }
    check('science checks have no browser errors or external network requests',errors.length===0 && requests.length===0,{errors,requests});
  } finally {await browser.close();}
  const failed=checks.filter(c=>!c.pass);
  process.stdout.write(`SUMMARY ${checks.length-failed.length}/${checks.length} checks passed\n`);
  process.exitCode=failed.length?1:0;
})().catch(e=>{console.error(e);process.exitCode=2;});
