/* Resolved N-body debris: this renderer never advances physical positions.
 * createDebrisRenderer(gl).draw(snapshot, view)
 * snapshot = {timeSeconds, bodies, events?, trailContinuous?, showNaturalTrails?, eventMarkerDurationSeconds?}
 * body = {id, radiusKm, positionKm, isFragment?, isRemnant?, renderAsNatural?,
 *         color?, heat?, rotationRadians?}; natural survivors are rendered elsewhere.
 * event = {id, timeSeconds, positionKm, ids?, kind?, markerDurationSeconds?}
 * view = {viewProj, renderOrigin, unitsPerKm, cameraRight, cameraUp,
 *         cameraEye, viewportWidth, viewportHeight, pixelRatio?}
 * renderOrigin/cameraEye use renderer units; positions/radii use physical km.
 * Call resetTrails() on any explicit seek (including forward seeks). Backward
 * time and trailContinuous:false also clear history. Trails join supplied
 * displayed positions only: no prediction, smoothing or ballistic ghost pieces.
 * Screen-space diamonds and fixed crosshairs are UI annotations, not physical
 * blast fronts. The optional thermal hemisphere uses physical km and seconds.
 */
const DEBRIS_RENDER_LIMITS=Object.freeze({bodies:64,trailPoints:256,events:16,markerDiameterCssPx:4});
function debrisRenderFinite3(v){return v?.length===3&&Array.from(v).every(Number.isFinite);}
function debrisRenderClamp(x,a,b){return Math.max(a,Math.min(b,x));}
function debrisRenderHash(value){let n=2166136261;for(const c of String(value)){n^=c.charCodeAt(0);n=Math.imul(n,16777619);}return n>>>0;}
function debrisRenderUnit(v){const m=Math.hypot(...v);return m>1e-20?v.map(x=>x/m):[0,1,0];}
function debrisRenderResolved(body){return Boolean((body.isFragment||body.isRemnant)&&!body.renderAsNatural);}
function debrisRenderValidBody(body){return body&&typeof body.id==='string'&&body.id.length>0&&Number.isFinite(body.radiusKm)&&body.radiusKm>0&&debrisRenderFinite3(body.positionKm);}

function createDebrisTrailState(options={}){
  const limit=(v,fallback,low,high)=>Number.isFinite(v)?Math.floor(debrisRenderClamp(v,low,high)):fallback;
  return {maxBodies:limit(options.maxBodies,64,1,64),maxPoints:limit(options.maxPoints,256,2,256),bodies:new Map(),throughTimeSeconds:null,resetCount:0};
}
function resetDebrisTrails(state){state.bodies.clear();state.throughTimeSeconds=null;state.resetCount++;}
function recordDebrisTrails(state,snapshot){
  const time=snapshot?.timeSeconds;if(!Number.isFinite(time))return;
  if(snapshot.trailContinuous===false||(state.throughTimeSeconds!==null&&time<state.throughTimeSeconds))resetDebrisTrails(state);
  const active=new Set(),seen=new Set();
  for(const body of snapshot.bodies||[]){
    if(!debrisRenderValidBody(body)||(!debrisRenderResolved(body)&&!snapshot.showNaturalTrails)||seen.has(body.id))continue;
    seen.add(body.id);if(active.size>=state.maxBodies)break;active.add(body.id);
    const topologyKey=`${body.radiusKm}|${body.massKg}|${(body.sourceIds||[]).slice().sort().join(',')}`;
    let trail=state.bodies.get(body.id);
    if(!trail){trail={positions:new Float64Array(state.maxPoints*3),times:new Float64Array(state.maxPoints),start:0,count:0,topologyKey};state.bodies.set(body.id,trail);}
    // A merged body may retain its ID while its centre of mass jumps. Do not
    // connect an old participant's path across that topology change.
    if(trail.topologyKey!==topologyKey){trail.start=0;trail.count=0;trail.topologyKey=topologyKey;}
    const last=(trail.start+trail.count-1)%state.maxPoints;
    let index;
    if(trail.count&&trail.times[last]===time)index=last;
    else if(trail.count<state.maxPoints){index=(trail.start+trail.count)%state.maxPoints;trail.count++;}
    else{index=trail.start;trail.start=(trail.start+1)%state.maxPoints;}
    trail.times[index]=time;trail.positions.set(body.positionKm,index*3);
  }
  // Removed/merged pieces cannot leave active ghost bodies or continuing paths.
  for(const id of state.bodies.keys())if(!active.has(id))state.bodies.delete(id);
  state.throughTimeSeconds=time;
}
function debrisTrailDiagnostics(state){return {throughTimeSeconds:state.throughTimeSeconds,bodyCount:state.bodies.size,
  pointCount:Array.from(state.bodies.values()).reduce((sum,t)=>sum+t.count,0),maxPointsPerBody:state.maxPoints,
  allocatedBytes:Array.from(state.bodies.values()).reduce((sum,t)=>sum+t.positions.byteLength+t.times.byteLength,0),resetCount:state.resetCount};}

function debrisRenderLocal(positionKm,view){
  // Subtract in double precision before uploading floats. This also keeps a
  // millimetre-scale relative offset useful far from the original scene origin.
  return positionKm.map((x,i)=>(x-view.renderOrigin[i]/view.unitsPerKm)*view.unitsPerKm);
}
function debrisRenderClip(local,mat){return [0,1,2,3].map(r=>mat[r]*local[0]+mat[4+r]*local[1]+mat[8+r]*local[2]+mat[12+r]);}
function debrisRenderProjection(positionKm,radiusKm,view){
  const local=debrisRenderLocal(positionKm,view),clip=debrisRenderClip(local,view.viewProj),w=clip[3];
  const visible=w>0&&clip.every(Number.isFinite)&&Math.abs(clip[0])<=w*1.08&&Math.abs(clip[1])<=w*1.08&&clip[2]>=-w&&clip[2]<=w;
  let radiusPx=0;
  if(visible&&radiusKm>0){
    for(const direction of [view.cameraRight||[1,0,0],view.cameraUp||[0,1,0]]){
      const edge=debrisRenderClip(local.map((v,i)=>v+direction[i]*radiusKm*view.unitsPerKm),view.viewProj);
      if(edge[3]>0)radiusPx=Math.max(radiusPx,Math.hypot((edge[0]/edge[3]-clip[0]/w)*view.viewportWidth*.5,(edge[1]/edge[3]-clip[1]/w)*view.viewportHeight*.5));
    }
  }
  return {local,clip,visible,radiusPx};
}

// Restricted Earth-impact thermal estimate: Collins, Melosh & Marcus (2005),
// equations 32, 33, 35. https://doi.org/10.1111/j.1945-5100.2005.tb00157.x
// The paper supplies a characteristic size/time/energy, not a light curve.
// Our fixed effective emitting area and exponential cooling pulse are explicit
// visualization assumptions. Integral L dt = allocated radiation <= dissipation.
function createImpactThermalModel(model,releasedJ){
  const unavailable=reason=>({available:false,reason});
  if(!Number.isFinite(releasedJ)||releasedJ<=0)return unavailable('No positive dissipated-energy budget.');
  if(model?.bodies?.target?.id!=='earth'||model.bodies.target.kind!=='rocky'||model.bodies.visitor.kind!=='rocky'||!model.validity?.newtonian||!model.crater?.available||model.geometry.relativeSpeedKmS<=15)
    return unavailable('Thermal plume estimate applies only to small-projectile, hypervelocity rocky impacts on Earth; other atmospheres, giant impacts and stars need a different radiation model.');
  const energyJ=model.energy.targetFrameJ,radiusKm=2e-6*Math.cbrt(energyJ);
  if(!(energyJ>0&&Number.isFinite(energyJ))||radiusKm>model.bodies.target.radiusKm*.1)return unavailable('Fireball scale exceeds the local Earth-impact approximation.');
  const temperatureK=3000,radiatedBudgetJ=Math.min(releasedJ,.003*energyJ);
  const peakPowerW=2*Math.PI*(radiusKm*1000)**2*5.670374419e-8*temperatureK**4;
  return {available:true,method:'Collins et al. (2005), equations 32, 33, 35',radiusKm,temperatureK,
    peakSeconds:radiusKm/model.geometry.relativeSpeedKmS,coolingSeconds:radiatedBudgetJ/peakPowerW,
    peakPowerW,radiatedBudgetJ,assumedEfficiency:.003,effectiveEfficiency:radiatedBudgetJ/energyJ,
    radiatedRangeJ:[Math.min(releasedJ,1e-4*energyJ),Math.min(releasedJ,1e-2*energyJ)],
    assumptions:'Earth atmosphere; characteristic hemispherical emitting area; exponential bolometric cooling after peak; illustrative RGB exposure, not a calibrated camera. No hydrodynamic plume or radiation feedback.'};
}
function sampleImpactThermal(model,timeSeconds){
  if(!model?.available)return {available:false,reason:model?.reason||'Resolving the thermal budget.'};
  const t=Math.max(0,Number.isFinite(timeSeconds)?timeSeconds:0),age=Math.max(0,t-model.peakSeconds);
  const emitting=t>=model.peakSeconds,remaining=Math.exp(-age/model.coolingSeconds);
  const temperatureK=emitting?model.temperatureK*Math.exp(-age/(4*model.coolingSeconds)):null;
  // Three Planck-band samples, with fixed exposure at 3000 K. These are display
  // colors, not an eye/camera spectral response or a bolometric brightness map.
  const planck=(nm,temp)=>temp>0?1/(nm**5*Math.expm1(1.438776877e7/(nm*temp))):0;
  const reference=planck(650,3000),radianceRGB=[650,550,450].map(nm=>planck(nm,temperatureK)/reference),color=radianceRGB.map(x=>1-Math.exp(-3*x));
  return {available:true,phase:!emitting?'Vapor expansion':temperatureK>=1000?'Thermal pulse':'Visible pulse faded',
    radiusKm:model.radiusKm*Math.min(1,t/model.peakSeconds),temperatureK,
    powerW:emitting?model.peakPowerW*remaining:0,radiatedSoFarJ:emitting?model.radiatedBudgetJ*(-Math.expm1(-age/model.coolingSeconds)):0,
    radiatedBudgetJ:model.radiatedBudgetJ,remainingBudgetJ:emitting?model.radiatedBudgetJ*remaining:model.radiatedBudgetJ,
    emitting:emitting&&color[0]>1e-4,color,radianceRGB,peakSeconds:model.peakSeconds,coolingSeconds:model.coolingSeconds};
}

// Unresolved radiating material is an optical point, not an enlarged fireball.
// Integrate Lambert radiance over 32 samples of the outward hemisphere, checking
// the actual body spheres for occlusion. Projected solid angle supplies inverse-
// square dimming. Fixed illustrative exposure/PSF, never an energy-sized halo.
function debrisThermalOpticalPoint(hot,bodies,view){
  if(!hot?.emitting||!debrisRenderFinite3(hot.radianceRGB)||!debrisRenderFinite3(view.cameraEye))return null;
  const n=debrisRenderUnit(hot.normal),helper=Math.abs(n[1])<.9?[0,1,0]:[1,0,0];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const u=debrisRenderUnit(cross(n,helper)),v=cross(n,u),eye=view.cameraEye.map(x=>x/view.unitsPerKm);
  const obstacles=bodies.filter(debrisRenderValidBody).slice(0,DEBRIS_RENDER_LIMITS.bodies);
  let solidAngle=0,unoccluded=0;
  for(let j=0;j<32;j++){
    const z=(j+.5)/32,r=Math.sqrt(1-z*z),phi=j*2.399963229728653;
    const outward=n.map((x,k)=>z*x+r*(Math.cos(phi)*u[k]+Math.sin(phi)*v[k]));
    const p=hot.positionKm.map((x,k)=>x+outward[k]*hot.radiusKm),toward=eye.map((x,k)=>x-p[k]);
    const distance=Math.hypot(...toward);if(!(distance>hot.radiusKm*.00001))continue;
    const d=toward.map(x=>x/distance),cosine=Math.max(0,outward.reduce((sum,x,k)=>sum+x*d[k],0));
    if(cosine===0)continue;let blocked=false;
    for(const b of obstacles){
      const x=b.positionKm[0]-p[0],y=b.positionKm[1]-p[1],z=b.positionKm[2]-p[2],along=x*d[0]+y*d[1]+z*d[2];
      if(along<=0||along>=distance)continue;
      if((x-along*d[0])**2+(y-along*d[1])**2+(z-along*d[2])**2<b.radiusKm**2){blocked=true;break;}
    }
    if(!blocked){solidAngle+=cosine*2*Math.PI*(hot.radiusKm/distance)**2/32;unoccluded++;}
  }
  const peakRadiance=5.670374419e-8*3000**4/Math.PI,referenceFluxWm2=1e-9;
  const color=hot.radianceRGB.map(x=>1-Math.exp(-3*x*solidAngle*peakRadiance/referenceFluxWm2));
  return {solidAngleSteradians:solidAngle,fluxWm2:solidAngle*5.670374419e-8*hot.temperatureK**4/Math.PI,
    color,unoccludedSamples:unoccluded,referenceFluxWm2,physicalRadiusKm:hot.radiusKm,opticalAnnotation:true};
}

// Pure preparation is exported for numeric verification without a WebGL context.
function buildDebrisRenderFrame(snapshot,view,trailState){
  if(!Number.isFinite(snapshot?.timeSeconds)||!Array.isArray(snapshot.bodies))throw new Error('Debris rendering requires a finite physical clock and body snapshot.');
  if(!(view?.unitsPerKm>0)||!debrisRenderFinite3(view.renderOrigin)||view.viewProj?.length!==16||!Array.from(view.viewProj).every(Number.isFinite)||!(view.viewportWidth>0)||!(view.viewportHeight>0))throw new Error('Debris renderer view is incomplete.');
  const time=snapshot.timeSeconds,meshes=[],markers=[],events=[],trails=[],thermal=[],opticalPoints=[],seen=new Set();
  const ratio=Number.isFinite(view.pixelRatio)&&view.pixelRatio>0?view.pixelRatio:1;
  const sun=snapshot.bodies.find(b=>(b.id==='sun'||b.sourceIds?.includes('sun'))&&b.kind==='star'&&debrisRenderFinite3(b.positionKm));
  let omittedBodies=0,opticalSource=null;
  for(const body of snapshot.bodies){
    if(!debrisRenderValidBody(body)||(!debrisRenderResolved(body)&&!snapshot.showNaturalTrails)||seen.has(body.id))continue;
    seen.add(body.id);if(seen.size>DEBRIS_RENDER_LIMITS.bodies){omittedBodies++;continue;}
    if(debrisRenderResolved(body)){
      const projected=debrisRenderProjection(body.positionKm,body.radiusKm,view),hash=debrisRenderHash(body.id);
      const rotation=debrisRenderFinite3(body.rotationRadians)?Array.from(body.rotationRadians):[(hash&1023)/1023*6.28,((hash>>>10)&1023)/1023*6.28,((hash>>>20)&1023)/1023*6.28];
      const color=debrisRenderFinite3(body.color)?body.color.map(v=>debrisRenderClamp(v,0,1)):body.isRemnant?[.29,.24,.20]:[.31,.28,.24];
      const heat=Number.isFinite(body.heat)?debrisRenderClamp(body.heat,0,1):0;
      const lightDirection=sun?debrisRenderUnit(body.positionKm.map((x,i)=>sun.positionKm[i]-x)):[0,1,0];
      meshes.push({id:body.id,position:projected.local,radius:body.radiusKm*view.unitsPerKm,radiusKm:body.radiusKm,color,heat,rotation,roughness:body.isRemnant?.012:.085,lightDirection,lightStrength:sun?1:0});
      if(projected.visible&&projected.radiusPx*2<3*ratio)markers.push({id:body.id,clip:projected.clip,radiusPx:(body.isRemnant?3:2)*ratio,color:body.isRemnant?[1,.74,.43,.94]:[.94,.76,.52,.87],kind:0,phase:0,annotation:true});
    }
    const trail=trailState?.bodies.get(body.id);
    if(trail&&trail.count>1){
      for(let j=1;j<trail.count;j++){
        const ia=(trail.start+j-1)%trailState.maxPoints,ib=(trail.start+j)%trailState.maxPoints;
        if(trail.times[ib]>time||trail.times[ia]>=trail.times[ib])continue;
        const a=debrisRenderLocal(Array.from(trail.positions.subarray(ia*3,ia*3+3)),view),b=debrisRenderLocal(Array.from(trail.positions.subarray(ib*3,ib*3+3)),view);
        const opacity=.05+.25*j/trail.count;
        trails.push({a,b,color:!debrisRenderResolved(body)?[.35,.78,.91]:body.isRemnant?[.98,.58,.29]:[.66,.51,.34],alpha:opacity,id:body.id,fromTimeSeconds:trail.times[ia],toTimeSeconds:trail.times[ib]});
      }
    }
  }
  const eventSeen=new Set();
  const activeEvents=(snapshot.events||[]).filter(e=>Number.isFinite(e?.timeSeconds)&&e.timeSeconds<=time&&debrisRenderFinite3(e.positionKm)).sort((a,b)=>b.timeSeconds-a.timeSeconds);
  for(const event of activeEvents){
    const key=String(event.id??`${event.timeSeconds}:${(event.ids||[]).join(':')}`);if(eventSeen.has(key))continue;eventSeen.add(key);
    const requested=event.markerDurationSeconds??snapshot.eventMarkerDurationSeconds??21600;
    const duration=Number.isFinite(requested)?Math.max(.001,requested):21600,age=(time-event.timeSeconds)/duration;
    if(age>=1)continue;
    const projected=debrisRenderProjection(event.positionKm,0,view);if(!projected.visible)continue;
    // Fixed, subdued location annotation. Never an expanding energy/blast ring.
    events.push({id:key,clip:projected.clip,radiusPx:6*ratio,
      color:[.64,.76,.81,.7*(1-age)],kind:1,phase:age,annotation:true});
    if(events.length>=DEBRIS_RENDER_LIMITS.events)break;
  }
  const hot=snapshot.thermal;
  if(hot?.available&&hot.emitting&&debrisRenderFinite3(hot.positionKm)&&debrisRenderFinite3(hot.normal)&&hot.radiusKm>0&&Number.isFinite(hot.radiusKm)&&debrisRenderFinite3(hot.color)){
    const projected=debrisRenderProjection(hot.positionKm,hot.radiusKm,view);
    thermal.push({position:projected.local,radius:hot.radiusKm*view.unitsPerKm,radiusKm:hot.radiusKm,
      normal:debrisRenderUnit(hot.normal),color:hot.color.slice(),radiusPx:projected.radiusPx,temperatureK:hot.temperatureK,unresolved:projected.radiusPx<ratio});
    if(projected.visible&&projected.radiusPx<ratio){
      const optical=debrisThermalOpticalPoint(hot,snapshot.bodies,view);opticalSource=optical;
      if(optical&&Math.max(...optical.color)>1e-4)opticalPoints.push({...optical,clip:projected.clip,radiusPx:3*ratio,kind:2,phase:0});
    }
  }
  return {timeSeconds:time,meshes,markers,events,trails,thermal,opticalPoints,opticalSource,omittedBodies,illumination:sun?'Sun survivor position':'Ambient only: Sun absent',legend:'Diamonds and fixed crosshairs are annotations. The estimated Earth thermal hemisphere uses physical size, simulation time and depth occlusion; unresolved emission uses an occlusion-tested optical point with inverse-square dimming and fixed illustrative exposure. No expanding blast ring in space.'};
}

function createDebrisRenderer(gl,options={}){
  const programs=[],buffers=[],vaos=[],state=createDebrisTrailState(options),header='#version 300 es\nprecision highp float;\n';
  let disposed=false,lastFrame=null;
  const program=(vs,fs)=>{const p=gl.createProgram();programs.push(p);for(const [type,text]of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(type);gl.shaderSource(s,text);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const why=gl.getShaderInfoLog(s);gl.deleteShader(s);throw new Error('Debris shader: '+why);}gl.attachShader(p,s);gl.deleteShader(s);}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error('Debris shader link: '+gl.getProgramInfoLog(p));return p;};
  const locations=(p,names)=>Object.fromEntries(names.map(n=>[n,gl.getUniformLocation(p,n)]));
  const meshProgram=program(header+`
    layout(location=0) in vec3 aVertex;layout(location=1) in vec3 aNormal;
    layout(location=2) in vec3 aPosition;layout(location=3) in float aRadius;
    layout(location=4) in vec4 aColorHeat;layout(location=5) in vec3 aRotation;
    layout(location=6) in float aRoughness;layout(location=7) in vec4 aLight;
    uniform mat4 uViewProj;out vec3 vNormal;out vec4 vLight;out vec4 vColorHeat;
    void main(){vec3 c=cos(aRotation),s=sin(aRotation);
      mat3 rx=mat3(1,0,0,0,c.x,s.x,0,-s.x,c.x),ry=mat3(c.y,0,-s.y,0,1,0,s.y,0,c.y),rz=mat3(c.z,s.z,0,-s.z,c.z,0,0,0,1),r=rz*ry*rx;
      float rough=1.0-aRoughness*(.5+.5*sin(dot(aVertex,vec3(19.1,23.7,31.3))));
      vNormal=r*aNormal;vLight=aLight;vColorHeat=aColorHeat;
      gl_Position=uViewProj*vec4(aPosition+r*aVertex*(aRadius*rough),1.0);}`,
    header+`in vec3 vNormal;in vec4 vLight;in vec4 vColorHeat;out vec4 fragColor;
    void main(){float light=.075+.925*max(0.0,dot(normalize(vNormal),normalize(vLight.xyz)))*vLight.w;
      vec3 color=vColorHeat.rgb*light+vec3(.9,.18,.018)*vColorHeat.a;
      fragColor=vec4(min(color,vec3(1.0)),1.0);}`);
  const meshU=locations(meshProgram,['uViewProj']);
  const trailProgram=program(header+`layout(location=0) in vec3 aPosition;layout(location=1) in vec4 aColor;uniform mat4 uViewProj;out vec4 vColor;void main(){vColor=aColor;gl_Position=uViewProj*vec4(aPosition,1);}`,
    header+`in vec4 vColor;out vec4 fragColor;void main(){fragColor=vColor;}`);
  const trailU=locations(trailProgram,['uViewProj']);
  const markerProgram=program(header+`
    layout(location=0) in vec4 aClip;layout(location=1) in float aRadiusPx;
    layout(location=2) in vec4 aColor;layout(location=3) in vec2 aKindPhase;
    uniform vec2 uViewport;out vec2 vUv;out vec4 vColor;flat out int vKind;out float vPhase;
    void main(){vec2 q=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.0-1.0;
      vUv=q;vColor=aColor;vKind=int(aKindPhase.x+.5);vPhase=aKindPhase.y;
      gl_Position=aClip;gl_Position.xy+=q*aRadiusPx*2.0/uViewport*aClip.w;}`,
    header+`in vec2 vUv;in vec4 vColor;flat in int vKind;in float vPhase;out vec4 fragColor;
    void main(){float alpha;
      if(vKind==0){float d=abs(vUv.x)+abs(vUv.y);alpha=1.0-smoothstep(.6,1.0,d);}
      else if(vKind==2){float r=length(vUv);alpha=exp(-r*r*6.0)*(1.0-smoothstep(.8,1.0,r));}
      else{float r=length(vUv);float cross=1.0-smoothstep(.08,.22,min(abs(vUv.x),abs(vUv.y)));
        alpha=cross*smoothstep(.25,.4,r)*(1.0-smoothstep(.75,1.0,r));}
      if(alpha<.005)discard;fragColor=vec4(vColor.rgb,vColor.a*alpha);}`);
  const thermalProgram=program(header+`
    layout(location=0) in vec3 aVertex;uniform mat4 uViewProj;uniform vec3 uCentre;uniform float uRadius;out vec3 vOffset;
    void main(){vOffset=aVertex;gl_Position=uViewProj*vec4(uCentre+aVertex*uRadius,1.0);}`,
    header+`in vec3 vOffset;uniform vec3 uNormal;uniform vec3 uColor;out vec4 fragColor;
    void main(){if(dot(vOffset,uNormal)<0.0)discard;fragColor=vec4(uColor,1.0);}`);
  const thermalU=locations(thermalProgram,['uViewProj','uCentre','uRadius','uNormal','uColor']);
  const markerU=locations(markerProgram,['uViewport']);
  const buffer=(data,usage)=>{const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,usage);return b;};
  const vao=()=>{const v=gl.createVertexArray();vaos.push(v);gl.bindVertexArray(v);return v;};
  const attr=(loc,size,stride,offset,divisor=0)=>{gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,stride*4,offset*4);gl.vertexAttribDivisor(loc,divisor);};
  const geometry=[],point=(lat,lon)=>[Math.sin(lat)*Math.cos(lon),Math.cos(lat),Math.sin(lat)*Math.sin(lon)];
  const triangle=(a,b,c)=>{const d=b.map((x,i)=>x-a[i]),e=c.map((x,i)=>x-a[i]);let n=debrisRenderUnit([d[1]*e[2]-d[2]*e[1],d[2]*e[0]-d[0]*e[2],d[0]*e[1]-d[1]*e[0]]);if(n.reduce((s,x,i)=>s+x*a[i],0)<0)n=n.map(x=>-x);for(const p of [a,b,c])geometry.push(...p,...n);};
  for(let y=0;y<12;y++)for(let x=0;x<18;x++){const a=point(y*Math.PI/12,x*Math.PI/9),b=point((y+1)*Math.PI/12,x*Math.PI/9),c=point(y*Math.PI/12,(x+1)*Math.PI/9),d=point((y+1)*Math.PI/12,(x+1)*Math.PI/9);if(y>0)triangle(a,b,c);if(y<11)triangle(c,b,d);}
  const meshVao=vao();buffer(new Float32Array(geometry),gl.STATIC_DRAW);attr(0,3,6,0);attr(1,3,6,3);
  const meshData=new Float32Array(64*16),meshBuffer=buffer(meshData,gl.DYNAMIC_DRAW);attr(2,3,16,0,1);attr(3,1,16,3,1);attr(4,4,16,4,1);attr(5,3,16,8,1);attr(6,1,16,11,1);attr(7,4,16,12,1);
  const trailVao=vao(),trailData=new Float32Array(64*255*2*7),trailBuffer=buffer(trailData,gl.DYNAMIC_DRAW);attr(0,3,7,0);attr(1,4,7,3);
  const markerVao=vao(),markerData=new Float32Array(81*11),markerBuffer=buffer(markerData,gl.DYNAMIC_DRAW);attr(0,4,11,0,1);attr(1,1,11,4,1);attr(2,4,11,5,1);attr(3,2,11,9,1);
  gl.bindVertexArray(null);
  const draw=(snapshot,view)=>{
    if(disposed)throw new Error('Debris renderer has been disposed.');
    recordDebrisTrails(state,snapshot);const frame=buildDebrisRenderFrame(snapshot,view,state);lastFrame=frame;
    // The atlas owns render state and establishes it between passes. Querying
    // WebGL state here synchronizes the GPU queue and stalls the impact handoff.
    const old=options.managedState?{program:null,vao:null,buffer:null,depthMask:true,blend:false,depth:true,cull:false,
      srcRGB:gl.SRC_ALPHA,dstRGB:gl.ONE_MINUS_SRC_ALPHA,srcAlpha:gl.SRC_ALPHA,dstAlpha:gl.ONE_MINUS_SRC_ALPHA,eqRGB:gl.FUNC_ADD,eqAlpha:gl.FUNC_ADD}:{program:gl.getParameter(gl.CURRENT_PROGRAM),vao:gl.getParameter(gl.VERTEX_ARRAY_BINDING),buffer:gl.getParameter(gl.ARRAY_BUFFER_BINDING),depthMask:gl.getParameter(gl.DEPTH_WRITEMASK),
      blend:gl.isEnabled(gl.BLEND),depth:gl.isEnabled(gl.DEPTH_TEST),cull:gl.isEnabled(gl.CULL_FACE),srcRGB:gl.getParameter(gl.BLEND_SRC_RGB),dstRGB:gl.getParameter(gl.BLEND_DST_RGB),srcAlpha:gl.getParameter(gl.BLEND_SRC_ALPHA),dstAlpha:gl.getParameter(gl.BLEND_DST_ALPHA),eqRGB:gl.getParameter(gl.BLEND_EQUATION_RGB),eqAlpha:gl.getParameter(gl.BLEND_EQUATION_ALPHA)};
    try{
      gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.depthMask(true);
      if(frame.meshes.length){let i=0;for(const p of frame.meshes){meshData.set([...p.position,p.radius,...p.color,p.heat,...p.rotation,p.roughness,...p.lightDirection,p.lightStrength],i*16);i++;}
        gl.useProgram(meshProgram);gl.uniformMatrix4fv(meshU.uViewProj,false,view.viewProj);gl.bindVertexArray(meshVao);gl.bindBuffer(gl.ARRAY_BUFFER,meshBuffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,meshData.subarray(0,i*16));gl.drawArraysInstanced(gl.TRIANGLES,0,geometry.length/6,i);}
      // Actual spherical geometry, outward hemisphere only; the planet and all
      // other bodies occlude this emission through the existing depth buffer.
      for(const p of frame.thermal.filter(p=>!p.unresolved)){
        gl.useProgram(thermalProgram);gl.bindVertexArray(meshVao);gl.uniformMatrix4fv(thermalU.uViewProj,false,view.viewProj);
        gl.uniform3fv(thermalU.uCentre,p.position);gl.uniform1f(thermalU.uRadius,p.radius);
        gl.uniform3fv(thermalU.uNormal,p.normal);gl.uniform3fv(thermalU.uColor,p.color);
        gl.drawArrays(gl.TRIANGLES,0,geometry.length/6);
      }
      gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
      if(frame.trails.length){let i=0;for(const p of frame.trails)for(const xyz of [p.a,p.b]){trailData.set([...xyz,...p.color,p.alpha],i*7);i++;}
        gl.useProgram(trailProgram);gl.uniformMatrix4fv(trailU.uViewProj,false,view.viewProj);gl.bindVertexArray(trailVao);gl.bindBuffer(gl.ARRAY_BUFFER,trailBuffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,trailData.subarray(0,i*7));gl.drawArrays(gl.LINES,0,i);}
      for(const group of [[...frame.markers,...frame.events],frame.opticalPoints]){
        if(!group.length)continue;
        gl.disable(gl.DEPTH_TEST);gl.blendFunc(gl.SRC_ALPHA,group===frame.opticalPoints?gl.ONE:gl.ONE_MINUS_SRC_ALPHA);
        let i=0;for(const p of group){markerData.set([...p.clip,p.radiusPx,...p.color,...(p.opticalAnnotation?[1]:[]),p.kind,p.phase],i*11);i++;}
        gl.useProgram(markerProgram);gl.uniform2f(markerU.uViewport,view.viewportWidth,view.viewportHeight);gl.bindVertexArray(markerVao);gl.bindBuffer(gl.ARRAY_BUFFER,markerBuffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,markerData.subarray(0,i*11));gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,i);
      }
    }finally{
      gl.depthMask(old.depthMask);for(const [flag,on]of [[gl.BLEND,old.blend],[gl.DEPTH_TEST,old.depth],[gl.CULL_FACE,old.cull]]){if(on)gl.enable(flag);else gl.disable(flag);}
      gl.blendFuncSeparate(old.srcRGB,old.dstRGB,old.srcAlpha,old.dstAlpha);gl.blendEquationSeparate(old.eqRGB,old.eqAlpha);gl.useProgram(old.program);gl.bindVertexArray(old.vao);gl.bindBuffer(gl.ARRAY_BUFFER,old.buffer);
    }
    return frame;
  };
  return {draw,resetTrails(){resetDebrisTrails(state);},recordSnapshot(snapshot){recordDebrisTrails(state,snapshot);},
    diagnostics(){return {...debrisTrailDiagnostics(state),meshCount:lastFrame?.meshes.length||0,markerCount:lastFrame?.markers.length||0,eventCount:lastFrame?.events.length||0,thermalCount:lastFrame?.thermal.length||0,thermalRadiusKm:lastFrame?.thermal[0]?.radiusKm||0,thermalRadiusPx:lastFrame?.thermal[0]?.radiusPx||0,thermalDepthTested:true,screenEnergyGlow:false,opticalPointCount:lastFrame?.opticalPoints.length||0,opticalFluxWm2:lastFrame?.opticalPoints[0]?.fluxWm2||0,opticalPointRadiusPx:lastFrame?.opticalPoints[0]?.radiusPx||0,thermalOccluded:lastFrame?.opticalSource?.unoccludedSamples===0,limits:DEBRIS_RENDER_LIMITS};},
    dispose(){if(disposed)return;disposed=true;for(const b of buffers)gl.deleteBuffer(b);for(const v of vaos)gl.deleteVertexArray(v);for(const p of programs)gl.deleteProgram(p);resetDebrisTrails(state);},limits:DEBRIS_RENDER_LIMITS};
}
if(typeof module!=='undefined'&&module.exports)module.exports={DEBRIS_RENDER_LIMITS,createImpactThermalModel,sampleImpactThermal,debrisThermalOpticalPoint,createDebrisTrailState,recordDebrisTrails,resetDebrisTrails,debrisTrailDiagnostics,debrisRenderProjection,buildDebrisRenderFrame,createDebrisRenderer};
