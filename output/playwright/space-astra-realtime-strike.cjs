// Final live-worker integration check for the user's Mars Surface strike fixture.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const file=path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html');
const checks=[],errors=[],evidence={};let browser,page;
const norm=v=>Math.hypot(...v),sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=v=>v.map(x=>x/norm(v));
function check(name,pass,data){checks.push({name,pass:!!pass,evidence:data});console.log(`${pass?'PASS':'FAIL'} ${name}: ${JSON.stringify(data)}`);}
const snapshot=()=>page.evaluate(()=>solAtlasDiagnostics());
const wait=(predicate,arg,timeout=90000)=>page.waitForFunction(predicate,arg,{timeout,polling:50});
function sphereBounds(position,radius,g){
 const eye=g.eyeDirection,right=unit(cross([0,1,0],eye)),up=cross(eye,right),v=sub(position,g.centreKm);
 const x=dot(v,right),y=dot(v,up),z=g.distanceRender/g.renderUnitsPerKm-dot(v,eye),den=z*z-radius*radius;
 const axis=p=>{const d=radius*Math.sqrt(z*z+p*p-radius*radius);return [(p*z-d)/den,(p*z+d)/den];};
 const xb=axis(x),yb=axis(y),c=g.viewport.canvas,s=c.height/(2*Math.tan(g.fov/2));
 return {left:c.left+c.width/2+xb[0]*s,right:c.left+c.width/2+xb[1]*s,top:c.top+c.height/2-yb[1]*s,bottom:c.top+c.height/2-yb[0]*s};
}
async function eventView(label,screenshot){
 if(await page.locator('#detailPanel').getAttribute('aria-hidden')==='true')await page.locator('#encounterToggle').click();
 await page.locator('#encounterEventView').click();
 await wait(()=>{const n=solAtlasDiagnostics().nbody;return !!n.eventCamera&&n.streaming.pendingSeekSeconds===null&&!n.streaming.playing&&n.timeSeconds===n.collision.timeSeconds;});
 const n=(await snapshot()).nbody,g=n.eventCamera,byId=Object.fromEntries(n.initialBodies.map(b=>[b.id,b]));
 const projected=['mars','visitor'].map(id=>sphereBounds(n.currentBodies[id].positionKm,byId[id].radiusKm,g)),v=g.viewport;
 const fit=projected.every(b=>b.left>=v.left-.5&&b.right<=v.right+.5&&b.top>=v.top-.5&&b.bottom<=v.bottom+.5);
 const distance=norm(sub(n.currentBodies.mars.positionKm,n.currentBodies.visitor.positionKm)),radii=byId.mars.radiusKm+byId.visitor.radiusKm;
 check(`${label}: View contact holds the exact physical event and fits both spheres`,n.phase==='limited'&&Math.abs(distance-radii)<.01&&fit&&g.applied&&g.bodyRadiiKm[0]===byId.mars.radiusKm&&g.bodyRadiiKm[1]===byId.visitor.radiusKm,{timeSeconds:n.timeSeconds,distanceKm:distance,radiiKm:radii,projected,viewport:v});
 if(screenshot)await page.screenshot({path:path.join(__dirname,screenshot),animations:'disabled',timeout:20000});
}
async function main(){
 evidence.sourceHash=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'no-preference'});
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(pathToFileURL(file).href);await wait(()=>document.getElementById('boot').classList.contains('done'),null,60000);
 await page.locator('#epochInput').fill('2027-03-07T23:27');await page.locator('#epochApply').click();await page.locator('#encounterToggle').click();
 await page.locator('#encounterVisitor').selectOption('white-dwarf');await page.locator('#encounterTarget').selectOption('mars');await page.locator('#encounterHorizon').selectOption('30');
 for(const [id,value]of [['encounterSpeed','70'],['encounterPeriapsis','.5'],['encounterInclination','20'],['encounterAzimuth','45']]){await page.locator('#'+id).fill(value);await page.locator('#encounterState').click();}
 await page.locator('#encounterPassage').selectOption('impact');
 const launched=await page.evaluate(()=>{document.getElementById('encounterRun').click();return solAtlasDiagnostics();});
 check('the exact Mars fixture enters the Surface strike targeting prepass',launched.nbody.phase==='targeting'&&launched.encounter.visitorId==='white-dwarf'&&launched.encounter.targetId==='mars'&&launched.encounter.horizonDays===30&&launched.encounter.speedInfinityKmS===70&&launched.encounter.periapsisRadii===.5&&launched.encounter.inclinationDeg===20&&launched.encounter.headingDeg===45,{phase:launched.nbody.phase,config:launched.encounter});
 await wait(()=>{const n=solAtlasDiagnostics().nbody;return n.targeting?.status==='planned'&&n.streaming?.playing&&n.timeSeconds>0;});let n=(await snapshot()).nbody;
 check('the planner feeds live physical playback before the full window is computed',n.timeSeconds<n.requestedSeconds*.2&&n.reachedSeconds<n.requestedSeconds*.2&&!n.collision&&n.initialBodies.length===37,{targeting:n.targeting,timeSeconds:n.timeSeconds,reachedSeconds:n.reachedSeconds,requestedSeconds:n.requestedSeconds,streaming:n.streaming});
 await wait(()=>{const n=solAtlasDiagnostics().nbody;return !!n.collision&&!n.streaming.playing&&n.timeSeconds===n.collision.timeSeconds;});n=(await snapshot()).nbody;evidence.contact=n;
 check('live Surface strike reaches and verifies first Mars contact',n.status==='contact'&&n.phase==='limited'&&!n.computing&&n.collision.branch==='actual'&&n.collision.ids.includes('mars')&&n.collision.ids.includes('visitor')&&n.targeting.verified===true&&n.targeting.fullModelOutcome==='target-contact'&&Math.abs(n.collision.timeSeconds-2573113.257347044)<.1,{collision:n.collision,targeting:n.targeting,outcome:await page.locator('#encounterOutcome').innerText()});
 await eventView('Desktop','space-astra-realtime-strike-contact.png');
 await page.setViewportSize({width:390,height:844});await eventView('390px mobile','space-astra-realtime-strike-mobile.png');
 const layout=await page.evaluate(()=>({viewportWidth:innerWidth,documentWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,drawerHidden:document.getElementById('detailPanel').getAttribute('aria-hidden')}));
 check('mobile event view closes controls and does not overflow horizontally',layout.drawerHidden==='true'&&layout.documentWidth<=layout.viewportWidth&&layout.bodyWidth<=layout.viewportWidth,layout);
 await page.setViewportSize({width:320,height:568});await eventView('320px short mobile','space-astra-realtime-strike-small-mobile.png');
 const small=await page.evaluate(()=>({viewportWidth:innerWidth,documentWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,drawerHidden:document.getElementById('detailPanel').getAttribute('aria-hidden')}));
 check('320px short mobile contact view has no horizontal overflow',small.drawerHidden==='true'&&small.documentWidth===320&&small.bodyWidth===320,small);
 check('the live strike has no uncaught or console errors',errors.length===0,errors);
}
(async()=>{try{await main();}catch(error){console.error(error);checks.push({name:'runner completed',pass:false,evidence:String(error)});if(page&&!page.isClosed())try{evidence.failureState=(await snapshot()).nbody;}catch{}}finally{if(browser)await browser.close();fs.writeFileSync(path.join(__dirname,'space-astra-realtime-strike-report.json'),JSON.stringify({checks,errors,evidence},null,2));const failed=checks.filter(c=>!c.pass);console.log(`SUMMARY ${checks.length-failed.length}/${checks.length} passed; browser closed`);process.exitCode=failed.length?1:0;}})();
