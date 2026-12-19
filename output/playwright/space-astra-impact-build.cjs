// Identity-only fresh-page verification; intentionally does not repeat physics.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const file=path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html');
(async()=>{let browser;const report={sourceHash:createHash('sha256').update(fs.readFileSync(file)).digest('hex'),errors:[]};try{
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});const page=await browser.newPage({viewport:{width:1280,height:900}});
 page.on('pageerror',e=>report.errors.push(String(e)));await page.goto(pathToFileURL(file).href);await page.waitForFunction(()=>document.getElementById('boot').classList.contains('done'),null,{timeout:60000});
 await page.locator('#encounterToggle').click();await page.waitForTimeout(500);await page.locator('#encounterBuild').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
 report.identity=await page.evaluate(()=>({title:document.title,meta:document.querySelector('meta[name="application-version"]').content,diagnostic:solAtlasDiagnostics().build,badge:document.getElementById('encounterBuild').textContent,action:document.getElementById('encounterImpactRun').textContent}));
 report.badgeOnScreen=await page.locator('#encounterBuild').evaluate(el=>{const b=el.getBoundingClientRect(),p=document.getElementById('detailPanel').getBoundingClientRect();return b.top>=p.top&&b.bottom<=p.bottom;});
 report.passed=/Impact Lab v2/.test(report.identity.title)&&report.identity.meta==='2026.09.25-impact.2'&&report.identity.diagnostic===report.identity.meta&&/Impact v2/.test(report.identity.badge)&&report.badgeOnScreen&&await page.locator('#encounterImpactRun').isVisible()&&report.errors.length===0;
 await page.screenshot({path:path.join(__dirname,'space-astra-impact-build.png'),animations:'disabled'});
}catch(error){report.error=String(error);report.passed=false;}finally{if(browser)await browser.close();fs.writeFileSync(path.join(__dirname,'space-astra-impact-build-report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));console.log('Browser closed');process.exitCode=report.passed?0:1;}})();
