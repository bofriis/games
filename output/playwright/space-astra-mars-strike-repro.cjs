// Read-only reproduction of nominal Surface strike with a moving Mars target.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const file=path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']}),reports=[],errors=[];
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(pathToFileURL(file).href);await page.waitForFunction(()=>document.getElementById('boot').classList.contains('done'));
  await page.locator('#epochInput').fill('2027-03-07T23:27');await page.locator('#epochApply').click();await page.locator('#encounterToggle').click();
  await page.locator('#encounterVisitor').selectOption('white-dwarf');await page.locator('#encounterTarget').selectOption('mars');await page.locator('#encounterPassage').selectOption('impact');await page.locator('#encounterHorizon').selectOption('3652.56');
  await page.locator('#encounterRun').click();let d=await page.evaluate(()=>solAtlasDiagnostics()),n=d.nbody;
  if(d.encounter.visitorId!=='white-dwarf'||d.encounter.targetId!=='mars'||d.encounter.speedInfinityKmS!==70||d.encounter.periapsisRadii!==.5||d.encounter.inclinationDeg!==20||d.encounter.headingDeg!==45||n.initialBodies.length!==37)throw Error('Exact fixture configuration mismatch');
  const input={bodies:n.initialBodies,visitorIndex:n.bodyIds.indexOf('visitor'),durationSeconds:n.requestedSeconds,referenceOffsetSeconds:n.referenceOffsetSeconds,startEpochDay:n.startEpochDay,referenceEpochDay:n.referenceEpochDay,sampleCount:384,relativeTolerance:1e-10,positionToleranceKm:.001,velocityToleranceKmS:1e-10,frameVelocityToleranceKmS:2e-4,maxSteps:450000,maxStoredFrames:84000,maxWallMs:60000,fixture:{source:'Real standalone UI launch; immediately cancelled',referenceUtc:'2027-03-07T23:27:00Z',visitorId:d.encounter.visitorId,targetId:d.encounter.targetId,speedInfinityKmS:70,nominalAimRadii:.5,inclinationDeg:20,headingDeg:45,conic:d.encounter.conic}};
  fs.writeFileSync(path.join(__dirname,'space-astra-mars-strike-input.json'),JSON.stringify(input,null,2));await page.locator('#encounterClear').click();console.log('CAPTURE '+JSON.stringify({bodyCount:input.bodies.length,durationSeconds:input.durationSeconds,startEpochDay:input.startEpochDay,referenceEpochDay:input.referenceEpochDay,nominalContactTimeSeconds:input.fixture.conic.nominalContactTimeSeconds}));
  await page.evaluate(()=>{
   const Original=Worker;window.__strikeSummary=null;
   window.Worker=class extends Original{
    postMessage(input,...args){this.__input=input;return super.postMessage(input,...args);}
    constructor(...args){super(...args);this.addEventListener('message',event=>{
     if(event.data.type!=='result')return;
     const input=this.__input,result=event.data.result,n=input.bodies.length,target=input.bodies.findIndex(x=>x.id==='mars'),visitor=input.visitorIndex,times=result.frameTimes,states=result.frameStates;
     const distanceAtFrame=f=>Math.hypot(...[0,1,2].map(k=>states[(f*2*n+visitor)*6+k]-states[(f*2*n+target)*6+k]));
     let nearest=0;for(let f=1;f<times.length;f++)if(distanceAtFrame(f)<distanceAtFrame(nearest))nearest=f;
     const distanceAt=(f,u)=>{const dt=times[f+1]-times[f],u2=u*u,u3=u2*u;return Math.hypot(...[0,1,2].map(k=>{
      const relative=(frame,component)=>states[(frame*2*n+visitor)*6+component]-states[(frame*2*n+target)*6+component];
      return (2*u3-3*u2+1)*relative(f,k)+(u3-2*u2+u)*dt*relative(f,k+3)+(-2*u3+3*u2)*relative(f+1,k)+(u3-u2)*dt*relative(f+1,k+3);
     }));};
     let bestDistance=distanceAtFrame(nearest),bestTime=times[nearest];
     for(const f of [nearest-1,nearest])if(f>=0&&f+1<times.length){let lo=0,hi=1;for(let k=0;k<70;k++){const a=lo+(hi-lo)/3,b=hi-(hi-lo)/3;if(distanceAt(f,a)<distanceAt(f,b))hi=b;else lo=a;}const u=(lo+hi)/2,d=distanceAt(f,u);if(d<bestDistance){bestDistance=d;bestTime=times[f]+u*(times[f+1]-times[f]);}}
     window.__strikeSummary={status:result.status,requestedSeconds:input.durationSeconds,reachedSeconds:result.reachedTimeSeconds,collision:result.collision,frames:times.length,steps:result.steps,contactRadiusKm:input.bodies[target].radiusKm+input.bodies[visitor].radiusKm,minimumRetainedSeparationKm:distanceAtFrame(nearest),minimumHermiteSeparationKm:bestDistance,closestElapsedSeconds:bestTime,closestEncounterSeconds:bestTime-input.referenceOffsetSeconds,method:'minimum retained Mars/visitor separation, refined with cubic Hermite in adjacent intervals'};
    });}
   };
  });
  for(const days of ['1','30']){
   await page.locator('#encounterHorizon').selectOption(days);await page.evaluate(()=>window.__strikeSummary=null);await page.locator('#encounterRun').click();
   await page.waitForFunction(()=>{const n=solAtlasDiagnostics().nbody;return !n.computing&&!!window.__strikeSummary;},null,{timeout:90000});
   let r=await page.evaluate(()=>__strikeSummary),d=await page.evaluate(()=>solAtlasDiagnostics());
   r={horizonDays:Number(days),...r,conic:d.encounter.conic};reports.push(r);console.log('RESULT '+JSON.stringify(r));
   await page.locator('#encounterProgress').evaluate((el,f)=>{el.value=String(f);el.dispatchEvent(new Event('input',{bubbles:true}));},r.closestElapsedSeconds/r.requestedSeconds);
   await page.screenshot({path:path.join(__dirname,`space-astra-mars-strike-${days}d.png`),fullPage:true});await page.locator('#encounterClear').click();
  }
 }finally{await browser.close();fs.writeFileSync(path.join(__dirname,'space-astra-mars-strike-repro-report.json'),JSON.stringify({reports,errors},null,2));console.log('BROWSER CLOSED '+JSON.stringify({cases:reports.length,errors}));}
})().catch(e=>{console.error(e);process.exitCode=1;});
