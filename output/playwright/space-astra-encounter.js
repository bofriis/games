// Browser checks for encounter controls and independent physical invariants.
const { chromium } = require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs = require('node:fs'), path = require('node:path'), {pathToFileURL}=require('node:url');
const target=pathToFileURL(path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html')).href;
const checks=[], errors=[];
function check(name,pass,evidence){checks.push({name,pass:!!pass,evidence});process.stdout.write(`${pass?'PASS':'FAIL'} ${name}: ${JSON.stringify(evidence)}\n`);}
const norm=v=>Math.hypot(...v), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
async function diagnostic(page){return page.evaluate(()=>window.solAtlasDiagnostics().encounter);}
async function input(page,id,value){await page.locator('#'+id).fill(String(value));await page.locator('#'+id).dispatchEvent('change');await page.locator('#'+id).blur();}
async function scrub(page,value){await page.locator('#encounterProgress').evaluate((el,value)=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));},String(value));}
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
  try{
    const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce',acceptDownloads:true});
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.goto(target);await page.waitForFunction(()=>document.getElementById('boot').classList.contains('done'));
    await page.locator('#encounterToggle').click();
    const presets={asteroid:['apophis','earth',5.9,6,20,45],interstellar:['oumuamua','sun',26.4,55,123,240],comet:['shoemaker-levy-9','jupiter',10,.5,30,160],stellar:['white-dwarf','sun',70,1000,45,80],mutual:['rogue-jupiter','jupiter',25,3,25,40]};
    for(const [name,expected]of Object.entries(presets)){
      await page.locator('#encounterPreset').selectOption(name);
      const d=await diagnostic(page),actual=[d.visitorId,d.targetId,d.speedInfinityKmS,d.periapsisRadii,d.inclinationDeg,d.headingDeg];
      check(`${name} scenario configures its complete physical parameters`,JSON.stringify(actual)===JSON.stringify(expected),{actual,expected,collision:d.conic.collision});
    }
    await page.locator('#encounterPreset').selectOption('asteroid');
    await input(page,'encounterSpeed',8);
    await input(page,'encounterPeriapsis',4);
    await input(page,'encounterInclination',-45);
    await input(page,'encounterAzimuth',210);
    let d=await diagnostic(page);
    check('custom field edits reset scenario and use changed values',d.speedInfinityKmS===8&&d.periapsisRadii===4&&d.inclinationDeg===-45&&d.headingDeg===210&&d.passageId==='custom'&&await page.locator('#encounterPreset').inputValue()==='custom',{speed:d.speedInfinityKmS,radii:d.periapsisRadii,tilt:d.inclinationDeg,azimuth:d.headingDeg,passage:d.passageId});
    const before=await page.evaluate(()=>window.solAtlasDiagnostics());
    await page.locator('#encounterRun').click();
    const invariants=[];
    for(const progress of [0,.1,.25,.5,.75,.9,1]){
      await scrub(page,progress);d=await diagnostic(page);
      const c=d.conic,r=norm(d.localState.positionKm),v=norm(d.localState.velocityKmS),energy=v*v/2-c.muKm3S2/r;
      const expectedEnergy=c.speedInfinityKmS**2/2,angularMomentum=norm(cross(d.localState.positionKm,d.localState.velocityKmS)),expectedMomentum=c.impactParameterKm*c.speedInfinityKmS;
      invariants.push({progress,radius:r,speed:v,energyError:Math.abs(energy-expectedEnergy)/expectedEnergy,angularMomentumError:Math.abs(angularMomentum-expectedMomentum)/expectedMomentum});
    }
    check('scrubbed hyperbola conserves independently calculated energy and angular momentum',invariants.every(s=>s.energyError<1e-9&&s.angularMomentumError<1e-9),invariants);
    const peri=invariants.find(s=>s.progress===.5);
    check('periapsis focuses and accelerates the visitor at closest approach',Math.abs(peri.radius-d.conic.periapsisKm)<1e-5&&Math.abs(peri.speed-Math.sqrt(d.speedInfinityKmS**2+2*d.conic.muKm3S2/peri.radius))<1e-9&&peri.speed>invariants[0].speed,{peri,asymptoticSpeed:d.speedInfinityKmS,entrySpeed:invariants[0].speed,impactParameter:d.conic.impactParameterKm});
    const after=await page.evaluate(()=>window.solAtlasDiagnostics());
    check('encounter projection leaves the paused atlas ephemeris unchanged',before.simDay===after.simDay&&Object.keys(before.bodies).every(id=>JSON.stringify(before.bodies[id].physicalPositionKm)===JSON.stringify(after.bodies[id].physicalPositionKm)),{beforeDay:before.simDay,afterDay:after.simDay});
    const residuals=d.gravityResponses.map(r=>({body:r.bodyId,energy:r.numericalEnergyError,momentum:r.numericalAngularMomentumError}));
    check('eight propagated planetary tracks meet conservation tolerance',residuals.length===8&&residuals.every(r=>Number.isFinite(r.energy)&&Number.isFinite(r.momentum)&&r.energy<1e-6&&r.momentum<1e-6),residuals);
    const baselineResponses=JSON.stringify(d.gravityResponses.map(r=>[r.deltaVMS,r.shiftKm]));
    await page.locator('#encounterVisualScale').selectOption('100');
    d=await diagnostic(page);
    check('visual amplification preserves physical response values',d.visualScale===100&&JSON.stringify(d.gravityResponses.map(r=>[r.deltaVMS,r.shiftKm]))===baselineResponses,{scale:d.visualScale});
    await page.locator('#encounterPreset').selectOption('comet');
    await page.locator('#encounterRun').click();
    await scrub(page,1);d=await diagnostic(page);
    const contactRadius=norm(d.localState.positionKm),contactPosition=d.localState.positionKm;
    check('impact animation stops at first surface contact',d.conic.collision&&Math.abs(contactRadius-d.conic.contactDistanceKm)<1e-5&&Math.abs(d.localTimeSeconds-d.conic.endTime)<1e-8&&d.localTimeSeconds<0&&d.prediction.contactEnergyJ>0&&d.validity.message.includes('aftermath is unavailable'),{contactRadius,contactDistance:d.conic.contactDistanceKm,time:d.localTimeSeconds,endTime:d.conic.endTime,energy:d.prediction.contactEnergyJ,validity:d.validity});
    check('surface contact suppresses unsupported aftermath and reaction controls',d.phase==='complete'&&d.cameraMode==='target'&&d.gravityResponses.every(r=>r.perturbedSamples===0&&r.deltaVMS===null&&r.shiftKm===null)&&await page.locator('#encounterSystemView').isDisabled()&&await page.locator('#encounterProgress').getAttribute('max')==='1',{phase:d.phase,mode:d.cameraMode,statuses:d.gravityResponses.map(r=>r.status),maximum:await page.locator('#encounterProgress').getAttribute('max')});
    await scrub(page,1);d=await diagnostic(page);
    check('impact timeline never sends visitor through the target',JSON.stringify(d.localState.positionKm)===JSON.stringify(contactPosition),{position:d.localState.positionKm});
    await page.locator('#encounterPreset').selectOption('asteroid');
    await input(page,'encounterSpeed',0);d=await diagnostic(page);
    check('out-of-range speed is clamped to a positive finite model',d.speedInfinityKmS===1&&Number.isFinite(d.conic.peakSpeedKmS),{speed:d.speedInfinityKmS,peak:d.conic.peakSpeedKmS});
    await input(page,'encounterSpeed','');await page.waitForFunction(()=>document.getElementById('encounterSpeed').value==='1');d=await diagnostic(page);
    check('empty physical input retains last valid parameter',d.speedInfinityKmS===1&&await page.locator('#encounterSpeed').inputValue()==='1',{speed:d.speedInfinityKmS,field:await page.locator('#encounterSpeed').inputValue()});
    await page.locator('#encounterPreset').selectOption('interstellar');
    const downloadPromise=page.waitForEvent('download');await page.locator('#encounterExport').click();const download=await downloadPromise;
    const exportPath=path.join(__dirname,'space-astra-encounter-export.json');await download.saveAs(exportPath);
    const report=JSON.parse(fs.readFileSync(exportPath,'utf8'));
    check('JSON export contains replay parameters and numerical validity',report.schema==='sol-atlas-encounter-v3'&&report.parameters.visitorId==='oumuamua'&&report.parameters.targetId==='sun'&&report.parameters.speedInfinityKmS===26.4&&report.responses.length===8&&report.conic.eccentricity>1&&report.validity.message.length>0&&report.livePair&&report.exitPair,{schema:report.schema,parameters:report.parameters,responseCount:report.responses.length});
    const sweeps=await page.evaluate(()=>{
      const select=(id,value)=>{const el=document.getElementById(id);el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));};
      const result=[];select('encounterTarget','sun');select('encounterHorizon','30');
      for(const visitor of [...document.querySelectorAll('#encounterVisitor option')].map(el=>el.value)){
        select('encounterVisitor',visitor);
        for(const passage of ['near','medium','far','impact']){
          select('encounterPassage',passage);const d=window.solAtlasDiagnostics().encounter;
          result.push({visitor,passage,finite:Number.isFinite(d.conic.peakSpeedKmS)&&d.localState.positionKm.every(Number.isFinite)&&d.localState.velocityKmS.every(Number.isFinite)&&d.gravityResponses.length===8&&d.gravityResponses.every(r=>r.displayedRenderPosition.every(Number.isFinite)),collision:d.conic.collision});
        }
      }
      return result;
    });
    check('all 56 catalog passages preserve finite physical and rendered states',sweeps.length===56&&sweeps.every(s=>s.finite),{cases:sweeps.length,collisions:sweeps.filter(s=>s.collision).length,failed:sweeps.filter(s=>!s.finite)});
    await page.locator('#encounterPreset').selectOption('mutual');
    await page.locator('#encounterVisualScale').selectOption('1');
    await page.locator('#scaleToggle').click();
    await page.locator('#encounterRun').click();await scrub(page,.35);
    await page.locator('#orbitsToggle').click();
    await page.locator('#infoToggle').click();
    await page.waitForTimeout(200);
    await page.screenshot({path:path.join(__dirname,'space-astra-continuous-mutual.png'),fullPage:true});
    check('encounter checks have no browser runtime errors',errors.length===0,errors);
    await context.close();
  }finally{await browser.close();}
  const failed=checks.filter(c=>!c.pass);process.stdout.write(`SUMMARY ${checks.length-failed.length}/${checks.length} checks passed\n`);process.exitCode=failed.length?1:0;
})().catch(e=>{console.error(e);process.exitCode=2;});
