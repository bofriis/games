/* Readable impact-site view, sharing the simulation clock. This is an explicitly
 * magnified visualization of approximate crater/plume/thermal-exposure scales,
 * not additional gravitating matter or a radiation-hydrodynamics calculation.
 * Regional heat/airblast: https://www.lpi.usra.edu/science/kring/Chicxulub/regional-effects/
 * Crater/radiation: Collins et al. (2005), eqs21,32–35; airblast travel eq64.
 */
function impactPlaybackRate(seconds,mode='auto',pace=1,production=Infinity){
  const p=[.25,1,4].includes(pace)?pace:1,t=Math.max(0,seconds);
  // A physical-time ramp keeps the flash readable, then reveals excavation and
  // fallout. Pace multiplies the entire policy, including the compute allowance.
  const base=mode==='auto'?Math.min(7200,2+.7*t):Math.max(.01,Number(mode)||1);
  return Math.min(base,Number.isFinite(production)?Math.max(.04,production*.12):Infinity)*p;
}
function sampleImpactSurface(model,seconds,thermalModel){
  const t=Math.max(0,Number.isFinite(seconds)?seconds:0),r=model.bodies.target.radiusKm,g=Math.max(.001,model.gravity.surfaceAccelerationMS2);
  const crater=model.crater.available?model.crater.radiusKm:0;
  // Gravity timescale and t^0.4 growth are illustrative excavation choices,
  // not a hydrocode solution or a fit supplied by the cited crater diameter law.
  const formation=crater>0?2*Math.sqrt(crater*1000/g):Math.max(1,r/Math.max(1,model.geometry.relativeSpeedKmS));
  const growth=Math.min(1,(t/Math.max(.1,formation))**.4),flashSeconds=Math.max(.2,8*model.bodies.visitor.radiusKm/Math.max(1,model.geometry.relativeSpeedKmS));
  const thermal=sampleImpactThermal(thermalModel,t),hotRadius=thermal.available?thermal.radiusKm:Math.min(r,model.bodies.visitor.radiusKm*4);
  const horizon=thermal.available?r*Math.acos(r/(r+hotRadius)):0;
  return {timeSeconds:t,phase:t<flashSeconds*3?'Impact flash':model.animation.mode==='disruption'?'Expanding debris':crater===0?'Impact plume':t<formation?'Crater excavation':t<Math.max(formation*5,900)?'Ejecta & surface heating':'Cooling & fallout',
    flash:Math.exp(-t/flashSeconds),flashSeconds,craterRadiusKm:crater*growth,finalCraterRadiusKm:crater,formationSeconds:formation,
    plumeRadiusKm:Math.min(r*.3,Math.max(hotRadius,crater*growth*(1+Math.min(t/formation,4)*.45))),
    plumeOpacity:Math.exp(-t/Math.max(60,formation*8)),heatReachKm:horizon,thermalRadiatedJ:thermal.radiatedSoFarJ||0,
    // Eq64 uses 330m/s; this is an arrival-location guide, not a destructive-radius prediction.
    airblastRadiusKm:model.bodies.target.id==='earth'?Math.min(Math.PI*r,.33*t):0,
    meltBrightness:crater>0?(1-Math.exp(-t/Math.max(.1,flashSeconds)))*Math.exp(-t/Math.max(120,formation*20)):0,
    disrupted:model.animation.mode==='disruption',targetRadiusKm:r,thermalAvailable:thermal.available,illustrative:true};
}
function createImpactSurfaceRenderer(gl,options={}){
  const vs=`#version 300 es
  precision highp float;out vec2 vUv;void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));vUv=p;gl_Position=vec4(p*2.-1.,0,1);}`;
  const fs=`#version 300 es
  precision highp float;in vec2 vUv;out vec4 fragColor;
  uniform sampler2D uMap;uniform float uHasMap;uniform mat3 uBasis;uniform vec3 uBase;
  uniform vec4 uShape; // span, aspect, crater radius/R, hot radius/R
  uniform vec4 uTime; // physical seconds, flash, plume opacity, melt brightness
  uniform vec4 uHeat; // radius/R, log10 radiatedJ, airblast radius/R, originalR km
  uniform vec4 uState; // rocky, disrupted, formation seconds, number of resolved parcels
  uniform vec4 uPieces[24];uniform vec2 uMapTransform;
  float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
  float fbm(vec2 p){return .55*noise(p)+.28*noise(p*2.03)+.12*noise(p*4.13)+.05*noise(p*8.07);}
  void main(){
    vec2 q=(vUv-.5)*2.*vec2(uShape.y,1.)*uShape.x;
    float rho=length(q),rr=dot(q,q),t=uTime.x,angle=asin(min(.999999,rho));
    vec3 col=vec3(.008,.012,.023);float star=pow(hash(floor(vUv*vec2(900,600))),1600.);col+=star*.35;
    bool ground=rr<1.&&uState.y<.5;
    if(ground){
      vec3 n=vec3(q,sqrt(1.-rr)),local=normalize(uBasis*n);
      vec2 uv=vec2(fract((atan(local.z,local.x)/6.2831853+.5)*uMapTransform.x+uMapTransform.y),acos(clamp(local.y,-1.,1.))/3.14159265);
      vec3 tex=mix(uBase,texture(uMap,uv).rgb,uHasMap);
      float sun=.24+.76*max(0.,dot(n,normalize(vec3(-.6,.5,1.))));col=tex*sun;
      // Enhanced exposure overlay is limited by the fireball horizon. It grows
      // with emitting height and accumulated radiation, rather than igniting a
      // uniform planetary shell. It is not a prediction of burn temperatures.
      float heatMask=(1.-smoothstep(uHeat.x*.5,max(.00001,uHeat.x),angle));
      float km=max(uShape.w*uHeat.w,angle*uHeat.w),exposure=max(0.,uHeat.y-log(6.2831853*max(1.,km*km)*1.e12)/log(10.));
      float heat=heatMask*(1.-exp(-exposure*.32));
      float exposureTint=heat*(.5+.5*fbm(q*70.))*exp(-t/14400.);
      col=mix(col,vec3(.46,.21,.055)*(.7+.3*fbm(q*70.)),smoothstep(.015,.5,exposureTint)*.9);
      float c=max(uShape.z,.00001),irregular=1.+.10*(fbm(q*180.)-.5),d=angle/(c*irregular);
      float cavity=(1.-smoothstep(.72,1.,d))*step(.000001,uShape.z);
      float rim=exp(-pow((d-1.)/.13,2.))*step(.000001,uShape.z);
      vec3 melt=mix(vec3(.07,.018,.008),vec3(1.,.24,.025),uTime.w);
      float lava=.5+.5*fbm(q*900.+t*.001);col=mix(col,melt*(.32+.68*lava),cavity);
      float litRim=.35+.65*max(0.,dot(normalize(vec3(q/max(rho,.00001),.6)),normalize(vec3(-.6,.6,1.))));
      col=mix(col,vec3(.44,.32,.20)*litRim+vec3(.52,.09,.006)*uTime.w,rim*.9);
      float innerShadow=exp(-pow((d-.77)/.12,2.))*(.5+.5*q.y/max(rho,.00001));
      col*=1.-innerShadow*.75;
      float shock=exp(-pow((angle-uHeat.z)/max(.0015,uShape.z*.11),2.))*exp(-t/9000.)*step(.1,t);
      col=mix(col,vec3(.88,.77,.60),shock*.26*step(.1,uHeat.z*uHeat.w));
      float blanket=(1.-smoothstep(1.2,3.5,d))*smoothstep(1.,1.4,d)*(1.-exp(-t/max(1.,uState.z)));
      col=mix(col,vec3(.18,.12,.08),blanket*.5);
      col+=vec3(.12,.28,.45)*pow(1.-n.z,4.)*.3;
    }
    for(int j=0;j<24;j++){
      if(float(j)>=uState.w)break;
      vec4 piece=uPieces[j];float d=length(q-piece.xy),s=max(piece.z,.0004);
      float edge=1.-smoothstep(s*.65,s,d);
      col=mix(col,vec3(.29,.16,.07)+vec3(.71,.24,.025)*exp(-t/2400.),edge*piece.w);
      col+=vec3(1.,.23,.025)*exp(-d*d/(s*s*5.))*piece.w*.2*exp(-t/1400.);
    }
    // A clumpy ejecta curtain expands around the excavating cavity. Fine spray
    // is an illustrative unresolved component; it does not add collision mass.
    float pr=max(uShape.w,.00001),formation=max(1.,uState.z),age=t/formation;
    float az=atan(q.y,q.x),billow=fbm(vec2(az*5.,rho/max(pr,.001)*7.-age*.35));
    float curtainRadius=max(uShape.z*1.5,pr*(.8+.32*min(age,3.)));
    float curtain=exp(-pow((rho-curtainRadius*(.85+.3*billow))/max(.001,curtainRadius*.32),2.));
    float spray=curtain*smoothstep(.35,.68,fbm(q/max(pr,.001)*6.-age*.25))*min(1.,t/2.)*exp(-age/3.);
    col=mix(col,vec3(.39,.31,.22),spray*.65);
    // Advect billows outward with the growing vapor cloud instead of radial
    // beams. Early incandescent material cools into a dense brown/grey plume.
    vec2 flow=q/max(pr,.001);float density=fbm(flow*3.+vec2(t*.0015,-t*.002));
    float edge=1.-smoothstep(.52,1.22,rho/pr+(density-.5)*.6);
    float early=exp(-t/max(2.,formation*.3));
    float plume=edge*(.45+.55*density)*uTime.z*(1.-exp(-t/.35));
    // The centre clears as the ejecta curtain moves away, revealing the cavity.
    plume*=mix(1.,smoothstep(uShape.z*.3,uShape.z*1.3,rho),smoothstep(.4,2.5,age));
    vec3 dust=vec3(.27,.22,.18)*(.55+.8*density);
    vec3 incandescent=mix(vec3(.95,.21,.02),vec3(1.8,1.05,.42),density);
    col=mix(col,mix(dust,incandescent,early),plume*.92);
    float core=exp(-rho*rho/max(.0000001,pr*pr*.16));
    col+=vec3(1.,.64,.24)*core*(early*.9+uTime.y*7.);
    // Fixed-exposure bloom is an optical visualization, not a blast radius.
    float bloom=exp(-rho/max(uShape.x*.24,pr*2.));
    col+=vec3(1.,.89,.72)*bloom*uTime.y*6.;
    col+=vec3(1.,.62,.29)*exp(-rho/max(uShape.x*.7,pr*4.))*uTime.y*.65;
    col=vec3(1.)-exp(-max(vec3(0.),col)*1.35);fragColor=vec4(col,1.);
  }`;
  const p=gl.createProgram();for(const [type,src]of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(p,s);gl.deleteShader(s);}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const names=['uMap','uHasMap','uBasis','uBase','uShape','uTime','uHeat','uState','uPieces[0]','uMapTransform'],u=Object.fromEntries(names.map(n=>[n,gl.getUniformLocation(p,n)])),vao=gl.createVertexArray();
  return {draw(data,rect){
    if(!(rect.width>0&&rect.height>0))return;
    const old=options.managedState?{p:null,vao:null,viewport:[0,0,gl.drawingBufferWidth,gl.drawingBufferHeight],depth:true,blend:false,cull:false,mask:true,active:gl.TEXTURE0}:{p:gl.getParameter(gl.CURRENT_PROGRAM),vao:gl.getParameter(gl.VERTEX_ARRAY_BINDING),viewport:gl.getParameter(gl.VIEWPORT),depth:gl.isEnabled(gl.DEPTH_TEST),blend:gl.isEnabled(gl.BLEND),cull:gl.isEnabled(gl.CULL_FACE),mask:gl.getParameter(gl.DEPTH_WRITEMASK),active:gl.getParameter(gl.ACTIVE_TEXTURE)};
    gl.activeTexture(gl.TEXTURE0);const tex=options.managedState?null:gl.getParameter(gl.TEXTURE_BINDING_2D);
    try{
      gl.viewport(rect.x,rect.y,rect.width,rect.height);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.depthMask(false);gl.useProgram(p);gl.bindVertexArray(vao);
      const f=data.frame,R=f.targetRadiusKm;
      gl.bindTexture(gl.TEXTURE_2D,data.texture);gl.uniform1i(u.uMap,0);gl.uniform1f(u.uHasMap,data.hasMap?1:0);gl.uniformMatrix3fv(u.uBasis,false,data.basis);gl.uniform3fv(u.uBase,data.color);
      gl.uniform4f(u.uShape,data.span,rect.width/rect.height,f.craterRadiusKm/R,Math.max(f.plumeRadiusKm/R,.002));
      gl.uniform4f(u.uTime,f.timeSeconds,f.flash,f.plumeOpacity,f.meltBrightness);
      gl.uniform4f(u.uHeat,f.heatReachKm/R,Math.log10(Math.max(1,f.thermalRadiatedJ)),f.airblastRadiusKm/R,R);
      gl.uniform4f(u.uState,data.rocky?1:0,f.disrupted?1:0,f.formationSeconds,data.pieces.length);
      const pieces=new Float32Array(24*4);data.pieces.slice(0,24).forEach((v,i)=>pieces.set(v,i*4));gl.uniform4fv(u['uPieces[0]'],pieces);gl.uniform2fv(u.uMapTransform,data.mapTransform);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }finally{
      gl.bindTexture(gl.TEXTURE_2D,tex);gl.activeTexture(old.active);gl.viewport(...old.viewport);gl.depthMask(old.mask);
      for(const [flag,on]of [[gl.DEPTH_TEST,old.depth],[gl.BLEND,old.blend],[gl.CULL_FACE,old.cull]])on?gl.enable(flag):gl.disable(flag);
      gl.useProgram(old.p);gl.bindVertexArray(old.vao);
    }
  }};
}
if(typeof module!=='undefined'&&module.exports)module.exports={impactPlaybackRate,sampleImpactSurface};
