const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(pathToFileURL(path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html')).href);await page.waitForFunction(()=>document.getElementById('boot').classList.contains('done'));
  await page.locator('#epochInput').fill('2027-03-07T23:27');await page.locator('#epochApply').click();await page.locator('#encounterToggle').click();await page.locator('#encounterVisitor').selectOption('white-dwarf');await page.locator('#encounterTarget').selectOption('mars');await page.locator('#encounterPassage').selectOption('impact');
  for(const days of ['1','30']){
   await page.locator('#encounterHorizon').selectOption(days);await page.locator('#encounterRun').click();const d=await page.evaluate(()=>solAtlasDiagnostics()),n=d.nbody;
   const input={bodies:n.initialBodies,visitorIndex:n.bodyIds.indexOf('visitor'),durationSeconds:n.requestedSeconds,referenceOffsetSeconds:n.referenceOffsetSeconds,startEpochDay:n.startEpochDay,referenceEpochDay:n.referenceEpochDay,sampleCount:384,relativeTolerance:1e-10,positionToleranceKm:.001,velocityToleranceKmS:1e-10,frameVelocityToleranceKmS:2e-4,maxSteps:450000,maxStoredFrames:84000,maxWallMs:60000,fixture:{source:'Real standalone UI launch; immediately cancelled',referenceUtc:'2027-03-07T23:27:00Z',horizonDays:Number(days),visitorId:d.encounter.visitorId,targetId:d.encounter.targetId,speedInfinityKmS:d.encounter.speedInfinityKmS,nominalAimRadii:d.encounter.periapsisRadii,inclinationDeg:d.encounter.inclinationDeg,headingDeg:d.encounter.headingDeg,conic:d.encounter.conic}};
   if(input.bodies.length!==37||input.durationSeconds!==2*Number(days)*86400)throw Error('Fixture mismatch');
   fs.writeFileSync(path.join(__dirname,`space-astra-mars-strike-${days}d-input.json`),JSON.stringify(input,null,2));await page.locator('#encounterClear').click();console.log(JSON.stringify({horizonDays:days,bodyCount:input.bodies.length,startEpochDay:input.startEpochDay,referenceEpochDay:input.referenceEpochDay,durationSeconds:input.durationSeconds}));
  }
  if(errors.length)throw Error(errors.join('\n'));
 }finally{await browser.close();console.log('Browser closed');}
})().catch(e=>{console.error(e);process.exitCode=1;});
