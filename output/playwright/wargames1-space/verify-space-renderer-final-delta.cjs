const fs=require('fs'),path=require('path'),crypto=require('crypto');
const {chromium}=require('/Users/bofriis/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root='/Users/bofriis/Library/CloudStorage/Dropbox/workspace/games',file=path.join(root,'wargames1-openai-gpt6.1-xhigh.html'),out=__dirname,hash=s=>crypto.createHash('sha256').update(s).digest('hex'),initialHash=hash(fs.readFileSync(file)),checks=[],errors=[],requests=[];let browser;
const check=(name,pass,detail)=>{checks.push({name,pass:!!pass,detail});if(!pass)console.error('FAIL',name,JSON.stringify(detail));};
async function seek(p,t){await p.evaluate(t=>{const x=document.querySelector('#time-seek');x.value=t;x.dispatchEvent(new Event('change',{bubbles:true}));},t);await p.waitForFunction(t=>!wopr.snapshot().seeking&&Math.abs(wopr.snapshot().time-t)<1e-7,t,{timeout:60000});}
(async()=>{
 browser=await chromium.launch({headless:true,executablePath:'/Users/bofriis/Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});p.on('pageerror',e=>errors.push(String(e)));p.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
 await p.addInitScript(()=>{Object.defineProperty(globalThis,'WoprSpaceView',{configurable:true,set(value){const tracked=Object.freeze({...value,Scene:new Proxy(value.Scene,{construct(target,args){const s=Reflect.construct(target,args);globalThis.__spaceQA=s;return s;}})});Object.defineProperty(globalThis,'WoprSpaceView',{value:tracked,configurable:true});}});});
 await p.goto('file://'+file);await p.waitForFunction(()=>wopr?.spaceSnapshot()?.earthTextureReady);
 await p.evaluate(()=>{if(!wopr.snapshot().paused)document.querySelector('#global-pause').click();});
 const rendererSource=await p.evaluate(()=>[...document.scripts].find(s=>s.textContent.includes('globalThis.WoprSpaceView=Object.freeze')).textContent.trim());
 check('Final embedded renderer matches delivered payload precision module',hash(rendererSource)===hash(fs.readFileSync('/private/tmp/wopr-space-view.js','utf8').trim()),{embedded:hash(rendererSource),module:hash(fs.readFileSync('/private/tmp/wopr-space-view.js','utf8').trim())});
 await p.locator('#scenario-select').selectOption('0');await p.evaluate(()=>{if(!wopr.snapshot().paused)document.querySelector('#global-pause').click();});await p.locator('#setup-open').click();
 await p.locator('#config-seed').fill('1983');await p.locator('#config-space-years').fill('5');await p.locator('#config-space-intensity').fill('100');await p.locator('#config-space-hypothesis').selectOption('secret_space');await p.locator('#config-space-beneficiary').selectOption('usa');
 await p.evaluate(()=>{document.querySelector('#setup-form').requestSubmit();if(!wopr.snapshot().paused)document.querySelector('#global-pause').click();});
 await p.locator('#space-country').selectOption('usa');await p.locator('#space-strategy').selectOption('lunar');
 // Independently predict the first naturally funded return with the same current configuration and director action.
 const predicted=await p.evaluate(()=>{const w=new WoprSpace.World(wopr.snapshot().configuration);w.setSpaceStrategy('usa','lunar');let m;while(w.time<480){w.tick();m=w.spaceMissions.find(m=>m.kind==='helium_return'&&m.phase==='transit'&&m.progress>.05&&m.progress<.95);if(m)break;}return m?{hour:w.time,id:m.id}:null;});
 check('Current engine naturally schedules a funded Moon to Earth return',!!predicted,predicted);if(!predicted)throw Error('No natural return in planning horizon');
 await seek(p,Math.ceil(predicted.hour*4)/4);await p.locator('[data-space-view="overview"]').click();
 const mission=await p.evaluate(()=>wopr.snapshot().space.missions.find(m=>m.kind==='helium_return'&&m.phase==='transit'&&m.progress>.05&&m.progress<.95));
 check('Actual app replay contains the same funded cargo return',!!mission&&mission.from==='moon'&&mission.to==='earth'&&mission.paidCredits>0&&mission.payload.helium3>0,mission);
 if(!mission)throw Error('App replay cargo mismatch');
 await p.evaluate(id=>{globalThis.__spaceText=[];const ctx=__spaceQA.ctx,original=ctx.fillText.bind(ctx);ctx.fillText=(...args)=>{__spaceText.push(String(args[0]));return original(...args);};__spaceQA.select({kind:'mission',id});},mission.id);
 const cargoLabel=await p.evaluate(()=>__spaceText.find(s=>s.includes('HELIUM3'))),expected=mission.payload.helium3.toFixed(3);
 check('Selected canvas cargo preserves nonzero sub-unit lots',cargoLabel?.includes('HELIUM3 '+expected)&&expected!=='0.000',{cargoLabel,expected,payload:mission.payload.helium3});
 await p.locator('#space-scene').scrollIntoViewIfNeeded();const hit=await p.evaluate(id=>wopr.spaceGeometry().hitTargets.find(h=>h.id===id&&h.width)||wopr.spaceGeometry().hitTargets.find(h=>h.id===id),mission.id),box=await p.locator('#space-scene').boundingBox();check('Natural return has a real selectable canvas hit target',!!hit,hit);
 if(hit){await p.mouse.click(box.x+hit.x,box.y+hit.y);await p.waitForTimeout(50);}
 const inspector=await p.locator('#incident-detail').innerText();check('Inspector shows exact cargo as dimensionless resource lots',await p.locator('#incident-dialog').evaluate(d=>d.open)&&inspector.includes('CARGO / DIMENSIONLESS RESOURCE LOTS')&&inspector.includes('helium3: '+expected+' lots'),{expected,inspector});
 await p.locator('#incident-dialog').screenshot({path:path.join(out,'integrated-final-return-inspector.png')});await p.locator('[data-close="incident-dialog"]').click();
 await p.locator('.space-view-panel').screenshot({path:path.join(out,'integrated-final-return-canvas.png')});
 await p.waitForTimeout(100);const idle=await p.evaluate(()=>({state:wopr.spaceSnapshot(),geometry:wopr.spaceGeometry()}));await p.waitForTimeout(550);
 check('Final paused app has no space frame or geometry churn',await p.evaluate(b=>wopr.snapshot().paused&&wopr.spaceSnapshot().frames===b.state.frames&&JSON.stringify(wopr.spaceGeometry())===JSON.stringify(b.geometry),idle),{frames:idle.state.frames});
 check('Global campaign status names active space hypothesis',await p.locator('#campaign-summary').innerText().then(t=>t.includes('space hypothesis active')));
 await p.evaluate(()=>{document.querySelector('#restart').click();if(!wopr.snapshot().paused)document.querySelector('#global-pause').click();});await p.waitForTimeout(100);
 check('Restart clears renderer selection despite reused model IDs',await p.evaluate(()=>wopr.spaceSnapshot().selection===null&&!wopr.spaceGeometry().assets.some(a=>a.selected)&&!wopr.spaceGeometry().missions.some(m=>m.selected)),await p.evaluate(()=>wopr.spaceSnapshot().selection));
 check('No JavaScript errors',errors.length===0,errors);check('No external requests',requests.length===0,requests);
 await browser.close();browser=null;const report={date:new Date().toISOString(),initialHash,finalHash:hash(fs.readFileSync(file)),rendererHash:hash(rendererSource),checks,passed:checks.filter(c=>c.pass).length,failed:checks.filter(c=>!c.pass).length,errors,requests};fs.writeFileSync(path.join(out,'renderer-final-delta-checks.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(report.failed)process.exitCode=1;
})().catch(async e=>{if(browser)await browser.close();fs.writeFileSync(path.join(out,'renderer-final-delta-error.json'),JSON.stringify({error:String(e.stack||e),checks,initialHash,finalHash:hash(fs.readFileSync(file))},null,2));console.error(e);process.exitCode=1;});
