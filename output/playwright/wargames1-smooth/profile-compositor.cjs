const fs=require('fs'),path=require('path');
const{chromium}=require('/Users/bofriis/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root='/Users/bofriis/Library/CloudStorage/Dropbox/workspace/games';
(async()=>{const b=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
await p.addInitScript(()=>{let ref;Object.defineProperty(window,'WoprGlobe',{get:()=>ref,set(value){ref=value;const render=value.Scene.prototype.render;value.Scene.prototype.render=function(...args){window.__scene=this;return render.apply(this,args)}}})});
await p.goto('file://'+root+'/wargames1-openai-gpt6.1-xhigh.html',{timeout:120000});await p.waitForFunction(()=>!!window.wopr);await p.locator('#map-panel').scrollIntoViewIfNeeded();
const reports=[];
for(const forcedLayer of [false,true])for(const dense of [false,true]){
const result=await p.evaluate(async({forcedLayer,dense})=>{const s=__scene;s.satelliteCanvas.style.transform=forcedLayer?'translateZ(0)':'';s.satelliteCanvas.style.willChange=forcedLayer?'transform':'';
window.__originalFrame||=(s.lastFrame);let frame=__originalFrame;
if(dense){let sats=frame.snapshot.satellites;frame={...frame,snapshot:{...frame.snapshot,satellites:Array.from({length:120},(_,i)=>({...sats[i%sats.length],id:'PROFILE-'+i,longitudeAscendingNodeDeg:i*137.5%360,phaseDeg:i*117%360}))}};}
s.render(frame);const samples=[],start=performance.now(),time=frame.snapshot.time;
return await new Promise(resolve=>{function read(now){const before=performance.now();s.animate(time+(now-start)/60000);samples.push({now,cost:performance.now()-before});if(now-start>=3500){const gaps=samples.slice(1).map((v,i)=>v.now-samples[i].now).sort((a,b)=>a-b);resolve({calls:samples.length,satellites:s.geometry.satellites.length,avgInterval:gaps.reduce((a,b)=>a+b,0)/gaps.length,medianInterval:gaps[Math.floor(gaps.length/2)],maxInterval:Math.max(...gaps),animateMean:samples.reduce((a,v)=>a+v.cost,0)/samples.length});}else requestAnimationFrame(read)}requestAnimationFrame(read)})},{forcedLayer,dense});
reports.push({forcedLayer,dense,...result});console.log(JSON.stringify(reports.at(-1)));
}
fs.writeFileSync(path.join(root,'output/playwright/wargames1-smooth/profile-compositor.json'),JSON.stringify(reports,null,2));await b.close()})().catch(e=>{console.error(e);process.exitCode=1});
