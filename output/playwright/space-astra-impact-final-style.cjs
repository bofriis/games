const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('fs'),path=require('path'),{pathToFileURL}=require('url'),{createHash}=require('crypto');
(async()=>{let browser;try{
 const file=path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html');
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 await page.goto(pathToFileURL(file).href);await page.waitForFunction(()=>document.getElementById('boot').classList.contains('done'));
 const result=await page.evaluate(()=>{const hint=document.querySelector('.hint'),before=getComputedStyle(hint).visibility;document.documentElement.classList.add('impact-active');const during=getComputedStyle(hint).visibility;document.documentElement.classList.remove('impact-active');return {before,during,after:getComputedStyle(hint).visibility};});
 if(result.before!=='visible'||result.during!=='hidden'||result.after!=='visible')throw Error(JSON.stringify(result));
 const report={sourceHash:createHash('sha256').update(fs.readFileSync(file)).digest('hex'),passed:true,result};
 fs.writeFileSync(path.join(__dirname,'space-astra-impact-final-style-report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser?.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
