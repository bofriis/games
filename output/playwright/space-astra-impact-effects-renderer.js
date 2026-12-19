/* Deterministic educational aftermath illustration. Contact must be verified by
 * the physical solver before construction. This does not continue the N-body
 * solution or solve hydrodynamics. All geometry uses physical kilometres.
 * createImpactEffect(model, {confirmed:true,targetPositionKm,visitorPositionKm,seed?})
 * sampleImpactEffect(effect, physicalSeconds) is pause/scrub/replay independent.
 * createImpactEffectsRenderer(gl).draw(sample, {viewProj,renderOrigin,unitsPerKm,
 *   cameraRight,cameraUp,cameraEye}) draws after opaque bodies/rings. cameraEye
 * and renderOrigin use renderer units; right/up are world unit directions.
 */
const IMPACT_FX_LIMIT=224;
function impactFxClamp(x,a,b){return Math.max(a,Math.min(b,x));}
function impactFxLength(p){return Math.hypot(p[0],p[1],p[2]);}
function impactFxUnit(p,fallback=[0,1,0]){const d=impactFxLength(p);return d>1e-12?p.map(x=>x/d):fallback.slice();}
function impactFxCross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function impactFxAdd(a,b,scale=1){return a.map((x,i)=>x+b[i]*scale);}
function impactFxSmooth(a,b,t){const u=impactFxClamp((t-a)/(b-a),0,1);return u*u*(3-2*u);}
function impactFxHash(text){let h=2166136261;for(const char of String(text)){h^=char.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;}
function impactFxRandom(seed){let x=seed>>>0||1;return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};}

function createImpactEffect(model,contact) {
  if(contact?.confirmed!==true)throw new Error('Impact visuals require confirmed physical contact.');
  const target=model?.bodies?.target,visitor=model?.bodies?.visitor,animation=model?.animation;
  if(!target||!visitor||!animation||!(target.radiusKm>0)||!(visitor.radiusKm>0))throw new Error('Impact body/model data are missing.');
  const finite3=p=>p?.length===3&&p.every(Number.isFinite);
  if(!finite3(contact.targetPositionKm)||!finite3(contact.visitorPositionKm))throw new Error('Impact contact positions must be finite kilometres.');
  const originKm=contact.targetPositionKm.slice(),normal=impactFxUnit(contact.visitorPositionKm.map((x,i)=>x-originKm[i]));
  const tangent=impactFxUnit(impactFxCross(normal,Math.abs(normal[1])<.9?[0,1,0]:[1,0,0])),bitangent=impactFxCross(normal,tangent);
  const seed=Number.isInteger(contact.seed)?contact.seed>>>0:impactFxHash(`${target.id}:${visitor.id}:${originKm.join(',')}`),random=impactFxRandom(seed);
  const durationSeconds=Number.isFinite(animation.maxAftermathSeconds)&&animation.maxAftermathSeconds>0?animation.maxAftermathSeconds:1800;
  const mode=animation.mode,radius=target.radiusKm,craterRadius=model.crater?.available?model.crater.radiusKm:0;
  const gravity=6.6743e-20*(target.massKg||0)/(radius*radius);
  const speed=Number.isFinite(animation.ejectaSpeedKmS)?Math.max(0,animation.ejectaSpeedKmS):0;
  const localCrossing=2*Math.min(radius,visitor.radiusKm)/Math.max(.001,model.geometry?.relativeSpeedKmS||1);
  const flashSeconds=Math.max(.01,Math.min(durationSeconds,animation.flashSeconds||durationSeconds*.025,
    mode==='engulfment'||mode==='gas-impact'?Math.max(.1,localCrossing):Infinity));
  const flashRadiusKm=Math.max(Math.min(visitor.radiusKm,radius)*.4,craterRadius*.7,radius*.001);
  const particleCount=mode==='disruption'?144:mode==='engulfment'?112:mode==='contact-flash'?48:176;
  const particles=Array.from({length:particleCount},(_,i)=>({azimuth:random()*Math.PI*2,elevation:.35+random()*1.0,speed:.2+random()*.8,
    delay:random()*.45*flashSeconds,size:.2+random()*.8,life:.35+random()*.65,dust:i%3===0,phase:random()*Math.PI*2}));
  const fragmentCount=mode==='disruption'?2*Math.floor(impactFxClamp(Math.round(animation.fragmentCount||32),0,64)/2):0;
  const ejectaFraction=Math.max(0,animation.ejectedMassKg||0)/(target.massKg+visitor.massKg),combinedVolume=radius**3+visitor.radiusKm**3;
  const fragmentRadiusKm=fragmentCount?Math.cbrt(combinedVolume*ejectaFraction/fragmentCount):0,fragments=[];
  for(let i=0;i<fragmentCount/2;i++) {
    const y=random()*2-1,azimuth=random()*Math.PI*2,ring=Math.sqrt(1-y*y),direction=[ring*Math.cos(azimuth),y,ring*Math.sin(azimuth)];
    const shape=[.7+random()*.6,.7+random()*.6,.7+random()*.6],shapeScale=Math.cbrt(shape[0]*shape[1]*shape[2]);
    const fragment={radial:.4+random()*.5,speed:.35+random()*.65,spin:[(random()-.5)*.016,(random()-.5)*.016,(random()-.5)*.016],shape:shape.map(x=>x/shapeScale),phase:random()*Math.PI*2};
    fragments.push({...fragment,direction},{...fragment,direction:direction.map(x=>-x)});
  }
  return {model,originKm,visitorPositionKm:contact.visitorPositionKm.slice(),normal,tangent,bitangent,seed,mode,radiusKm:radius,
    durationSeconds,wallDurationSeconds:animation.durationSeconds||20,flashSeconds,flashRadiusKm,craterRadiusKm:Math.max(0,craterRadius||0),gravityKmS2:gravity,ejectaSpeedKmS:speed,fragmentRadiusKm,
    particles,fragments,metadata:{illustrative:true,hydrodynamics:false,particleLimit:IMPACT_FX_LIMIT,ballistics:'local constant-gravity ejecta; expanding debris is illustrative',physicalClockUnits:'seconds'}};
}

// Nonlinear, monotone time compression preserves the brief flash while showing
// the much longer aftermath. This mapping never changes the physical geometry.
function impactEffectSecondsAtProgress(effect,progress) {
  const scale=Math.max(.01,effect.flashSeconds),p=impactFxClamp(progress,0,1);
  return scale*Math.expm1(p*Math.log1p(effect.durationSeconds/scale));
}
function impactEffectProgressAtSeconds(effect,seconds) {
  const scale=Math.max(.01,effect.flashSeconds);
  return Math.log1p(impactFxClamp(seconds,0,effect.durationSeconds)/scale)/Math.log1p(effect.durationSeconds/scale);
}

function sampleImpactEffect(effect,elapsedSeconds) {
  const t=impactFxClamp(Number.isFinite(elapsedSeconds)?elapsedSeconds:0,0,effect.durationSeconds),a=effect.model.animation;
  const R=effect.radiusKm,n=effect.normal,mode=effect.mode,duration=effect.durationSeconds;
  const stellar=mode==='engulfment',disruptive=mode==='disruption',surface=mode==='surface-impact'||mode==='giant-impact';
  const breakup=Math.min(duration*.15,Math.max(.1,Math.min(effect.flashSeconds*.7,2*R/Math.max(1,effect.model.geometry?.relativeSpeedKmS||1))));
  const hideTarget=Boolean(a.removeTarget)&&t>=breakup,hideVisitor=Boolean(a.removeVisitor)&&t>0;
  const surfacePoint=n.map(x=>x*R),particles=[],fragments=[];
  const pairCentre=(effect.model.geometry?.centerOfMassOffsetKm||[0,0,0]).map((x,i)=>x+(effect.model.geometry?.centerOfMassVelocityOffsetKmS?.[i]||0)*t);
  const flash=(1-Math.exp(-t/Math.max(.001,effect.flashSeconds*.10)))*Math.exp(-t/effect.flashSeconds);
  const heat=Math.exp(-t/Math.max(1,duration*.65));
  const scarAngle=surface?Math.asin(impactFxClamp(effect.craterRadiusKm/R,0,.9)):0;
  const shockSpeed=Math.max(0,a.shockSpeedKmS||0),shockAngle=Math.min(Math.PI*.96,shockSpeed*t/R);
  const shockAlpha=surface?(1-Math.exp(-t/Math.max(.1,effect.flashSeconds*.3)))*Math.exp(-t/Math.max(1,duration*.2))*.55:0;
  const glowRadius=disruptive?R*(.55+.75*impactFxSmooth(0,effect.flashSeconds,t)):effect.flashRadiusKm*(.5+2.8*impactFxSmooth(0,effect.flashSeconds*2,t));
  if(flash>.002)particles.push({positionKm:impactFxAdd(surfacePoint,n,Math.max(R*.006,effect.flashRadiusKm*.15)),radiusKm:glowRadius,color:[1,.72,.30],alpha:Math.min(.7,flash*.95),kind:0});
  const speed=effect.ejectaSpeedKmS,plumeScale=Math.max(effect.craterRadiusKm,Math.min(R*.2,effect.flashRadiusKm));
  for(const p of effect.particles) {
    const age=t-p.delay;if(age<=0)continue;
    const tangent=effect.tangent.map((v,k)=>v*Math.cos(p.azimuth)+effect.bitangent[k]*Math.sin(p.azimuth));
    let position,alpha,radius;
    if(disruptive) {
      const travel=Math.max(0,t-breakup),z=Math.cos(p.elevation*2),rr=Math.sqrt(Math.max(0,1-z*z));
      const direction=impactFxUnit(n.map((v,k)=>v*z+tangent[k]*rr));
      position=impactFxAdd(pairCentre,direction,R*(.45+.45*p.size)+Math.max(a.fragmentSpeedKmS||0,speed)*p.speed*travel);
      alpha=(1-impactFxSmooth(duration*.35,duration,age))*(p.dust?.18:.75)*impactFxSmooth(breakup*.2,breakup,age);
      radius=R*(p.dust?.13:.007)*p.size+(p.dust?Math.max(0,travel)*speed*.025:0);
    } else if(stellar) {
      const flow=Math.min(Math.max(effect.model.geometry?.relativeSpeedKmS||speed,1),3000),travel=flow*age;
      const targetAccretes=['star','compact'].includes(effect.model.bodies.target.kind),flowSign=targetAccretes?-1:1;
      const interactionRadius=Math.min(R,effect.model.bodies.visitor.radiusKm);
      // Matter flows into whichever participant is the preserved accretor.
      // Depth testing engulfs it naturally; the star never splits into rocks.
      position=impactFxAdd(surfacePoint,n,flowSign*travel*.45);
      position=impactFxAdd(position,tangent,interactionRadius*.35*Math.sin(p.phase)+travel*.035);
      const visibleLife=Math.min(duration*.85,4*interactionRadius/flow);
      alpha=(1-impactFxSmooth(visibleLife*.25,visibleLife,age))*(p.dust?.18:.55);
      radius=interactionRadius*(p.dust?.23:.025)*p.size;
    } else {
      const launchSpeed=speed*p.speed*(p.dust?.25:1),vertical=launchSpeed*Math.sin(p.elevation),horizontal=launchSpeed*Math.cos(p.elevation);
      const gravity=effect.gravityKmS2*(p.dust?.035:1),height=vertical*age-.5*gravity*age*age;
      if(height<0)continue;
      position=impactFxAdd(surfacePoint,n,height+R*.0004);position=impactFxAdd(position,tangent,horizontal*age);
      const life=Math.min(duration*p.life,gravity>0?2*vertical/gravity:duration),fade=1-impactFxSmooth(life*.5,life,age);
      alpha=fade*(p.dust?.15:.8)*impactFxSmooth(0,Math.max(.01,effect.flashSeconds*.15),age);
      radius=p.dust?plumeScale*(.08+p.size*.1)+launchSpeed*age*.04:Math.max(plumeScale*.007*p.size,R*.00008);
    }
    if(alpha>.003&&radius>0)particles.push({positionKm:position,radiusKm:radius,color:p.dust?[.42,.32,.24]:[1,.48+.23*p.size,.10],alpha,kind:p.dust?1:2});
  }
  if(disruptive&&hideTarget) {
    const travel=Math.max(0,t-breakup),fragmentSpeed=Math.max(0,a.fragmentSpeedKmS||0);
    const centre=pairCentre;
    const remnantRadius=Number.isFinite(a.remnantRadiusKm)?a.remnantRadiusKm:R*Math.cbrt(Math.max(0,a.remnantMassKg||0)/Math.max(1,effect.model.bodies.target.massKg));
    if(remnantRadius>0)fragments.push({positionKm:centre,radiusKm:remnantRadius,color:[.23,.12,.075],heat:heat*.8,rotation:[t*.0002,t*.00015,0],shape:[1,.98,1.02],remnant:true});
    for(const f of effect.fragments)fragments.push({positionKm:impactFxAdd(centre,f.direction,R*f.radial+fragmentSpeed*f.speed*travel),radiusKm:effect.fragmentRadiusKm,
      color:[.18,.12,.08],heat:heat*.65,rotation:f.spin.map(v=>v*t+f.phase),shape:f.shape,remnant:false});
  }
  let extentRadiusKm=R;
  for(const item of [...particles,...fragments])extentRadiusKm=Math.max(extentRadiusKm,impactFxLength(item.positionKm)+item.radiusKm);
  const phase=t===0?'contact':t<effect.flashSeconds?'flash':stellar?'engulfment':disruptive&&hideTarget?'debris':t<duration*.7?'ejecta':'cooling';
  return {originKm:effect.originKm,impactPointKm:impactFxAdd(effect.originKm,surfacePoint),elapsedSeconds:t,durationSeconds:duration,progress:t/duration,mode,phase,hideTarget,hideVisitor,
    extentRadiusKm,particles:particles.slice(0,IMPACT_FX_LIMIT),fragments,
    surface:{visible:!hideTarget&&mode!=='contact-flash'&&effect.model.bodies.target.kind==='rocky',radiusKm:R,normal:n,scarAngle,scarGrowth:impactFxSmooth(0,Math.max(.01,effect.flashSeconds*2),t),
      heat:surface?heat:impactFxSmooth(0,breakup,t)*.8,globalHeat:mode==='giant-impact'?impactFxSmooth(0,effect.flashSeconds*3,t)*heat*.3:!surface?impactFxSmooth(0,breakup,t)*.65:0,
      shockAngle,shockWidth:Math.max(.001,scarAngle*.06),shockAlpha},seed:effect.seed,metadata:effect.metadata};
}

function createImpactEffectsRenderer(gl,options={}) {
  const programs=[],buffers=[],vaos=[];
  const program=(vs,fs)=>{const p=gl.createProgram();for(const[type,text]of[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(type);gl.shaderSource(s,text);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));gl.attachShader(p,s);gl.deleteShader(s);}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));programs.push(p);return p;};
  const uniforms=(p,names)=>Object.fromEntries(names.map(name=>[name,gl.getUniformLocation(p,name)]));
  const header='#version 300 es\nprecision highp float;\n';
  const spriteProgram=program(header+`
    layout(location=0) in vec3 aPosition; layout(location=1) in float aRadius;
    layout(location=2) in vec4 aColor; layout(location=3) in float aKind;
    uniform mat4 uViewProj; uniform vec3 uRight; uniform vec3 uUp;
    out vec2 vUv; out vec4 vColor; flat out int vKind;
    void main(){vec2 q=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.0-1.0;
      vUv=q;vColor=aColor;vKind=int(aKind+.5);gl_Position=uViewProj*vec4(aPosition+aRadius*(uRight*q.x+uUp*q.y),1.0);}`,
    header+`in vec2 vUv;in vec4 vColor;flat in int vKind;out vec4 fragColor;
    void main(){float r=length(vUv);if(r>=1.0)discard;float alpha;
      if(vKind==0)alpha=exp(-r*r*5.5)*(1.0-smoothstep(.75,1.0,r));
      else if(vKind==1){float billow=.86+.14*sin(vUv.x*13.0+sin(vUv.y*9.0));alpha=pow(1.0-r*r,2.0)*billow;}
      else alpha=pow(1.0-r*r,2.5);
      fragColor=vec4(vColor.rgb,vColor.a*alpha);}`);
  const spriteU=uniforms(spriteProgram,['uViewProj','uRight','uUp']);
  const surfaceProgram=program(header+`layout(location=0)in vec3 aPosition;uniform mat4 uViewProj;uniform vec3 uCentre;uniform float uRadius;out vec3 vNormal;
    void main(){vNormal=aPosition;gl_Position=uViewProj*vec4(uCentre+aPosition*uRadius,1.0);}`,
    header+`in vec3 vNormal;uniform vec3 uNormal;uniform float uScar;uniform float uGrowth;uniform float uHeat;uniform float uGlobalHeat;uniform float uShock;uniform float uWidth;uniform float uShockAlpha;uniform float uThermalRadius;uniform float uThermalHeat;out vec4 fragColor;
    void main(){vec3 p=normalize(vNormal);float angle=acos(clamp(dot(p,uNormal),-1.0,1.0));
      float irregular=1.0+.055*sin(p.x*113.0+sin(p.z*67.0))+.025*sin(p.y*191.0);
      float edge=uScar*uGrowth*irregular;float scar=uScar>0.0?1.0-smoothstep(edge*.75,max(edge,0.000001),angle):0.0;
      float pixel=max(fwidth(angle),.00001);
      float rim=uScar>0.0?exp(-pow((angle-edge*.78)/max(uScar*.13,pixel),2.0))*uHeat*uGrowth:0.0;
      float shock=exp(-pow((angle-uShock)/max(uWidth,pixel*1.2),2.0))*uShockAlpha;
      float cracks=pow(max(0.0,sin(p.x*37.0+p.y*19.0)*sin(p.z*31.0-p.x*13.0)),8.0);
      vec3 color=mix(vec3(.035,.023,.018),vec3(1.0,.22,.025),clamp(rim+uGlobalHeat*(.35+cracks),0.0,1.0));
      color=mix(color,vec3(.9,.77,.57),clamp(shock,0.0,1.0));
      float thermal=(1.0-smoothstep(uThermalRadius*.35,max(.000001,uThermalRadius),angle))*uThermalHeat;
      color=mix(color,vec3(1.0,.24,.035),thermal);float alpha=max(scar*.82,max(rim*.85,shock));alpha=max(alpha,max(uGlobalHeat*.7,thermal*.48));
      if(alpha<.002)discard;fragColor=vec4(color,min(alpha,.9));}`);
  const surfaceU=uniforms(surfaceProgram,['uViewProj','uCentre','uRadius','uNormal','uScar','uGrowth','uHeat','uGlobalHeat','uShock','uWidth','uShockAlpha','uThermalRadius','uThermalHeat']);
  const fragmentProgram=program(header+`layout(location=0)in vec3 aVertex;layout(location=1)in vec3 aNormal;layout(location=2)in vec3 aPosition;layout(location=3)in float aRadius;layout(location=4)in vec4 aColorHeat;layout(location=5)in vec3 aRotation;layout(location=6)in vec3 aShape;uniform mat4 uViewProj;out vec3 vNormal;out vec4 vColorHeat;
    void main(){vec3 c=cos(aRotation),s=sin(aRotation);mat3 rx=mat3(1,0,0,0,c.x,s.x,0,-s.x,c.x);mat3 ry=mat3(c.y,0,-s.y,0,1,0,s.y,0,c.y);mat3 rz=mat3(c.z,s.z,0,-s.z,c.z,0,0,0,1);mat3 r=rz*ry*rx;
      vNormal=r*normalize(aNormal/aShape);vColorHeat=aColorHeat;gl_Position=uViewProj*vec4(aPosition+r*(aVertex*aShape)*aRadius,1.0);}`,
    header+`in vec3 vNormal;in vec4 vColorHeat;out vec4 fragColor;void main(){float light=.22+.78*max(0.0,dot(normalize(vNormal),normalize(vec3(.5,.7,1))));vec3 rock=vColorHeat.rgb*light;vec3 hot=vec3(1.0,.22,.025)*vColorHeat.a*(.25+.75*light);fragColor=vec4(min(rock+hot,vec3(1)),1);}`);
  const fragmentU=uniforms(fragmentProgram,['uViewProj']);
  const makeBuffer=(data,usage)=>{const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,usage);return b;};
  const makeVao=()=>{const v=gl.createVertexArray();vaos.push(v);gl.bindVertexArray(v);return v;};
  const attribute=(location,size,stride,offset,divisor=0)=>{gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,size,gl.FLOAT,false,stride*4,offset*4);gl.vertexAttribDivisor(location,divisor);};
  const spriteData=new Float32Array(IMPACT_FX_LIMIT*9),spriteVao=makeVao(),spriteBuffer=makeBuffer(spriteData,gl.DYNAMIC_DRAW);
  attribute(0,3,9,0,1);attribute(1,1,9,3,1);attribute(2,4,9,4,1);attribute(3,1,9,8,1);
  const surfaceVertices=[];const spherePoint=(lat,lon)=>[Math.sin(lat)*Math.cos(lon),Math.cos(lat),Math.sin(lat)*Math.sin(lon)];
  for(let y=0;y<64;y++)for(let x=0;x<128;x++){const a=spherePoint(y*Math.PI/64,x*Math.PI/64),b=spherePoint((y+1)*Math.PI/64,x*Math.PI/64),c=spherePoint(y*Math.PI/64,(x+1)*Math.PI/64),d=spherePoint((y+1)*Math.PI/64,(x+1)*Math.PI/64);surfaceVertices.push(...a,...b,...c,...c,...b,...d);}
  const surfaceVao=makeVao();makeBuffer(new Float32Array(surfaceVertices),gl.STATIC_DRAW);attribute(0,3,3,0);
  const fragmentVertices=[];
  const triangle=(a,b,c)=>{const normal=impactFxUnit(impactFxCross(b.map((x,i)=>x-a[i]),c.map((x,i)=>x-a[i])),impactFxUnit(a));if(normal.reduce((s,x,i)=>s+x*a[i],0)<0)for(let i=0;i<3;i++)normal[i]*=-1;for(const p of [a,b,c])fragmentVertices.push(...p,...normal);};
  for(let y=0;y<8;y++)for(let x=0;x<12;x++){const a=spherePoint(y*Math.PI/8,x*Math.PI/6),b=spherePoint((y+1)*Math.PI/8,x*Math.PI/6),c=spherePoint(y*Math.PI/8,(x+1)*Math.PI/6),d=spherePoint((y+1)*Math.PI/8,(x+1)*Math.PI/6);triangle(a,b,c);triangle(c,b,d);}
  const fragmentVao=makeVao();makeBuffer(new Float32Array(fragmentVertices),gl.STATIC_DRAW);attribute(0,3,6,0);attribute(1,3,6,3);
  const fragmentData=new Float32Array(65*14),fragmentBuffer=makeBuffer(fragmentData,gl.DYNAMIC_DRAW);attribute(2,3,14,0,1);attribute(3,1,14,3,1);attribute(4,4,14,4,1);attribute(5,3,14,8,1);attribute(6,3,14,11,1);
  gl.bindVertexArray(null);
  const draw=(sample,view)=>{
    if(!sample||!view?.viewProj)return;
    const scale=view.unitsPerKm,origin=sample.originKm.map((x,i)=>x*scale-view.renderOrigin[i]);
    const position=p=>p.map((x,i)=>origin[i]+x*scale),oldDepthMask=options.managedState?true:gl.getParameter(gl.DEPTH_WRITEMASK),oldBlend=options.managedState?false:gl.isEnabled(gl.BLEND),oldDepth=options.managedState?true:gl.isEnabled(gl.DEPTH_TEST),oldCull=options.managedState?false:gl.isEnabled(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.depthMask(true);
    if(sample.fragments.length){gl.useProgram(fragmentProgram);gl.uniformMatrix4fv(fragmentU.uViewProj,false,view.viewProj);gl.bindVertexArray(fragmentVao);let count=0;
      for(const p of sample.fragments.slice(0,65)){fragmentData.set([...position(p.positionKm),p.radiusKm*scale,...p.color,p.heat,...p.rotation,...p.shape],count*14);count++;}
      gl.bindBuffer(gl.ARRAY_BUFFER,fragmentBuffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,fragmentData.subarray(0,count*14));gl.drawArraysInstanced(gl.TRIANGLES,0,fragmentVertices.length/6,count);}
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
    const s=sample.surface;
    if(s.visible){gl.useProgram(surfaceProgram);gl.bindVertexArray(surfaceVao);gl.uniformMatrix4fv(surfaceU.uViewProj,false,view.viewProj);gl.uniform3fv(surfaceU.uCentre,origin);gl.uniform1f(surfaceU.uRadius,s.radiusKm*scale*1.0008);gl.uniform3fv(surfaceU.uNormal,s.normal);
      for(const[name,value]of[['uScar',s.scarAngle],['uGrowth',s.scarGrowth],['uHeat',s.heat],['uGlobalHeat',s.globalHeat],['uShock',s.shockAngle],['uWidth',s.shockWidth],['uShockAlpha',s.shockAlpha],['uThermalRadius',s.thermalRadius||0],['uThermalHeat',s.thermalHeat||0]])gl.uniform1f(surfaceU[name],value);gl.drawArrays(gl.TRIANGLES,0,surfaceVertices.length/3);}
    if(sample.particles.length){gl.useProgram(spriteProgram);gl.bindVertexArray(spriteVao);gl.uniformMatrix4fv(spriteU.uViewProj,false,view.viewProj);gl.uniform3fv(spriteU.uRight,view.cameraRight);gl.uniform3fv(spriteU.uUp,view.cameraUp);let count=0;
      const camera=view.cameraEye||[0,0,0],ordered=sample.particles.slice().sort((a,b)=>{const pa=position(a.positionKm),pb=position(b.positionKm);return pb.reduce((sum,x,i)=>sum+(x+view.renderOrigin[i]-camera[i])**2,0)-pa.reduce((sum,x,i)=>sum+(x+view.renderOrigin[i]-camera[i])**2,0);});
      for(const p of ordered.slice(0,IMPACT_FX_LIMIT)){spriteData.set([...position(p.positionKm),p.radiusKm*scale,...p.color,p.alpha,p.kind],count*9);count++;}gl.bindBuffer(gl.ARRAY_BUFFER,spriteBuffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,spriteData.subarray(0,count*9));gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);}
    gl.depthMask(oldDepthMask);if(!oldBlend)gl.disable(gl.BLEND);if(!oldDepth)gl.disable(gl.DEPTH_TEST);if(oldCull)gl.enable(gl.CULL_FACE);gl.bindVertexArray(null);
  };
  return {draw,dispose(){for(const b of buffers)gl.deleteBuffer(b);for(const v of vaos)gl.deleteVertexArray(v);for(const p of programs)gl.deleteProgram(p);},limits:{particles:IMPACT_FX_LIMIT,fragments:65}};
}
if(typeof module!=='undefined'&&module.exports)module.exports={createImpactEffect,sampleImpactEffect,impactEffectSecondsAtProgress,impactEffectProgressAtSeconds,createImpactEffectsRenderer};
