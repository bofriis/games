// Focused real-file impact/action/aftermath verification; no physics or app hooks changed.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const file=path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html'),checks=[],errors=[],evidence={};let browser,page;
const norm=v=>Math.hypot(...v),sub=(a,b)=>a.map((v,i)=>v-b[i]);
function check(name,pass,data){checks.push({name,pass:!!pass,evidence:data});console.log(`${pass?'PASS':'FAIL'} ${name}: ${JSON.stringify(data)}`);}
const snapshot=()=>page.evaluate(()=>solAtlasDiagnostics());
const wait=(predicate,arg,timeout=15000)=>page.waitForFunction(predicate,arg,{timeout,polling:40});
async function lab(){if(await page.locator('#detailPanel').getAttribute('aria-hidden')==='true')await page.locator('#encounterToggle').click();}
async function effectScrub(progress){await page.locator('#impactProgress').evaluate((el,p)=>{el.value=String(p);el.dispatchEvent(new Event('input',{bubbles:true}));},progress);await page.waitForTimeout(400);return(await snapshot()).nbody;}
async function physicalSeek(progress){await page.locator('#encounterProgress').evaluate((el,p)=>{const step=el.step;el.step='any';el.value=String(p);el.dispatchEvent(new Event('input',{bubbles:true}));el.step=step;},progress);await wait(()=>solAtlasDiagnostics().nbody.streaming.pendingSeekSeconds===null);await page.waitForTimeout(150);return(await snapshot()).nbody;}
async function waitImpact(label){
 const started=Date.now();let reported=started;
 while(true){const n=(await snapshot()).nbody;if(n.error||n.impactError)throw Error(n.error||n.impactError);if(n.impact)return n;if(n.collision&&!n.collision.ids.includes('earth'))throw Error('Unexpected collision '+JSON.stringify(n.collision));
  if(Date.now()-started>90000)throw Error(label+' did not reach impact within90s');
  if(Date.now()-reported>15000){console.log('PROGRESS '+label+' '+JSON.stringify({wallSeconds:(Date.now()-started)/1000,timeSeconds:n.timeSeconds,reached:n.reachedSeconds,status:n.status,phase:n.phase,targeting:n.targeting?.status}));reported=Date.now();}
  await page.waitForTimeout(250);
 }
}
async function drawStats(){return page.evaluate(()=>({draw:window.__impactDraw,glError:solAtlasLightingDiagnostics.snapshot().glError}));}
async function capture(name){await page.screenshot({path:path.join(__dirname,'space-astra-impact-'+name+'.png'),animations:'disabled',timeout:20000});}
async function widthCheck(label){const bounds=await page.evaluate(()=>({w:innerWidth,document:document.documentElement.scrollWidth,body:document.body.scrollWidth,panel:document.getElementById('impactPanel').getBoundingClientRect().toJSON(),hud:document.getElementById('encounterHud').getBoundingClientRect().toJSON()}));check(label,bounds.document<=bounds.w&&bounds.body<=bounds.w&&bounds.panel.left>=-1&&bounds.panel.right<=bounds.w+1,bounds);}
async function main(){
 evidence.sourceHash=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'no-preference'});
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.addInitScript(()=>{
  const Base=Worker;window.Worker=class extends Base{postMessage(data,...args){if(data.task==='plan-impact')window.__impactLaunch=structuredClone(data);return super.postMessage(data,...args);}};
  const P=WebGL2RenderingContext.prototype,locations=new WeakMap(),values=new WeakMap();let current;
  const get=P.getUniformLocation;P.getUniformLocation=function(program,name){const location=get.call(this,program,name);if(location)locations.set(location,{program,name});return location;};
  const use=P.useProgram;P.useProgram=function(program){current=program;return use.call(this,program);};
  const uniform=P.uniform1f;P.uniform1f=function(location,value){const key=locations.get(location);if(key){if(!values.has(key.program))values.set(key.program,{});values.get(key.program)[key.name]=value;}return uniform.call(this,location,value);};
  const clear=P.clear;P.clear=function(...args){window.__impactDraw={bodies:[],instanced:[]};return clear.apply(this,args);};
  const draw=P.drawElements;P.drawElements=function(...args){const v=values.get(current);if(v&&'uBodyRadiusKm'in v)window.__impactDraw?.bodies.push({radiusKm:v.uBodyRadiusKm,selected:v.uSelected});return draw.apply(this,args);};
  const instances=P.drawArraysInstanced;P.drawArraysInstanced=function(...args){window.__impactDraw?.instanced.push({mode:args[0],vertices:args[2],instances:args[3]});return instances.apply(this,args);};
 });
 await page.goto(pathToFileURL(file).href);await wait(()=>document.getElementById('boot').classList.contains('done'),null,60000);
 await page.locator('#epochInput').fill('2027-03-07T23:27');await page.locator('#epochApply').click();await lab();
 await page.locator('#encounterPreset').selectOption('earth-impact');await page.locator('#encounterPassage').selectOption('custom');await page.locator('#encounterPeriapsis').fill('215');await page.locator('#encounterTarget').click();
 let d=await snapshot();check('reported Earth/Chicxulub setup remains an explicit Custom215 flyby until impact action',d.encounter.targetId==='earth'&&d.encounter.visitorId==='chicxulub'&&d.encounter.periapsisRadii===215&&await page.locator('#encounterPassage').inputValue()==='custom',{encounter:d.encounter.targetId,aim:d.encounter.periapsisRadii});
 await page.locator('#encounterImpactRun').click();await wait(()=>solAtlasDiagnostics().nbody.timeSeconds>0);
 d=await snapshot();let n=d.nbody;
 check('Simulate impact switches to Surface strike and starts a real aimed fly-in without premature effects',await page.locator('#encounterPassage').inputValue()==='impact'&&d.encounter.periapsisRadii===.5&&n.timeSeconds>0&&!n.impact&&n.targeting.status==='planned',{aim:d.encounter.periapsisRadii,timeSeconds:n.timeSeconds,targeting:n.targeting.status});
 const launch=await page.evaluate(()=>__impactLaunch);check('shooting preserves all natural initial states and all initial velocities',n.initialBodies.every((b,i)=>JSON.stringify(b.velocityKmS)===JSON.stringify(launch.bodies[i].velocityKmS)&&(i===launch.visitorIndex||JSON.stringify(b)===JSON.stringify(launch.bodies[i]))),{bodyCount:n.initialBodies.length});
 n=await waitImpact('Chicxulub');evidence.chicxulubContact=n;
 check('actual Earth contact starts aftermath while coupled orbital clock stops at first contact',n.collision.branch==='actual'&&n.collision.ids.includes('earth')&&n.collision.ids.includes('visitor')&&n.timeSeconds===n.collision.timeSeconds&&n.impact.playing&&!n.streaming.playing&&n.targeting.verified&&n.phase==='limited',{collision:n.collision,timeSeconds:n.timeSeconds,playing:n.impact.playing});
 await page.locator('#playButton').click();n=(await snapshot()).nbody;const pausedSeconds=n.impact.seconds,physical=JSON.stringify(n.currentBodies),physicalTime=n.timeSeconds,climate=JSON.stringify(n.climate);
 await page.waitForTimeout(800);n=(await snapshot()).nbody;
 check('main Play/Pause freezes impact without clearing experiment or advancing physical/climate history',!n.impact.playing&&n.impact.seconds===pausedSeconds&&n.timeSeconds===physicalTime&&JSON.stringify(n.currentBodies)===physical&&JSON.stringify(n.climate)===climate,{phase:n.phase,seconds:n.impact.seconds,timeSeconds:n.timeSeconds});
 const m=n.impact.model,a=n.currentBodies.earth,b=n.currentBodies.visitor,v=norm(sub(b.velocityKmS,a.velocityKmS))*1000,expected=.5*m.bodies.target.massKg*m.bodies.visitor.massKg/(m.bodies.target.massKg+m.bodies.visitor.massKg)*v*v;
 check('impact energies use actual relative contact speed and finite restricted surface-crater model',Math.abs(m.energy.centreOfMassJ/expected-1)<1e-12&&m.animation.mode==='surface-impact'&&m.crater.available&&m.crater.transientDiameterKm>0&&Number.isFinite(m.energy.coupledBindingRatio)&&!m.animation.removeTarget,{expectedEnergyJ:expected,energy:m.energy,crater:m.crater,mode:m.animation.mode});
 n=await effectScrub(.15);const earlyCamera=n.impact.camera;
 check('early surface camera follows the physical strike site without enlarging Earth or crater',earlyCamera.follow&&earlyCamera.distanceKm<m.bodies.target.radiusKm&&Math.abs(norm(earlyCamera.focusOffsetKm)-m.bodies.target.radiusKm)<1e-6&&n.impact.model.crater.radiusKm===m.crater.radiusKm,{camera:earlyCamera,craterRadiusKm:m.crater.radiusKm});
 await capture('chicxulub-flash');
 n=await effectScrub(.48);let gl=await drawStats();
 check('surface impact retains Earth, removes projectile mesh and draws actual WebGL particles',!n.impact.hideTarget&&n.impact.hideVisitor&&n.impact.particleCount>0&&gl.draw.bodies.some(b=>Math.abs(b.radiusKm-6371.0084)<.001)&&!gl.draw.bodies.some(b=>b.selected===.7)&&gl.draw.instanced.some(b=>b.instances>0)&&gl.glError===0,{impact:n.impact,draw:gl});
 await capture('chicxulub-scene');
 n=await effectScrub(.9);check('late surface camera pulls back to the intact Earth around the same physical contact',n.impact.camera.distanceKm>earlyCamera.distanceKm*5&&norm(n.impact.camera.focusOffsetKm)<1e-6&&!n.impact.hideTarget&&n.timeSeconds===physicalTime,{camera:n.impact.camera,seconds:n.impact.seconds});await capture('chicxulub-global');n=await effectScrub(.48);
 await page.locator('#impactHudDetails').click();await page.locator('#impactPanel').scrollIntoViewIfNeeded();await capture('chicxulub-desktop');
 await widthCheck('desktop impact panel fits1280px viewport');
 const at48=n.impact.seconds;await effectScrub(.8);n=await effectScrub(.48);check('impact scrubbing is deterministic and does not move frozen contact state',n.impact.seconds===at48&&!n.impact.playing&&JSON.stringify(n.currentBodies)===physical&&n.timeSeconds===physicalTime,{seconds:n.impact.seconds,timeSeconds:n.timeSeconds});
 const replay=await page.locator('#impactReplay').evaluate(el=>{el.click();return solAtlasDiagnostics().nbody.impact;});check('Replay impact restarts only the effects clock from zero',replay.seconds===0&&replay.progress===0&&replay.playing,{seconds:replay.seconds,progress:replay.progress,playing:replay.playing});
 await wait(()=>solAtlasDiagnostics().nbody.impact?.seconds>0);await page.locator('#impactHudPlay').click();
 n=await effectScrub(1);check('completed sequence remains inspectable and labelled compressed illustration',!n.impact.playing&&n.impact.progress===1&&n.impact.illustrative&&n.timeSeconds===physicalTime&&/compressed/.test(await page.locator('#impactClock').textContent()),{seconds:n.impact.seconds,phase:n.impact.phase,clock:await page.locator('#impactClock').textContent()});
 await lab();n=await physicalSeek(.1);check('seeking to physical pre-contact time removes aftermath and restores both bodies',!n.impact&&n.timeSeconds<physicalTime&&!n.streaming.playing&&await page.locator('#impactPanel').isHidden(),{timeSeconds:n.timeSeconds,impact:n.impact});
 n=await physicalSeek(1);await wait(()=>!!solAtlasDiagnostics().nbody.impact);n=(await snapshot()).nbody;check('manual physical seek to contact creates paused zero-time effects without automatic playback',n.impact.seconds===0&&!n.impact.playing&&n.timeSeconds===physicalTime,{impact:n.impact.seconds,playing:n.impact.playing,timeSeconds:n.timeSeconds});
 await page.locator('#impactApproach').evaluate(el=>el.click());await wait(()=>solAtlasDiagnostics().nbody.timeSeconds<10000);n=(await snapshot()).nbody;check('Replay approach returns to the original physical experiment and clears effects',!n.impact&&n.streaming.playing&&n.timeSeconds<physicalTime&&JSON.stringify(n.initialBodies)===JSON.stringify(evidence.chicxulubContact.initialBodies),{timeSeconds:n.timeSeconds,generation:n.generation});
 await lab();await page.locator('#encounterClear').click();await page.waitForTimeout(200);n=(await snapshot()).nbody;check('Clear cancels all impact state and returns to atlas',n.phase==='idle'&&!n.impact&&!n.computing&&!await page.locator('html').evaluate(el=>el.classList.contains('impact-active')),{phase:n.phase,impact:n.impact});
 // A separate real massive rocky collision must remove original meshes, not overlay fragments on a ghost planet.
 await page.locator('#encounterPreset').selectOption('earth-disruption');await page.locator('#encounterImpactRun').click();n=await waitImpact('Giant rocky');await page.locator('#impactHudPlay').click();n=await effectScrub(.62);gl=await drawStats();evidence.disruption=n;
 check('giant rocky contact produces budgeted disruption with a remnant and fragments',n.impact.model.animation.mode==='disruption'&&n.impact.hideTarget&&n.impact.hideVisitor&&n.impact.fragmentCount>1&&n.impact.fragmentCount<=65&&n.impact.model.animation.fragmentKineticJ+n.impact.model.animation.gravitationalWorkBudgetJ<=n.impact.model.animation.kineticBudgetJ*(1+1e-12),{impact:n.impact});
 check('disruption really removes original Earth and visitor WebGL meshes with no ghost target',!gl.draw.bodies.some(b=>Math.abs(b.radiusKm-6371.0084)<.001)&&!gl.draw.bodies.some(b=>b.selected===.7)&&gl.draw.instanced.some(b=>b.instances===n.impact.fragmentCount)&&gl.glError===0,gl);
 await capture('disruption-desktop');await page.setViewportSize({width:960,height:720});await page.waitForTimeout(500);await capture('disruption-960');
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(600);await capture('disruption-mobile');await page.locator('#impactHudDetails').click();await page.locator('#impactPanel').scrollIntoViewIfNeeded();await widthCheck('390px impact controls and metrics do not overflow');await capture('disruption-mobile-details');
 // Stellar surface should engulf the target without a rocky fragment swarm.
 await page.setViewportSize({width:1280,height:900});await lab();await page.locator('#encounterClear').click();await page.locator('#encounterVisitor').selectOption('rogue-star');await page.locator('#encounterImpactRun').click();n=await waitImpact('Stellar');await page.locator('#impactHudPlay').click();n=await effectScrub(.65);gl=await drawStats();evidence.stellar=n;
 check('real stellar contact keeps the star, removes Earth later and does not invent rocky fragments',n.impact.model.animation.mode==='engulfment'&&n.impact.hideTarget&&!n.impact.hideVisitor&&n.impact.fragmentCount===0&&!gl.draw.bodies.some(b=>Math.abs(b.radiusKm-6371.0084)<.001)&&gl.draw.bodies.some(b=>b.selected===.7)&&gl.glError===0,{impact:n.impact,draw:gl});await capture('stellar-desktop');
 await lab();const generation=n.generation;await page.locator('#encounterTarget').selectOption('mars');await page.waitForTimeout(250);n=(await snapshot()).nbody;check('changing target cancels effects, physics and stale playback',n.phase==='idle'&&!n.impact&&!n.computing&&n.generation>generation,{phase:n.phase,generation:n.generation});
 await page.locator('#encounterVisitor').selectOption('white-dwarf');await page.locator('#encounterPassage').selectOption('custom');await page.locator('#encounterRun').click();
 await wait(()=>{const n=solAtlasDiagnostics().nbody;return n.collision&&n.timeSeconds===n.collision.timeSeconds&&!n.streaming.playing;},null,90000);n=(await snapshot()).nbody;
 check('actual unrelated Deimos contact never destroys the selected Mars target',n.collision.branch==='actual'&&n.collision.ids.includes('deimos')&&n.collision.ids.includes('visitor')&&!n.impact&&!n.impactError&&n.targeting===null&&await page.locator('#impactPanel').isHidden(),{collision:n.collision,impact:n.impact,phase:n.phase});
 check('impact browser checks have no uncaught, console or GL errors',errors.length===0&&(await drawStats()).glError===0,errors);
}
(async()=>{try{await main();}catch(error){console.error(error);checks.push({name:'runner completed',pass:false,evidence:String(error)});if(page&&!page.isClosed())try{evidence.failureState=await snapshot();await capture('failure');}catch{}}finally{if(browser)await browser.close();fs.writeFileSync(path.join(__dirname,'space-astra-impact-browser-report.json'),JSON.stringify({checks,errors,evidence},null,2));const failed=checks.filter(c=>!c.pass);console.log(`SUMMARY ${checks.length-failed.length}/${checks.length} passed; browser closed`);process.exitCode=failed.length?1:0;}})();
