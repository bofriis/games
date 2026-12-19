const fs=require('fs'),path=require('path'),crypto=require('crypto');
const {chromium}=require('/Users/bofriis/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'../../..'),target=path.join(root,'wargames1-openai-gpt6.1-xhigh.html');
(async()=>{
 const checks=[],errors=[],requests=[];
 const check=(name,passed,detail)=>{checks.push({name,passed:!!passed,detail});console.log((passed?'PASS ':'FAIL ')+name);};
 const hash=crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex');
 const browser=await chromium.launch({headless:true,args:['--use-angle=metal']});
 const open=async suffix=>{
  const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
  await page.addInitScript(()=>{let globe;Object.defineProperty(window,'WoprGlobe',{get:()=>globe,set(v){globe=v;const render=v.Scene.prototype.render;v.Scene.prototype.render=function(...args){window.__covertScene=this;return render.apply(this,args);};}});});
  await page.goto('file://'+target+suffix,{timeout:120000});await page.waitForFunction(()=>!!window.wopr&&!!window.__covertScene);return page;
 };
 try{
  const page=await open('');
  await page.evaluate(()=>{document.querySelector('[data-covert-scenario="16"]').click();if(!wopr.snapshot().paused)document.querySelector('#global-pause').click();const seek=document.querySelector('#time-seek');seek.value=12;seek.dispatchEvent(new Event('change',{bubbles:true}));});
  await page.waitForFunction(()=>!wopr.snapshot().seeking);await page.evaluate(()=>document.querySelector('#israel-focus').click());
  const state=await page.evaluate(()=>{
   const scene=__covertScene,s=scene.lastFrame.snapshot,g=scene.geometry;
   const expected=[...new Set(s.covert.networks.map(n=>n.region))].sort();
   const locality=g.paths.filter(p=>p.incident.nonState).map(p=>{
    const r=s.regions.find(r=>r.id===p.incident.region),lon=r.lon*Math.PI/180,lat=r.lat*Math.PI/180,n=[Math.cos(lat)*Math.sin(lon),Math.sin(lat),Math.cos(lat)*Math.cos(lon)];
    const angle=Math.max(...p.points.map(q=>Math.acos(Math.max(-1,Math.min(1,q.reduce((sum,x,i)=>sum+x*n[i],0)/Math.hypot(...q))))));
    return {id:p.incident.id,actor:p.incident.actor,origin:p.incident.originRegion,angle};
   });
   return{renderer:scene.snapshot(),modelTime:s.time,selected:wopr.snapshot().selectedRegion,covert:s.covert,expected,actual:g.covertThreats.map(t=>t.region.id).sort(),spatial:scene.spatialSnapshot(),locality};
  });
  check('real WebGL scene focuses Israel without duplicating its actor',state.renderer.renderer==='webgl'&&state.selected==='capital_isr');
  check('covert rings match coarse network theatre state',JSON.stringify(state.expected)===JSON.stringify(state.actual)&&state.actual.length>0,{expected:state.expected,actual:state.actual});
  check('non-state incident geometry stays local with no sponsor trajectory',state.locality.length>0&&state.locality.every(p=>p.actor==='unknown'&&p.origin===null&&p.angle<.08),state.locality);
  check('satellite compact cached layer remains active',state.renderer.satelliteMarkerScale===.5&&await page.evaluate(()=>__covertScene.satelliteGlyphs.size>0&&document.querySelectorAll('.satellite-motion').length===1));
  const before=await page.evaluate(()=>({model:JSON.stringify(wopr.exportRun()),position:JSON.stringify(wopr.spatialSnapshot())}));
  await page.waitForTimeout(300);
  check('paused regional markers and satellites remain at committed state',await page.evaluate(b=>JSON.stringify(wopr.exportRun())===b.model&&JSON.stringify(wopr.spatialSnapshot())===b.position,before));
  await page.evaluate(()=>document.querySelector('[data-domain="terror"]').click());
  const hidden=await page.evaluate(()=>({rings:__covertScene.geometry.covertThreats.length,paths:__covertScene.geometry.paths.filter(p=>p.incident.domain==='terror').length,model:JSON.stringify(wopr.exportRun())}));
  check('covert domain filter changes visualization only',hidden.rings===0&&hidden.paths===0&&hidden.model===before.model);
  await page.evaluate(()=>document.querySelector('[data-domain="terror"]').click());
  check('restoring covert domain restores regional rings',await page.evaluate(()=>__covertScene.geometry.covertThreats.length>0));
  await page.locator('#map-panel').scrollIntoViewIfNeeded();await page.locator('#map-panel').screenshot({path:path.join(__dirname,'israel-covert-globe.png')});
  const restoration=await page.evaluate(async()=>{
   const scene=__covertScene,gl=scene.surface.getContext('webgl'),extension=gl.getExtension('WEBGL_lose_context');if(!extension)return {supported:false};
   const model=JSON.stringify(wopr.exportRun());extension.loseContext();await new Promise(r=>setTimeout(r,180));const lost=scene.snapshot().renderer;extension.restoreContext();
   const start=performance.now();while(scene.snapshot().renderer!=='webgl'&&performance.now()-start<8000)await new Promise(r=>setTimeout(r,50));
   return{supported:true,lost,restored:scene.snapshot().renderer,covert:scene.geometry.covertThreats.length,modelUnchanged:model===JSON.stringify(wopr.exportRun())};
  });
  check('GPU recovery preserves model and new overlays',restoration.supported&&restoration.lost==='software'&&restoration.restored==='webgl'&&restoration.covert>0&&restoration.modelUnchanged,restoration);
  await page.close();
  const software=await open('?renderer=software');
  check('software renderer supports covert rings and compact satellite cache',await software.evaluate(()=>__covertScene.snapshot().renderer==='software'&&__covertScene.geometry.covertThreats.length>0&&__covertScene.satelliteMarkerScale===.5&&__covertScene.satelliteGlyphs.size>0));
  check('no browser exceptions or runtime network requests',errors.length===0&&requests.length===0,{errors,requests});
 }catch(e){errors.push(e.stack);check('renderer checks complete',false,e.message);}finally{
  await browser.close();const report={sha256:hash,backend:'ANGLE Metal / actual GPU and forced software fallback',checks,errors,requests,passed:checks.filter(c=>c.passed).length,total:checks.length};fs.writeFileSync(path.join(__dirname,'renderer-checks.json'),JSON.stringify(report,null,2)+'\n');if(report.passed!==report.total)process.exitCode=1;
 }
})();
