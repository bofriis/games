const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  await page.goto(pathToFileURL(path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html')).href);
  await page.waitForFunction(()=>document.getElementById('boot').classList.contains('done'));
  await page.locator('#epochInput').fill('2027-01-22T16:14');await page.locator('#epochApply').click();
  await page.locator('#encounterToggle').click();await page.locator('#encounterVisitor').selectOption('rogue-jupiter');
  await page.locator('#encounterTarget').selectOption('sun');await page.locator('#encounterHorizon').selectOption('3652.56');
  await page.locator('#encounterRun').click();
  const d=await page.evaluate(()=>window.solAtlasDiagnostics()),n=d.nbody;
  if(d.encounter.visitorId!=='rogue-jupiter'||d.encounter.targetId!=='sun'||d.encounter.speedInfinityKmS!==25||d.encounter.periapsisRadii!==215||n.requestedSeconds!==2*3652.56*86400||n.initialBodies.length!==37)throw Error('Unexpected fixture configuration '+JSON.stringify({encounter:d.encounter,bodyCount:n.initialBodies.length}));
  const fixture={bodies:n.initialBodies,visitorIndex:n.bodyIds.indexOf('visitor'),durationSeconds:n.requestedSeconds,
   referenceOffsetSeconds:n.referenceOffsetSeconds,startEpochDay:n.startEpochDay,referenceEpochDay:n.referenceEpochDay,
   sampleCount:384,relativeTolerance:1e-10,positionToleranceKm:.001,velocityToleranceKmS:1e-10,frameVelocityToleranceKmS:2e-4,
   maxSteps:450000,maxStoredFrames:84000,maxWallMs:60000,
   fixture:{source:'Live standalone UI launch',referenceUtc:'2027-01-22T16:14:00Z',visitorId:d.encounter.visitorId,targetId:d.encounter.targetId,speedInfinityKmS:d.encounter.speedInfinityKmS,nominalAimRadii:d.encounter.periapsisRadii,inclinationDeg:d.encounter.inclinationDeg,headingDeg:d.encounter.headingDeg,conic:d.encounter.conic}};
  const output=path.join(__dirname,'space-astra-streaming-input.json');fs.writeFileSync(output,JSON.stringify(fixture,null,2));
  await page.locator('#encounterClear').click();
  console.log(JSON.stringify({output,bodyCount:fixture.bodies.length,durationSeconds:fixture.durationSeconds,referenceOffsetSeconds:fixture.referenceOffsetSeconds,referenceEpochDay:fixture.referenceEpochDay,startEpochDay:fixture.startEpochDay,speed:fixture.fixture.speedInfinityKmS,aim:fixture.fixture.nominalAimRadii,errors}));
  if(errors.length)throw Error(errors.join('\n'));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
