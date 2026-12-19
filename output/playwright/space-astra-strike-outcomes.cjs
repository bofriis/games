// Focused Surface strike outcomes, actual closest approach and explicit event-view regressions.
// Uses the unchanged local page except the documented forced-stream/capped-worker control.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const file=path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html'),DAY=86400;
const checks=[],errors=[];let browser;
const norm=v=>Math.hypot(...v),sub=(a,b)=>a.map((x,i)=>x-b[i]);
const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=v=>v.map(x=>x/norm(v));
function projectedSphereBounds(position,radius,g){
 const eye=g.eyeDirection,right=unit(cross([0,1,0],eye)),up=cross(eye,right),v=sub(position,g.centreKm);
 const x=dot(v,right),y=dot(v,up),z=g.distanceRender/g.renderUnitsPerKm-dot(v,eye),denominator=z*z-radius*radius;
 if(denominator<=0)return {left:-Infinity,right:Infinity,top:-Infinity,bottom:Infinity};
 const axis=value=>{const extent=radius*Math.sqrt(z*z+value*value-radius*radius);return [(value*z-extent)/denominator,(value*z+extent)/denominator];};
 const xb=axis(x),yb=axis(y),c=g.viewport.canvas,scale=c.height/(2*Math.tan(g.fov/2)),cx=c.left+c.width/2,cy=c.top+c.height/2;
 return {left:cx+xb[0]*scale,right:cx+xb[1]*scale,top:cy-yb[1]*scale,bottom:cy-yb[0]*scale};
}
function check(name,pass,evidence){checks.push({name,pass:!!pass,evidence});console.log(`${pass?'PASS':'FAIL'} ${name}: ${JSON.stringify(evidence)}`);}
const snapshot=page=>page.evaluate(()=>solAtlasDiagnostics());
const wait=(page,predicate,arg,timeout=90000)=>page.waitForFunction(predicate,arg,{timeout,polling:50});
async function open(forcedStream=false){
 const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),page=await context.newPage();
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 let url=pathToFileURL(file).href;
 if(forcedStream){
  const source=fs.readFileSync(file,'utf8'),needle='if(encounter.input.durationSeconds>2*365.256*86400)nbodyStartStream(fail);';
  if(source.split(needle).length!==2)throw Error('Expected one streaming threshold for test-only control');
  const injected=source.replace(needle,'if(true)nbodyStartStream(fail);');url='http://astra-regression.invalid/space-openai-6.0-astra-ultra.html';
  await page.route('http://astra-regression.invalid/**',route=>{
   const u=route.request().url();if(u===url)return route.fulfill({status:200,contentType:'text/html',body:injected});
   const pathname=decodeURIComponent(new URL(u).pathname);if(pathname==='/favicon.ico')return route.fulfill({status:204,body:''});
   const local=path.resolve(path.dirname(file),'.'+pathname);if(local.startsWith(path.dirname(file)+path.sep)&&fs.existsSync(local)&&fs.statSync(local).isFile())return route.fulfill({path:local});
   return route.fulfill({status:404,body:'Missing local regression asset'});
  });
 }
 await page.goto(url);await wait(page,()=>document.getElementById('boot').classList.contains('done'));await page.locator('#epochInput').fill('2027-03-07T23:27');await page.locator('#epochApply').click();await page.locator('#encounterToggle').click();
 if(forcedStream)await page.evaluate(()=>{
  const Base=Worker;window.__strikeChunks=[];
  window.Worker=class extends Base{
   postMessage(input,...args){this.__strikeInput=input;return super.postMessage({...input,maxSteps:5000},...args);}
   constructor(...args){super(...args);this.addEventListener('message',event=>{if(event.data.type==='result'){const r=event.data.result;window.__strikeChunks.push({offsetSeconds:this.__strikeInput.elapsedOffsetSeconds||0,status:r.status,targetApproach:r.targetApproach});}});}
  };
 });
 return {context,page};
}
async function ensureLab(page){if(await page.locator('#detailPanel').getAttribute('aria-hidden')==='true')await page.locator('#encounterToggle').click();}
async function configure(page,days,targeted){
 await ensureLab(page);
 const n=(await snapshot(page)).nbody;if(n.phase!=='idle')await page.locator('#encounterClear').click();
 await page.locator('#encounterVisitor').selectOption('white-dwarf');await page.locator('#encounterTarget').selectOption('mars');
 await page.locator('#encounterPeriapsis').fill('.5');await page.locator('#encounterState').click();
 await page.locator('#encounterPassage').selectOption(targeted?'impact':'custom');await page.locator('#encounterHorizon').selectOption(String(days));
}
async function completed(page){await wait(page,()=>{const n=solAtlasDiagnostics().nbody;return !n.computing&&n.frames>0&&n.phase!=='targeting';},null,120000);return (await snapshot(page)).nbody;}
async function pause(page){await ensureLab(page);const n=(await snapshot(page)).nbody;if(n.streaming?.playing||n.phase==='running')await page.locator('#encounterRun').click();return (await snapshot(page)).nbody;}
function pair(n){const byId=Object.fromEntries(n.initialBodies.map(b=>[b.id,b])),a=n.currentBodies.mars,b=n.currentBodies.visitor;return {distanceKm:norm(sub(b.positionKm,a.positionKm)),radiusKm:byId.mars.radiusKm+byId.visitor.radiusKm,byId};}
async function eventView(page,label,screenshot){
 let n=await pause(page);const ids=n.collision?.ids||n.collision?.bodyIds||[],target=(await snapshot(page)).encounter.targetId;
 const selectedContact=n.collision?.branch==='actual'&&ids.includes(target)&&ids.includes('visitor');
 const expectedTime=selectedContact?n.collision.timeSeconds:n.targetApproach.timeSeconds;
 check(`${label}: action identifies the actual event`,(await page.locator('#encounterEventView').innerText()).trim().toLowerCase()===(selectedContact?'view contact':'view closest approach'),{selectedContact,text:await page.locator('#encounterEventView').innerText(),expectedTime});
 await page.locator('#encounterEventView').click();await wait(page,t=>{const n=solAtlasDiagnostics().nbody;return Math.abs(n.timeSeconds-t)<1e-4&&n.streaming?.pendingSeekSeconds==null&&!n.streaming?.playing&&n.phase!=='running'&&!!n.eventCamera;},expectedTime);
 n=(await snapshot(page)).nbody;const a=n.currentBodies[target],b=n.currentBodies.visitor,byId=Object.fromEntries(n.initialBodies.map(b=>[b.id,b]));
 const distance=norm(sub(a.positionKm,b.positionKm)),radii=byId[target].radiusKm+byId.visitor.radiusKm,expectedDistance=selectedContact?radii:n.targetApproach.distanceKm;
 check(`${label}: explicit view pauses at the genuine physical event`,Math.abs(n.timeSeconds-expectedTime)<1e-4&&Math.abs(distance-expectedDistance)<(selectedContact ? .01 : .25)&&!['running','targeting','computing'].includes(n.phase),{timeSeconds:n.timeSeconds,expectedTime,distanceKm:distance,expectedDistanceKm:expectedDistance,phase:n.phase});
 const g=n.eventCamera,containsTarget=norm(sub(a.positionKm,g.centreKm))+byId[target].radiusKm,containsVisitor=norm(sub(b.positionKm,g.centreKm))+byId.visitor.radiusKm;
 const aspect=g.viewport.canvas.width/g.viewport.canvas.height,half=Math.min(Math.atan(Math.tan(g.fov/2)*g.viewport.scale.y),Math.atan(Math.tan(g.fov/2)*aspect*g.viewport.scale.x));
 const projected=[projectedSphereBounds(a.positionKm,byId[target].radiusKm,g),projectedSphereBounds(b.positionKm,byId.visitor.radiusKm,g)],v=g.viewport;
 const fit=projected.every(b=>b.left>=v.left-.5&&b.right<=v.right+.5&&b.top>=v.top-.5&&b.bottom<=v.bottom+.5);
 check(`${label}: event camera fits both physical radii outside controls`,g.applied&&containsTarget<=g.radiusKm+.001&&containsVisitor<=g.radiusKm+.001&&g.distanceKm*Math.sin(half)>=g.radiusKm&&fit&&g.bodyRadiiKm[0]===byId[target].radiusKm&&g.bodyRadiiKm[1]===byId.visitor.radiusKm,{geometry:g,projected,containsTargetKm:containsTarget,containsVisitorKm:containsVisitor});
 if(screenshot)await page.screenshot({path:path.join(__dirname,screenshot),fullPage:true});return n;
}
async function main(){
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 let {context,page}=await open();await configure(page,30,false);await page.locator('#encounterRun').click();let n=await completed(page);await pause(page);n=(await snapshot(page)).nbody;
 const naturalInitial=n.initialBodies.filter(b=>b.id!=='visitor'),controlApproach=n.targetApproach;
 check('Custom .5 is an untargeted control, retaining the reproduced Mars miss',n.targeting==null&&n.status==='completed'&&!n.collision&&controlApproach.distanceKm>60000&&controlApproach.distanceKm<70000&&Math.abs(controlApproach.timeSeconds-2636651.86)<1,{targeting:n.targeting,status:n.status,approach:controlApproach});
 check('actual closest approach is independent of the nominal two-body periapsis',controlApproach.distanceKm>20*(await snapshot(page)).encounter.conic.periapsisKm&&controlApproach.surfaceGapKm>50000,{actual:controlApproach,nominalPeriapsisKm:(await snapshot(page)).encounter.conic.periapsisKm});
 check('completed miss is explicitly labelled as no target contact',await page.locator('#encounterOutcome').getAttribute('data-outcome')==='no-contact'&&/No Mars.*contact occurred.*completed window/.test(await page.locator('#encounterOutcome').innerText()),await page.locator('#encounterOutcome').innerText());
 await eventView(page,'Untargeted Mars miss','space-astra-strike-miss.png');
 check('live physical readout distinguishes surface gap and relative motion',/Surface gap/.test(await page.locator('#encounterApproachReadout').innerText())&&/relative speed/.test(await page.locator('#encounterApproachReadout').innerText()),await page.locator('#encounterApproachReadout').innerText());
 await configure(page,30,true);await page.locator('#encounterRun').click();n=await completed(page);await pause(page);n=(await snapshot(page)).nbody;
 check('Surface strike completes a targeting prepass',n.targeting?.status==='planned'&&n.targeting.evaluations>0,{targeting:n.targeting,status:n.status});
 check('targeting preserves all natural-body launch states',JSON.stringify(n.initialBodies.filter(b=>b.id!=='visitor'))===JSON.stringify(naturalInitial),{bodyCount:n.initialBodies.length});
 let ids=n.collision?.ids||n.collision?.bodyIds||[],marsContact=n.collision?.branch==='actual'&&ids.includes('mars')&&ids.includes('visitor');
 check('targeted Mars run reaches the selected physical surface rather than claiming a nominal hit',marsContact,{collision:n.collision,approach:n.targetApproach,targeting:n.targeting});
 check('targeting is marked verified by actual full-model Mars contact',marsContact&&n.targeting.verified===true&&n.targeting.fullModelOutcome==='target-contact'&&n.targeting.requiresFullModelValidation===false,{verified:n.targeting.verified,fullModelOutcome:n.targeting.fullModelOutcome,requiresFullModelValidation:n.targeting.requiresFullModelValidation});
 if(marsContact){
  await page.locator('#encounterProgress').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));});
  check('computed contact is distinguished from contact already reached',/contact computed/.test(await page.locator('#encounterOutcome').innerText())&&/Playback has not reached contact/.test(await page.locator('#encounterOutcome').innerText()),await page.locator('#encounterOutcome').innerText());
  await eventView(page,'Targeted Mars contact','space-astra-strike-contact.png');
  check('contact outcome stops before unmodelled aftermath',/has reached Mars.*surface/.test(await page.locator('#encounterOutcome').innerText())&&/aftermath is not simulated/.test(await page.locator('#encounterOutcome').innerText()),await page.locator('#encounterOutcome').innerText());
  await page.setViewportSize({width:390,height:844});await eventView(page,'Mobile Mars contact','space-astra-strike-contact-mobile.png');await page.setViewportSize({width:1440,height:1000});
 }else check('earlier unrelated collision is not represented as a Mars strike',/Contact involving other bodies/.test(await page.locator('#encounterOutcome').innerText())&&/no Mars.*visitor contact is recorded/.test(await page.locator('#encounterOutcome').innerText()),await page.locator('#encounterOutcome').innerText());
 await ensureLab(page);await page.locator('#encounterClear').click();await page.locator('#encounterVisitor').selectOption('apophis');await page.locator('#encounterTarget').selectOption('mars');await page.locator('#encounterPassage').selectOption('impact');await page.locator('#encounterHorizon').selectOption('1');
 await page.locator('#encounterRun').click();n=await completed(page);await pause(page);n=(await snapshot(page)).nbody;ids=n.collision?.ids||n.collision?.bodyIds||[];
 check('Mars plus asteroid Surface strike reaches the selected physical surface',n.targeting?.status==='planned'&&n.collision?.branch==='actual'&&ids.includes('mars')&&ids.includes('visitor'),{targeting:n.targeting,collision:n.collision,approach:n.targetApproach});
 await eventView(page,'Mars asteroid contact','space-astra-strike-mars-asteroid-contact.png');
 await page.setViewportSize({width:390,height:844});await eventView(page,'Mobile Mars asteroid contact','space-astra-strike-mars-asteroid-mobile.png');await page.setViewportSize({width:1440,height:1000});
 await configure(page,1,false);await page.locator('#encounterRun').click();n=await completed(page);await pause(page);n=(await snapshot(page)).nbody;ids=n.collision?.ids||n.collision?.bodyIds||[];
 check('known earlier Deimos contact is honestly distinguished from selected Mars',ids.includes('deimos')&&ids.includes('visitor')&&/Contact involving other bodies.*Deimos/.test(await page.locator('#encounterOutcome').innerText())&&/no Mars.*visitor contact is recorded/.test(await page.locator('#encounterOutcome').innerText()),{collision:n.collision,outcome:await page.locator('#encounterOutcome').innerText()});
 await eventView(page,'Earlier Deimos contact target closest','space-astra-strike-unrelated-contact.png');
 await configure(page,3652.56,true);
 const cancelled=await page.evaluate(()=>{document.getElementById('encounterRun').click();const before=solAtlasDiagnostics().nbody;document.getElementById('encounterClear').click();return {before,after:solAtlasDiagnostics().nbody};});await page.waitForTimeout(300);n=(await snapshot(page)).nbody;
 check('Clear cancels the targeting prepass and prevents stale activation',cancelled.before.phase==='targeting'&&n.phase==='idle'&&!n.computing&&n.generation>cancelled.before.generation,{beforePhase:cancelled.before.phase,phase:n.phase,generationBefore:cancelled.before.generation,generation:n.generation});
 const edited=await page.evaluate(()=>{document.getElementById('encounterRun').click();const before=solAtlasDiagnostics().nbody;const el=document.getElementById('encounterSpeed');el.value='71';el.dispatchEvent(new Event('change',{bubbles:true}));return {before,after:solAtlasDiagnostics()};});await page.waitForTimeout(300);n=(await snapshot(page)).nbody;
 check('parameter edit cancels targeting and retains the new numeric value',edited.before.phase==='targeting'&&n.phase==='idle'&&!n.computing&&n.generation>edited.before.generation&&(await snapshot(page)).encounter.speedInfinityKmS===71,{beforePhase:edited.before.phase,phase:n.phase,speed:(await snapshot(page)).encounter.speedInfinityKmS});
 await configure(page,30,true);
 await page.evaluate(()=>{window.__strikeOriginalWorker=Worker;window.Worker=class extends window.__strikeOriginalWorker{postMessage(input,...args){if(input.task==='plan-impact'){setTimeout(()=>this.dispatchEvent(new ErrorEvent('error',{message:'Injected targeting Worker failure',cancelable:true})),30);return;}return super.postMessage(input,...args);}};});
 await page.locator('#encounterRun').click();await wait(page,()=>solAtlasDiagnostics().nbody.error?.includes('Injected targeting Worker failure'));n=(await snapshot(page)).nbody;
 check('Worker failure during targeting leaves a visible error and usable Retry',n.phase==='error'&&n.targeting?.status==='failed'&&!n.computing&&await page.locator('#encounterError').isVisible()&&await page.locator('#encounterRun').isEnabled()&&/retry/i.test(await page.locator('#encounterRun').innerText())&&!/Finding strike|Targeting/.test(await page.locator('#encounterState').innerText()),{phase:n.phase,targeting:n.targeting,error:n.error,button:await page.locator('#encounterRun').innerText(),state:await page.locator('#encounterState').innerText()});
 await page.evaluate(()=>{window.Worker=window.__strikeOriginalWorker;});await page.locator('#encounterRun').click();n=await completed(page);
 check('Retry restarts targeting and recovers from a Worker error',n.targeting?.status==='planned'&&!n.error&&!!n.collision&&!(await page.locator('#encounterError').isVisible()),{targetingStatus:n.targeting?.status,status:n.status,collision:n.collision});
 await page.locator('#encounterClear').click();
 await context.close();
 ({context,page}=await open(true));await configure(page,30,false);await page.locator('#encounterRun').click();n=await completed(page);await pause(page);n=(await snapshot(page)).nbody;
 const chunks=await page.evaluate(()=>__strikeChunks),minChunk=chunks.filter(c=>c.targetApproach).sort((a,b)=>a.targetApproach.distanceKm-b.targetApproach.distanceKm)[0],expectedTime=minChunk.offsetSeconds+minChunk.targetApproach.timeSeconds;
 check('streamed target approach retains the global minimum with global elapsed time',n.streaming.segmentCount>1&&Math.abs(n.targetApproach.distanceKm-minChunk.targetApproach.distanceKm)<1e-6&&Math.abs(n.targetApproach.timeSeconds-expectedTime)<1e-6&&minChunk.offsetSeconds>0,{segments:n.streaming.segmentCount,approach:n.targetApproach,winningChunk:minChunk});
 const initial=JSON.stringify(n.initialBodies),frontier=n.reachedSeconds,generation=n.generation;
 check('streamed approach also agrees with the independent one-shot physical result',Math.abs(n.targetApproach.distanceKm-controlApproach.distanceKm)<.25&&Math.abs(n.targetApproach.timeSeconds-controlApproach.timeSeconds)<.1,{stream:n.targetApproach,oneShot:controlApproach});
 check('event state has been evicted before explicit closest-view reconstruction',!n.streaming.cachedIntervals.some(c=>expectedTime>=c.startSeconds&&expectedTime<=c.endSeconds),n.streaming.cachedIntervals);
 await eventView(page,'Streamed cold closest-view','space-astra-strike-streamed-closest.png');n=(await snapshot(page)).nbody;
 check('loading event view preserves frontier, initial conditions and generation',n.reachedSeconds===frontier&&n.generation===generation&&JSON.stringify(n.initialBodies)===initial,{frontier:n.reachedSeconds,generation:n.generation});
 // Evict the event interval by loading start and then end, then cancel its next cold load.
 for(const f of [0,1]){await page.locator('#encounterProgress').evaluate((el,value)=>{el.value=String(value);el.dispatchEvent(new Event('input',{bubbles:true}));},f);await wait(page,t=>{const n=solAtlasDiagnostics().nbody;return n.streaming.pendingSeekSeconds===null&&Math.abs(n.timeSeconds-t)<1e-4;},f*frontier);}
 // One task prevents a fast Worker result from racing the two real handlers.
 const playState=await page.evaluate(()=>{document.getElementById('encounterEventView').click();const before=solAtlasDiagnostics().nbody;document.getElementById('encounterRun').click();const after=solAtlasDiagnostics().nbody;return {before:{time:before.timeSeconds,pending:before.streaming.pendingSeekSeconds,playing:before.streaming.playing},after:{time:after.timeSeconds,pending:after.streaming.pendingSeekSeconds,playing:after.streaming.playing,eventCamera:after.eventCamera}};});
 check('Play preserves a genuinely pending event time rather than replaying from zero',playState.before.time===frontier&&playState.before.pending!==null&&Math.abs(playState.before.pending-expectedTime)<1e-6&&playState.after.pending===playState.before.pending&&playState.after.playing&&playState.after.eventCamera===null,{...playState,expectedTime,frontier});
 await wait(page,t=>{const n=solAtlasDiagnostics().nbody;return n.streaming.pendingSeekSeconds===null&&n.streaming.playing&&n.timeSeconds>t;},expectedTime);n=(await snapshot(page)).nbody;
 check('manual Play cancels pending event framing and resumes after loading',n.eventCamera===null&&n.streaming.playing&&n.phase==='running',{timeSeconds:n.timeSeconds,eventCamera:n.eventCamera,phase:n.phase});await pause(page);
 for(const f of [0,1]){await page.locator('#encounterProgress').evaluate((el,value)=>{el.value=String(value);el.dispatchEvent(new Event('input',{bubbles:true}));},f);await wait(page,t=>{const n=solAtlasDiagnostics().nbody;return n.streaming.pendingSeekSeconds===null&&Math.abs(n.timeSeconds-t)<1e-4;},f*frontier);}
 const clearState=await page.evaluate(()=>{document.getElementById('encounterEventView').click();const before=solAtlasDiagnostics().nbody;document.getElementById('encounterClear').click();return {pendingBefore:before.streaming.pendingSeekSeconds,generationBefore:before.generation};});await page.waitForTimeout(500);n=(await snapshot(page)).nbody;
 check('Clear cancels cold event loading without applying a stale view',clearState.pendingBefore!==null&&n.phase==='idle'&&!n.computing&&n.streaming===null&&n.generation>clearState.generationBefore,{...clearState,phase:n.phase,generation:n.generation});
 await context.close();check('strike outcome regressions have no browser runtime or console errors',errors.length===0,errors);
}
(async()=>{try{await main();}catch(error){console.error(error);checks.push({name:'runner completed',pass:false,evidence:String(error)});}finally{if(browser)await browser.close();fs.writeFileSync(path.join(__dirname,'space-astra-strike-outcomes-report.json'),JSON.stringify({checks,errors},null,2));const failed=checks.filter(c=>!c.pass);console.log(`SUMMARY ${checks.length-failed.length}/${checks.length} passed; browser closed`);process.exitCode=failed.length?1:0;}})();
