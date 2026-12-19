// A controlled GPU occlusion fixture using the production debris/thermal renderer.
const {chromium}=require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path');
(async()=>{let browser;try{
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader']});
 const page=await browser.newPage({viewport:{width:600,height:320}});await page.setContent('<body style="margin:0;background:#080b12"><canvas id="test" width="600" height="300"></canvas></body>');
 await page.addScriptTag({content:fs.readFileSync(path.join(__dirname,'space-astra-debris-renderer-source.js'),'utf8')});
 const result=await page.evaluate(()=>{
  const c=document.getElementById('test'),gl=c.getContext('webgl2',{antialias:false,preserveDrawingBuffer:true}),r=createDebrisRenderer(gl);
  const view={viewProj:[1,0,0,0,0,2,0,0,0,0,-101/99,-1,0,0,-200/99,0],renderOrigin:[0,0,0],unitsPerKm:1,cameraRight:[1,0,0],cameraUp:[0,1,0],cameraEye:[0,0,0],viewportWidth:600,viewportHeight:300,pixelRatio:1};
  const earth={id:'earth',kind:'rocky',isRemnant:true,radiusKm:5,massKg:1e24,positionKm:[0,0,-20],color:[.1,.3,.7]};
  const thermal=sign=>({available:true,emitting:true,positionKm:[0,0,-20+sign*5],normal:[0,0,sign],radiusKm:1,color:[.95,.6,.25],temperatureK:3000,radianceRGB:[1,.6,.25]});
  function draw(hot){gl.viewport(0,0,600,300);gl.clearColor(.02,.03,.05,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);r.draw({timeSeconds:1,bodies:[earth],thermal:hot},view);const rgba=new Uint8Array(4);gl.readPixels(300,150,1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba);return Array.from(rgba);}
  const base=draw(null),behind=draw(thermal(-1)),front=draw(thermal(1)),error=gl.getError();
  const resolvedDiagnostics=r.diagnostics();
  earth.positionKm=[0,0,-20000];view.viewProj[10]=-100001/99999;view.viewProj[14]=-200000/99999;
  const hot=thermal(1);hot.positionKm=[0,0,-19995];
  const pointBase=draw(null),pointFront=draw(hot),pointDiagnostics=r.diagnostics();
  hot.positionKm=[0,0,-20005];hot.normal=[0,0,-1];const pointBehind=draw(hot);
  return {pointBase,pointFront,pointBehind,pointDiagnostics,opticalVisible:pointFront[2]>pointBase[2]+100,opticalOccluded:pointBehind.every((v,i)=>v===pointBase[i]),
   base,behind,front,error:gl.getError(),resolvedDiagnostics,occluded:behind.every((v,i)=>v===base[i]),visible:front[0]>base[0]+100};
 });
 await page.screenshot({path:path.join(__dirname,'space-astra-thermal-gpu.png')});
 fs.writeFileSync(path.join(__dirname,'space-astra-thermal-gpu-report.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 if(!result.occluded||!result.visible||!result.opticalVisible||!result.opticalOccluded||result.error!==0)throw Error('Production thermal shader failed visibility/occlusion');
}finally{await browser?.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
