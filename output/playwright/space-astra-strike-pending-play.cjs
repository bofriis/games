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
 const {context,page}=await open(true);await configure(page,30,false);await page.locator('#encounterRun').click();let n=await completed(page);await pause(page);n=(await snapshot(page)).nbody;
 const wanted=n.targetApproach.timeSeconds,frontier=n.reachedSeconds;
 await page.locator('#encounterProgress').evaluate(el=>{el.value='1';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await wait(page,t=>{const n=solAtlasDiagnostics().nbody;return n.streaming.pendingSeekSeconds===null&&n.timeSeconds===t;},frontier);
 // One JS task deliberately prevents the worker result from racing the two controls.
 const state=await page.evaluate(()=>{document.getElementById('encounterEventView').click();const before=solAtlasDiagnostics().nbody;document.getElementById('encounterRun').click();const after=solAtlasDiagnostics().nbody;return {before:{time:before.timeSeconds,pending:before.streaming.pendingSeekSeconds,playing:before.streaming.playing},after:{time:after.timeSeconds,pending:after.streaming.pendingSeekSeconds,playing:after.streaming.playing,eventCamera:after.eventCamera}};});
 check('atomic pending event seek remains requested after Play from the completed end',state.before.time===frontier&&state.before.pending!==null&&Math.abs(state.before.pending-wanted)<1e-6&&state.after.pending===state.before.pending&&state.after.playing&&state.after.eventCamera===null,{...state,wanted,frontier});
 await wait(page,t=>{const n=solAtlasDiagnostics().nbody;return n.streaming.pendingSeekSeconds===null&&n.streaming.playing&&n.timeSeconds>t;},wanted);n=(await snapshot(page)).nbody;
 check('loaded event resumes physical playback without stale automatic camera or pause',n.timeSeconds>wanted&&n.phase==='running'&&n.eventCamera===null,{timeSeconds:n.timeSeconds,wanted,phase:n.phase,eventCamera:n.eventCamera});
 await page.locator('#encounterClear').click();await context.close();check('atomic pending Play test has no browser errors',errors.length===0,errors);
}
(async()=>{try{await main();}catch(error){console.error(error);checks.push({name:'runner completed',pass:false,evidence:String(error)});}finally{if(browser)await browser.close();fs.writeFileSync(path.join(__dirname,'space-astra-strike-pending-play-report.json'),JSON.stringify({checks,errors},null,2));const failed=checks.filter(c=>!c.pass);console.log(`SUMMARY ${checks.length-failed.length}/${checks.length} passed; browser closed`);process.exitCode=failed.length?1:0;}})();
