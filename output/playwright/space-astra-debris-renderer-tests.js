const assert=require('node:assert/strict');
const fx=require('./space-astra-debris-renderer-source.js');
let checks=0;
function check(value,message){assert.ok(value,message);checks++;}
function equal(a,b,message){assert.deepEqual(a,b,message);checks++;}
const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
const view={viewProj:identity,renderOrigin:[0,0,0],unitsPerKm:.00001,cameraRight:[1,0,0],cameraUp:[0,1,0],cameraEye:[0,0,1],viewportWidth:1000,viewportHeight:800,pixelRatio:1};
const body=(id='debris-1',changes={})=>({id,kind:'rocky',massKg:1e15,radiusKm:3,positionKm:[100,200,0],velocityKmS:[2,3,0],isFragment:true,sourceIds:[id],...changes});
const sun={id:'sun',kind:'star',massKg:1.988e30,radiusKm:695700,positionKm:[-149597870.7,0,0],renderAsNatural:true};
const natural={id:'earth',kind:'rocky',massKg:5.972e24,radiusKm:6371,positionKm:[0,0,0],isRemnant:true,renderAsNatural:true};
const state=fx.createDebrisTrailState();
const input={timeSeconds:0,bodies:[sun,natural,body()],showNaturalTrails:true,events:[]};
const frozenInput=JSON.stringify(input),frozenView=JSON.stringify(view);
fx.recordDebrisTrails(state,input);
let frame=fx.buildDebrisRenderFrame(input,view,state);
equal(frame.meshes.map(p=>p.id),['debris-1'],'natural textured remnant is not drawn twice');
equal(frame.markers.map(p=>p.id),['debris-1'],'only unresolved non-natural pieces get debris marker');
check(frame.meshes[0].radius===3*view.unitsPerKm,'physical mesh radius is unchanged');
check(frame.meshes[0].lightDirection[0]<-.999&&frame.meshes[0].lightStrength===1,'lighting follows actual Sun position');
check(frame.markers[0].radiusPx===2,'unresolved marker nominal diameter is 4 CSS pixels');
equal(JSON.stringify(input),frozenInput,'snapshot is never mutated');equal(JSON.stringify(view),frozenView,'camera and view are never mutated');
check(frame.legend.includes('annotations'),'marker representation is explicitly labelled');

// Bounded histories use real supplied states; repeated rendering never adds an
// extra time sample, and rewind/seek/topology changes never bridge a false gap.
for(let t=1;t<=800;t++){
  input.timeSeconds=t;input.bodies[1]={...natural,positionKm:[t,0,0]};input.bodies[2]=body('debris-1',{positionKm:[t*t,Math.sin(t),t]});
  fx.recordDebrisTrails(state,input);
}
let stats=fx.debrisTrailDiagnostics(state);
check(stats.bodyCount===3&&stats.pointCount===3*256,'all-body history has bounded per-body storage');
check(stats.allocatedBytes===3*256*32,'history allocation is exactly bounded');
frame=fx.buildDebrisRenderFrame(input,view,state);
check(frame.trails.length===3*255,'one actual-position segment per adjacent stored sample');
const pieceTrail=frame.trails.filter(p=>p.id==='debris-1');
check(pieceTrail[0].fromTimeSeconds===545&&pieceTrail.at(-1).toTimeSeconds===800,'ring retains latest times in order');
for(const segment of pieceTrail){
  equal(segment.a,[segment.fromTimeSeconds**2*view.unitsPerKm,Math.sin(segment.fromTimeSeconds)*view.unitsPerKm,segment.fromTimeSeconds*view.unitsPerKm],'trail start equals recorded physical state');
  equal(segment.b,[segment.toTimeSeconds**2*view.unitsPerKm,Math.sin(segment.toTimeSeconds)*view.unitsPerKm,segment.toTimeSeconds*view.unitsPerKm],'trail end equals recorded physical state');
}
check(frame.trails.find(p=>p.id==='earth').color[2]>.8,'natural actual paths use cyan');
fx.recordDebrisTrails(state,input);check(fx.debrisTrailDiagnostics(state).pointCount===3*256,'paused repaint cannot grow trail');
const past=fx.buildDebrisRenderFrame({...input,timeSeconds:700},view,state);
check(past.trails.every(p=>p.toTimeSeconds<=700),'frame never draws stored future endpoints');
fx.recordDebrisTrails(state,{...input,timeSeconds:10});check(fx.debrisTrailDiagnostics(state).pointCount===3,'reverse time clears all future history');
fx.recordDebrisTrails(state,{...input,timeSeconds:10000,trailContinuous:false});check(fx.debrisTrailDiagnostics(state).pointCount===3,'explicit forward seek cannot create long false chord');
fx.recordDebrisTrails(state,{...input,timeSeconds:10001,bodies:[sun,natural]});check(!state.bodies.has('debris-1'),'consumed fragment cannot leave an active ghost path');
fx.recordDebrisTrails(state,{...input,timeSeconds:10002,bodies:[sun,{...natural,radiusKm:6380,massKg:6e24,sourceIds:['earth','debris-1']}]});
check(state.bodies.get('earth').count===1,'merged remnant retaining same ID starts new path');
fx.resetDebrisTrails(state);check(state.bodies.size===0&&state.throughTimeSeconds===null,'explicit reset works');

// Small / huge topology bounds and natural-trail opt-in.
const many=Array.from({length:100},(_,i)=>body('debris-'+i));
fx.recordDebrisTrails(state,{timeSeconds:0,bodies:many});
frame=fx.buildDebrisRenderFrame({timeSeconds:0,bodies:many},view,state);
check(state.bodies.size===64&&frame.meshes.length===64&&frame.markers.length===64&&frame.omittedBodies===36,'oversized inputs are bounded and omission is diagnosed');
const narrow=fx.createDebrisTrailState({maxBodies:2,maxPoints:3});
for(let t=0;t<6;t++)fx.recordDebrisTrails(narrow,{timeSeconds:t,bodies:[natural,...many]});
check(narrow.bodies.size===2&&fx.debrisTrailDiagnostics(narrow).pointCount===6&&!narrow.bodies.has('earth'),'natural paths require explicit opt-in');
equal(fx.createDebrisTrailState({maxBodies:Infinity,maxPoints:NaN}).maxPoints,256,'invalid capacity options use safe defaults');

// Floating origin preserves a known exactly representable physical offset.
const far=2**40,offset=1/1024,farView={...view,unitsPerKm:1/4096,renderOrigin:[far/4096,0,0]};
frame=fx.buildDebrisRenderFrame({timeSeconds:0,bodies:[body('far',{positionKm:[far+offset,0,0],radiusKm:1/2048})]},farView);
check(frame.meshes[0].position[0]===1/4194304,'AU-plus floating origin retains a small actual displacement');
check(frame.meshes[0].radius===1/8388608,'small physical radius is preserved independently of marker size');
check(frame.meshes[0].lightStrength===0&&frame.illumination.includes('Sun absent'),'absence of Sun cannot invent origin illumination');
frame=fx.buildDebrisRenderFrame({timeSeconds:0,bodies:[body(),{...sun,id:'larger-star',sourceIds:['sun','rogue-star']}]},view);
check(frame.meshes[0].lightStrength===1,'Sun merged into differently named stellar survivor still illuminates');

// Perspective markers are screen-space annotations, not enlarged mesh radii.
const perspective={...view,unitsPerKm:1,viewportWidth:1000,viewportHeight:1000,viewProj:[1,0,0,0,0,1,0,0,0,0,-1001/999,-1,0,0,-2000/999,0]};
frame=fx.buildDebrisRenderFrame({timeSeconds:0,bodies:[body('tiny',{positionKm:[0,0,-10],radiusKm:.01}),body('big',{positionKm:[0,0,-10],radiusKm:1}),body('behind',{positionKm:[0,0,10],radiusKm:.01})]},perspective);
equal(frame.markers.map(p=>p.id),['tiny'],'large or behind-camera pieces do not get tiny-piece markers');
check(Math.abs(fx.debrisRenderProjection([0,0,-10],.01,perspective).radiusPx-.5)<1e-12,'projected radius follows perspective');
const hidpi=fx.buildDebrisRenderFrame({timeSeconds:0,bodies:[body()]},{...view,pixelRatio:2});
check(hidpi.markers[0].radiusPx===4,'high-DPI backing pixels preserve CSS marker size');

// Actual-time event ordering, deduplication, expiry and finite bound.
const events=[{id:'old',timeSeconds:0,positionKm:[0,0,0],markerDurationSeconds:2},{id:'now',timeSeconds:10,positionKm:[0,0,0],markerDurationSeconds:100},{id:'now',timeSeconds:10,positionKm:[0,0,0]},
  {id:'future',timeSeconds:20,positionKm:[0,0,0]},{id:'bad',timeSeconds:9,positionKm:[NaN,0,0]}];
frame=fx.buildDebrisRenderFrame({timeSeconds:11,bodies:[body()],events},view);
equal(frame.events.map(e=>e.id),['now'],'future, expired, duplicate and invalid contact events cannot flash');
check(frame.events[0].phase===.01&&frame.events[0].color[3]<.82,'event ring evolves from physical elapsed time without strobing');
equal(fx.buildDebrisRenderFrame({timeSeconds:11,bodies:[body()],events},view),frame,'pause and replay give deterministic event geometry');
const overflow=Array.from({length:60},(_,i)=>({id:'hit-'+i,timeSeconds:i,positionKm:[0,0,0]}));
frame=fx.buildDebrisRenderFrame({timeSeconds:60,bodies:[],events:overflow},view);
check(frame.events.length===16&&frame.events[0].id==='hit-59','contact overlay count is bounded and newest first');
assert.throws(()=>fx.buildDebrisRenderFrame({timeSeconds:NaN,bodies:[]},view),/finite/);checks++;
assert.throws(()=>fx.buildDebrisRenderFrame({timeSeconds:0,bodies:[]},{...view,unitsPerKm:0}),/incomplete/);checks++;

// GL call fixture validates bounded allocations/uploads, physical float values,
// complete state restoration and cleanup. Real shader compilation is a separate
// browser check, deliberately not claimed by this pure fixture.
function mockGL(){
  let id=0;const calls=[],sources=[],allocations=new Map(),values=new Map(),enabled=new Set(['BLEND','CULL_FACE']);
  const gl={calls,sources,allocations,values,enabled};
  for(const k of ['VERTEX_SHADER','FRAGMENT_SHADER','COMPILE_STATUS','LINK_STATUS','ARRAY_BUFFER','DYNAMIC_DRAW','STATIC_DRAW','FLOAT','CURRENT_PROGRAM','VERTEX_ARRAY_BINDING','ARRAY_BUFFER_BINDING','DEPTH_WRITEMASK','BLEND','DEPTH_TEST','CULL_FACE','BLEND_SRC_RGB','BLEND_DST_RGB','BLEND_SRC_ALPHA','BLEND_DST_ALPHA','BLEND_EQUATION_RGB','BLEND_EQUATION_ALPHA','FUNC_ADD','SRC_ALPHA','ONE_MINUS_SRC_ALPHA','ONE','TRIANGLES','TRIANGLE_STRIP','LINES'])gl[k]=k;
  for(const k of ['CURRENT_PROGRAM','VERTEX_ARRAY_BINDING','ARRAY_BUFFER_BINDING','BLEND_SRC_RGB','BLEND_DST_RGB','BLEND_SRC_ALPHA','BLEND_DST_ALPHA','BLEND_EQUATION_RGB','BLEND_EQUATION_ALPHA'])values.set(k,'prior-'+k);values.set('DEPTH_WRITEMASK',false);
  for(const k of ['createProgram','createShader','createBuffer','createVertexArray'])gl[k]=()=>({id:++id,type:k});
  gl.shaderSource=(shader,source)=>sources.push(source);gl.compileShader=gl.attachShader=gl.linkProgram=gl.deleteShader=()=>{};
  gl.getShaderParameter=gl.getProgramParameter=()=>true;gl.getUniformLocation=(p,n)=>n;gl.getParameter=k=>values.get(k);gl.isEnabled=k=>enabled.has(k);
  gl.bindBuffer=(type,b)=>values.set('ARRAY_BUFFER_BINDING',b);gl.bindVertexArray=v=>values.set('VERTEX_ARRAY_BINDING',v);gl.useProgram=p=>values.set('CURRENT_PROGRAM',p);
  gl.enable=k=>enabled.add(k);gl.disable=k=>enabled.delete(k);gl.depthMask=v=>values.set('DEPTH_WRITEMASK',v);
  gl.blendFunc=(s,d)=>gl.blendFuncSeparate(s,d,s,d);gl.blendFuncSeparate=(s,d,sa,da)=>{values.set('BLEND_SRC_RGB',s);values.set('BLEND_DST_RGB',d);values.set('BLEND_SRC_ALPHA',sa);values.set('BLEND_DST_ALPHA',da);};
  gl.blendEquation=e=>gl.blendEquationSeparate(e,e);gl.blendEquationSeparate=(r,a)=>{values.set('BLEND_EQUATION_RGB',r);values.set('BLEND_EQUATION_ALPHA',a);};
  gl.bufferData=(type,data)=>{allocations.set(values.get('ARRAY_BUFFER_BINDING'),data.byteLength);calls.push({op:'allocate',bytes:data.byteLength});};
  gl.bufferSubData=(type,offset,data)=>{check(data.byteLength+offset<=allocations.get(values.get('ARRAY_BUFFER_BINDING')),'upload respects fixed allocation');check(Array.from(data).every(Number.isFinite),'all uploaded coordinates are finite');calls.push({op:'upload',data:Array.from(data)});};
  for(const k of ['enableVertexAttribArray','vertexAttribPointer','vertexAttribDivisor'])gl[k]=()=>{};
  gl.uniformMatrix4fv=(n,t,value)=>check(value.length===16,'complete projection matrix');gl.uniform2f=(n,w,h)=>check(w>0&&h>0,'positive pixel viewport');
  gl.drawArrays=(mode,start,count)=>{check(count<=64*255*2,'trail draw is bounded');calls.push({op:'draw',mode,count});};
  gl.drawArraysInstanced=(mode,start,count,instances)=>{check(instances<=(mode==='TRIANGLES'?64:81),'instance bound');check(count<=1188,'small fixed rock mesh');calls.push({op:'instance',mode,count,instances});};
  for(const k of ['deleteBuffer','deleteVertexArray','deleteProgram'])gl[k]=()=>calls.push({op:'delete'});
  return gl;
}
const gl=mockGL(),renderer=fx.createDebrisRenderer(gl);
const savedValues=new Map(gl.values),savedEnabled=new Set(gl.enabled);
renderer.draw({timeSeconds:0,bodies:[sun,body()],events:[],showNaturalTrails:true},view);
renderer.draw({timeSeconds:1,bodies:[sun,body('debris-1',{positionKm:[200,300,0]})],events:[{id:'hit',timeSeconds:1,positionKm:[200,300,0]}],showNaturalTrails:true},view);
equal(gl.values,savedValues,'draw restores prior GL program/buffer/VAO/depth/blend state');equal(gl.enabled,savedEnabled,'draw restores all changed enable flags');
check(gl.sources.length===8&&gl.sources.every(s=>s.startsWith('#version 300 es')),'four WebGL2 programs prepared');
check(gl.calls.filter(c=>c.op==='instance'&&c.mode==='TRIANGLES').length===2,'two frames rendered physical debris');
check(gl.calls.some(c=>c.op==='draw'&&c.mode==='LINES'),'actual history lines drawn');
check(renderer.diagnostics().eventCount===1&&renderer.diagnostics().pointCount===4,'renderer reports active history and event layer');
const lastMesh=gl.calls.filter(c=>c.op==='upload'&&c.data.length===16).at(-1).data;
check(Math.abs(lastMesh[0]-.002)<1e-9&&Math.abs(lastMesh[3]-.00003)<1e-11,'GPU receives actual position/radius, not annotation size');
renderer.resetTrails();check(renderer.diagnostics().pointCount===0,'public trail reset delegates correctly');
renderer.dispose();const deleted=gl.calls.filter(c=>c.op==='delete').length;renderer.dispose();check(gl.calls.filter(c=>c.op==='delete').length===deleted&&deleted>0,'dispose is idempotent');
assert.throws(()=>renderer.draw(input,view),/disposed/);checks++;
const managedGL=mockGL(),managedRenderer=fx.createDebrisRenderer(managedGL,{managedState:true});
managedGL.getParameter=managedGL.isEnabled=()=>{throw Error('A live managed draw must not query GPU state');};
managedRenderer.draw({timeSeconds:0,bodies:[sun,body()],events:[],showNaturalTrails:true},view);
check(managedGL.values.get('DEPTH_WRITEMASK')===true&&managedGL.enabled.has('DEPTH_TEST')&&!managedGL.enabled.has('BLEND'),'managed draw establishes the atlas pass contract without synchronizing the GPU');
managedRenderer.dispose();
console.log(JSON.stringify({status:'passed',checks,limits:fx.DEBRIS_RENDER_LIMITS,scope:'actual physical mesh geometry, no camera mutation, floating origin, bounded sampled trails, seek/topology discontinuities, UI event markers, GL calls/state restoration; no actual GPU compilation'}));
