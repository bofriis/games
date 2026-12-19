// Continuous flyby regression: physical recoil, display agreement, and separate timeline controls.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const target=pathToFileURL(path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html')).href;
const checks=[],errors=[];
const norm=v=>Math.hypot(...v),sub=(a,b)=>a.map((v,i)=>v-b[i]),add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(v,s)=>v.map(x=>x*s),dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const near=(a,b,absolute=1e-7,relative=1e-9)=>norm(sub(a,b))<=absolute+relative*Math.max(norm(a),norm(b));
function check(name,pass,evidence){checks.push({name,pass:!!pass,evidence});console.log(`${pass?'PASS':'FAIL'} ${name}: ${JSON.stringify(evidence)}`);}
async function snapshot(page){return page.evaluate(()=>window.solAtlasDiagnostics());}
async function scrub(page,progress){await page.locator('#encounterProgress').evaluate((el,v)=>{el.step='any';el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}));},progress);return snapshot(page);}
async function setInput(page,id,value){const el=page.locator('#'+id);await el.fill(String(value));await el.dispatchEvent('change');await el.blur();}
function pairSummary(s){const d=s.encounter,p=d.livePair;return {progress:d.progress,aftermathProgress:d.aftermathProgress,mode:d.cameraMode,seconds:d.localTimeSeconds,targetOffsetKm:p.targetOffsetKm,targetDeltaVelocityKmS:p.targetDeltaVelocityKmS,targetAccelerationKmS2:p.targetAccelerationKmS2,recoilScale:p.recoilScale};}
function pairPositions(s){
 const p=s.encounter.livePair;
 return {targetPhysical:p.targetPhysicalPositionKm,visitorPhysical:p.visitorPhysicalPositionKm,targetRender:p.targetDisplayPosition,visitorRender:p.visitorDisplayPosition,units:p.renderUnitsPerKm};
}
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(target);await page.waitForFunction(()=>document.getElementById('boot').classList.contains('done'));
  await page.locator('#encounterToggle').click();
  await page.locator('#encounterVisitor').selectOption('rogue-jupiter');await page.locator('#encounterTarget').selectOption('earth');await page.locator('#encounterPassage').selectOption('medium');
  await page.locator('#encounterVisualScale').selectOption('1');await page.locator('#encounterRun').click();
  const initial=await scrub(page,0),start=initial.encounter.livePair;
  check('flyby starts in the target view with an unperturbed target baseline',initial.encounter.cameraMode==='target'&&initial.encounter.aftermathProgress===0&&norm(start.targetOffsetKm)<1e-8&&norm(start.targetDeltaVelocityKmS)<1e-10,pairSummary(initial));
  const inbound=await scrub(page,.2),d=inbound.encounter,p=d.livePair,positions=pairPositions(inbound);
  check('planet accelerates and moves before closest approach',d.localTimeSeconds<0&&norm(p.targetOffsetKm)>1&&norm(p.targetDeltaVelocityKmS)>1e-5&&norm(p.targetAccelerationKmS2)>0,pairSummary(inbound));
  const liveReadout=await page.locator('#encounterForceReadout').innerText();
  check('live encounter readout exposes changing physical acceleration and recoil',liveReadout.includes('target acceleration')&&liveReadout.includes('recoil Δv')&&liveReadout.includes('displacement')&&liveReadout.includes('since entry'),liveReadout);
  const separation=p.relativePositionKm||d.localState.positionKm;
  check('mutual acceleration points toward the other body and balances by mass',dot(p.targetAccelerationKmS2,separation)>0&&dot(p.visitorAccelerationKmS2,separation)<0&&near(add(mul(p.targetAccelerationKmS2,1-p.massFraction),mul(p.visitorAccelerationKmS2,p.massFraction)),[0,0,0],1e-12),{targetAcceleration:p.targetAccelerationKmS2,visitorAcceleration:p.visitorAccelerationKmS2,massFraction:p.massFraction});
  check('live physical positions share the exact relative two-body trajectory',near(sub(positions.visitorPhysical,positions.targetPhysical),separation,.0001)&&near(sub(positions.targetPhysical,inbound.bodies.earth.physicalPositionKm),p.targetOffsetKm,.0001),{positions,separation,offset:p.targetOffsetKm});
  check('visible planet and visitor share physical separation and target recoil',near(sub(positions.visitorRender,positions.targetRender),mul(separation,positions.units),1e-7)&&near(sub(positions.targetRender,inbound.bodies.earth.position),mul(p.targetOffsetKm,p.recoilScale*positions.units),1e-7)&&near(inbound.bodies.earth.displayedRenderPosition,positions.targetRender),{positions,body:inbound.bodies.earth.displayedRenderPosition,recoilScale:p.recoilScale});
  const before=await scrub(page,.24999),after=await scrub(page,.25001),middle=await scrub(page,.25);
  const derivative=mul(sub(after.encounter.livePair.targetOffsetKm,before.encounter.livePair.targetOffsetKm),1/(after.encounter.localTimeSeconds-before.encounter.localTimeSeconds));
  check('live target velocity agrees with the derivative of target displacement',near(derivative,middle.encounter.livePair.targetDeltaVelocityKmS,1e-6,1e-6),{derivative,reported:middle.encounter.livePair.targetDeltaVelocityKmS});
  const beforePeri=await scrub(page,.4999),afterPeri=await scrub(page,.5001);
  const elapsed=afterPeri.encounter.localTimeSeconds-beforePeri.encounter.localTimeSeconds;
  const moved=norm(sub(afterPeri.encounter.livePair.targetOffsetKm,beforePeri.encounter.livePair.targetOffsetKm));
  const speed=Math.max(norm(afterPeri.encounter.livePair.targetDeltaVelocityKmS),norm(beforePeri.encounter.livePair.targetDeltaVelocityKmS));
  check('periapsis has continuous recoil and no automatic aftermath transition',beforePeri.encounter.cameraMode==='target'&&afterPeri.encounter.cameraMode==='target'&&afterPeri.encounter.aftermathProgress===0&&beforePeri.encounter.localTimeSeconds<0&&afterPeri.encounter.localTimeSeconds>0&&moved<=speed*elapsed*1.01,{before:pairSummary(beforePeri),after:pairSummary(afterPeri),moved,elapsed});
  await scrub(page,.49);await page.locator('#encounterRun').click();await page.waitForFunction(()=>window.solAtlasDiagnostics().encounter.progress>.51,null,{timeout:10000});
  const animatedPeri=await snapshot(page);await page.locator('#encounterRun').click();
  check('animated flyby crosses periapsis without switching views',animatedPeri.encounter.cameraMode==='target'&&animatedPeri.encounter.aftermathProgress===0&&animatedPeri.encounter.progress>.51,pairSummary(animatedPeri));
  const outbound=await scrub(page,.8);
  check('outbound flyby remains a live local encounter',outbound.encounter.cameraMode==='target'&&outbound.encounter.aftermathProgress===0&&outbound.encounter.localTimeSeconds>0&&norm(outbound.encounter.livePair.relativePositionKm)>outbound.encounter.conic.periapsisKm,pairSummary(outbound));
  const physicalBefore=pairSummary(outbound),offsetBefore=outbound.encounter.livePair.targetOffsetKm;
  await page.locator('#encounterVisualScale').selectOption('100');const scaled=await snapshot(page),sp=pairPositions(scaled);
  check('recoil magnification changes only the shared display translation',near(scaled.encounter.livePair.targetOffsetKm,offsetBefore)&&near(sub(sp.visitorRender,sp.targetRender),mul(scaled.encounter.livePair.relativePositionKm,sp.units))&&scaled.encounter.livePair.recoilScale===100&&near(sub(sp.targetRender,scaled.bodies.earth.position),mul(offsetBefore,100*sp.units)),{before:physicalBefore,after:pairSummary(scaled),positions:sp});
  check('strong exit gravity preserves live flyby and withholds unsupported aftermath',scaled.encounter.conic.exitFocusingRatio>.1&&await page.locator('#encounterSystemView').isDisabled()&&scaled.encounter.cameraMode==='target'&&norm(scaled.encounter.livePair.targetOffsetKm)>0&&scaled.encounter.gravityResponses.every(r=>r.deltaVMS===null&&r.shiftKm===null),{exitFocusingRatio:scaled.encounter.conic.exitFocusingRatio,mode:scaled.encounter.cameraMode,statuses:scaled.encounter.gravityResponses.map(r=>r.status)});
  await page.locator('#encounterClear').click();await page.locator('#encounterPreset').selectOption('asteroid');await page.locator('#encounterVisualScale').selectOption('1');await page.locator('#encounterRun').click();
  const projectionStart=await scrub(page,.8),projectionOffset=projectionStart.encounter.livePair.targetOffsetKm;
  await page.locator('#encounterSystemView').click();let s=await snapshot(page);
  check('aftermath begins only after an explicit projection action',s.encounter.cameraMode==='system'&&s.encounter.aftermathProgress===0&&s.encounter.progress===.8,{progress:s.encounter.progress,aftermathProgress:s.encounter.aftermathProgress,mode:s.encounter.cameraMode});
  s=await scrub(page,.6);
  check('aftermath scrubbing has independent progress and leaves flyby time intact',s.encounter.cameraMode==='system'&&s.encounter.aftermathProgress===.6&&s.encounter.progress===.8,{progress:s.encounter.progress,aftermathProgress:s.encounter.aftermathProgress,reactionProgress:s.encounter.reactionProgress});
  await page.locator('#encounterSystemView').click();s=await snapshot(page);
  check('returning to flyby restores its previous physical state',s.encounter.cameraMode==='target'&&s.encounter.progress===.8&&near(s.encounter.livePair.targetOffsetKm,projectionOffset),pairSummary(s));
  await page.locator('#encounterRun').focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>window.solAtlasDiagnostics().encounter.progress>.8,null,{timeout:10000});s=await snapshot(page);
  check('keyboard activation resumes the local encounter',s.encounter.phase==='running'&&s.encounter.progress>.8&&s.simDay===initial.simDay,{phase:s.encounter.phase,progress:s.encounter.progress,epoch:s.simDay});
  await page.keyboard.press('Enter');s=await snapshot(page);check('keyboard activation pauses without resetting the encounter',s.encounter.phase==='paused'&&s.encounter.progress>.8,{phase:s.encounter.phase,progress:s.encounter.progress});
  await scrub(page,1);await page.locator('#encounterRun').click();s=await snapshot(page);
  check('replay returns from completed flyby to its launch state',s.encounter.cameraMode==='target'&&s.encounter.progress<1&&s.encounter.visible,{phase:s.encounter.phase,progress:s.encounter.progress,mode:s.encounter.cameraMode});
  await page.locator('#encounterClear').click();s=await snapshot(page);
  check('clearing restores the original atlas positions',!s.encounter.visible&&s.encounter.phase==='idle'&&Object.keys(initial.bodies).every(id=>near(s.bodies[id].physicalPositionKm,initial.bodies[id].physicalPositionKm))&&near(s.bodies.earth.displayedRenderPosition,s.bodies.earth.position),{phase:s.encounter.phase,visible:s.encounter.visible,epoch:s.simDay});
  await page.locator('#encounterPreset').selectOption('comet');await page.locator('#encounterRun').click();
  const contact=await scrub(page,1),cp=contact.encounter.livePair;
  check('full collision timeline ends at first contact with moving target',contact.encounter.conic.collision&&contact.encounter.phase==='complete'&&contact.encounter.cameraMode==='target'&&Math.abs(norm(cp.relativePositionKm)-contact.encounter.conic.contactDistanceKm)<1e-5&&norm(cp.targetOffsetKm)>0&&await page.locator('#encounterSystemView').isDisabled(),{phase:contact.encounter.phase,progress:contact.encounter.progress,separation:norm(cp.relativePositionKm),contactDistance:contact.encounter.conic.contactDistanceKm,targetOffset:cp.targetOffsetKm});
  await page.locator('#encounterClear').click();await page.locator('#encounterPreset').selectOption('asteroid');await page.locator('#encounterVisualScale').selectOption('auto');await page.locator('#encounterRun').click();
  const asteroid=await scrub(page,.35);
  check('small asteroid recoil remains physically small and visibly labelled as amplified',norm(asteroid.encounter.livePair.targetOffsetKm)>0&&norm(asteroid.encounter.livePair.targetOffsetKm)<.001&&asteroid.encounter.livePair.recoilScale>1,pairSummary(asteroid));
  await page.locator('#encounterToggle').click();await page.screenshot({path:path.join(__dirname,'space-astra-continuous-inbound.png'),fullPage:true});
  await page.locator('#space').focus();await page.keyboard.press('Space');s=await snapshot(page);
  check('canvas Space preserves atlas-playback shortcut and clears encounter',!s.encounter.visible&&await page.locator('#playButton').getAttribute('aria-pressed')==='true',{visible:s.encounter.visible,phase:s.encounter.phase});
  await page.locator('#playButton').click();
  check('continuous flyby checks have no browser errors',errors.length===0,errors);
  await context.close();
 }finally{await browser.close();}
 const failed=checks.filter(c=>!c.pass);console.log(`SUMMARY ${checks.length-failed.length}/${checks.length} checks passed`);process.exitCode=failed.length?1:0;
})().catch(e=>{console.error(e);process.exitCode=2;});
