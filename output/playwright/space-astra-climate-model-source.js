/* Educational fixed-property energy balance, not a climate/chemistry forecast.
 * Positions: km; physical time: seconds; temperature: kelvin; flux: W/m².
 * Reference surface/1-bar temperatures and rocky Bond albedos:
 * https://nssdc.gsfc.nasa.gov/planetary/factsheet/ (individual planet sheets).
 * Updated giant albedo/internal flux: Jupiter https://doi.org/10.1038/s41467-018-06107-2
 * Saturn https://doi.org/10.1038/s41467-024-48969-9
 * Uranus https://academic.oup.com/mnras/article/540/2/1719/8133900
 * (.09 = rounded .693-.604 W/m²)
 * Neptune https://doi.org/10.1029/91JA01087
 * Slab depth/ocean fraction/heat capacity below are explicit model assumptions.
 * Effective emissivity holds present greenhouse warming fixed; cloud, ice, water
 * vapour, deep ocean, tides, chemistry, ozone, UV/particle radiation are omitted.
 */
const CLIMATE_PLANETS = Object.freeze([
  {id:'mercury',name:'Mercury',aAU:.38709927,albedo:.068,referenceK:440,internalWm2:0,kind:'surface'},
  {id:'venus',name:'Venus',aAU:.72333566,albedo:.77,referenceK:737,internalWm2:0,kind:'surface'},
  {id:'earth',name:'Earth',aAU:1,albedo:.294,referenceK:288.15,internalWm2:0,kind:'surface'},
  {id:'mars',name:'Mars',aAU:1.52371034,albedo:.25,referenceK:214,internalWm2:0,kind:'surface'},
  {id:'jupiter',name:'Jupiter',aAU:5.202887,albedo:.503,referenceK:165,internalWm2:7.485,kind:'1bar'},
  {id:'saturn',name:'Saturn',aAU:9.53667594,albedo:.41,referenceK:134,internalWm2:2.84,kind:'1bar'},
  {id:'uranus',name:'Uranus',aAU:19.18916464,albedo:.349,referenceK:76,internalWm2:.09,kind:'1bar'},
  {id:'neptune',name:'Neptune',aAU:30.06992276,albedo:.29,referenceK:72,internalWm2:.433,kind:'1bar'}
].map(profile=>Object.freeze(profile)));
const CLIMATE_CONSTANTS = Object.freeze({
  auKm:149597870.7,solarFluxWm2:1361,sigma:5.670374419e-8,
  earthReferenceK:288.15,earthAlbedo:.294,
  earthHeatCapacityJm2K:.71*50*1025*3990,
  earthEffectiveEmissivity:1361*(1-.294)/4/(5.670374419e-8*288.15**4),
  maximumStepSeconds:3600,maximumTrials:500000
});
const CLIMATE_EARTH=Object.freeze({initialK:CLIMATE_CONSTANTS.earthReferenceK,
  heatCapacityJm2K:CLIMATE_CONSTANTS.earthHeatCapacityJm2K,
  effectiveEmissivity:CLIMATE_CONSTANTS.earthEffectiveEmissivity,albedo:CLIMATE_CONSTANTS.earthAlbedo});
const CLIMATE_SOLAR_W_M2=CLIMATE_CONSTANTS.solarFluxWm2;
const CLIMATE_SIGMA=CLIMATE_CONSTANTS.sigma;
const CLIMATE_AU_KM=CLIMATE_CONSTANTS.auKm;

function climateVisitorRadiation(visitorId) {
  if(visitorId==='rogue-star')return {luminositySolar:1,known:true,description:'Assumed Sun-like spectrum and one solar luminosity.'};
  if(['white-dwarf','pulsar','magnetar','stellar-black-hole'].includes(visitorId))return {luminositySolar:null,known:false,description:'Visitor radiation is unspecified and omitted; UV, particles, beaming and accretion are not modelled.'};
  return {luminositySolar:0,known:true,description:'Visitor luminosity is assumed negligible; reflected light, intrinsic heat and impact heating are omitted.'};
}

function climatePlanetEstimate(profile,position,sun,visitor,visitorId,includeVisitor=true) {
  const c=CLIMATE_CONSTANTS;
  if(!profile || !(profile.aAU>0) || !(profile.referenceK>0) || !(profile.albedo>=0&&profile.albedo<1) || !(profile.internalWm2>=0))throw new Error('Invalid climate planet profile.');
  const finiteVector=v=>v&&v.length>=3&&[v[0],v[1],v[2]].every(Number.isFinite);
  if(!finiteVector(position)||!finiteVector(sun)||(visitor!=null&&!finiteVector(visitor)))throw new Error('Climate positions must contain finite kilometres.');
  const distance=p=>Math.hypot(position[0]-p[0],position[1]-p[1],position[2]-p[2])/c.auKm;
  const sunDistanceAU=distance(sun),visitorDistanceAU=visitor==null?null:distance(visitor);
  if(!(sunDistanceAU>0))throw new Error('Climate flux is undefined at the centre of the Sun.');
  const radiation=climateVisitorRadiation(visitorId),luminosity=includeVisitor?(radiation.luminositySolar||0):0;
  if(luminosity>0 && !(visitorDistanceAU>0))throw new Error('A luminous visitor requires a finite, nonzero separation.');
  const solarFluxWm2=c.solarFluxWm2/sunDistanceAU**2;
  const visitorFluxWm2=luminosity>0?c.solarFluxWm2*luminosity/visitorDistanceAU**2:0;
  const totalFluxWm2=solarFluxWm2+visitorFluxWm2,normalFlux=c.solarFluxWm2/profile.aAU**2;
  const absorbedWm2=(1-profile.albedo)*totalFluxWm2/4,normalAbsorbed=(1-profile.albedo)*normalFlux/4;
  const equilibriumK=(absorbedWm2/c.sigma)**.25;
  const meanProxyK=profile.referenceK*((absorbedWm2+profile.internalWm2)/(normalAbsorbed+profile.internalWm2))**.25;
  if(![totalFluxWm2,equilibriumK,meanProxyK].every(Number.isFinite))throw new Error('Climate flux exceeds the finite numerical range.');
  return {sunDistanceAU,visitorDistanceAU,solarFluxWm2,visitorFluxWm2,totalFluxWm2,
    fluxRelativeEarth:totalFluxWm2/c.solarFluxWm2,fluxRelativeNormal:totalFluxWm2/normalFlux,
    absorbedWm2,equilibriumK,meanProxyK,radiationKnown:!includeVisitor||radiation.known};
}

function climateIntegrateSlice(input,result) {
  const c=CLIMATE_CONSTANTS,bodies=input.bodies,frames=result.frameTimes,states=result.frameStates;
  if(!Array.isArray(bodies)||!frames||!states||frames.length<1||frames.length>84000)throw new Error('Climate integration requires bounded physical trajectory frames.');
  const n=bodies.length,stride=n*12,count=frames.length,earth=bodies.findIndex(b=>b.id==='earth'),sun=bodies.findIndex(b=>b.id==='sun');
  const visitor=Number.isInteger(input.visitorIndex)?input.visitorIndex:-1;
  if(earth<0||sun<0||n<2||n>64||visitor>=n||visitor< -1||states.length!==count*stride)throw new Error('Invalid climate trajectory layout or missing Earth/Sun.');
  if(frames[0]!==0)throw new Error('Climate slice times must start at zero.');
  const initialState=new Float64Array(input.climateInitialState===undefined?[c.earthReferenceK,c.earthReferenceK]:input.climateInitialState);
  if(initialState.length!==2||!Array.from(initialState).every(v=>Number.isFinite(v)&&v>0))throw new Error('Climate initial state must contain two finite, positive Kelvin values.');
  const radiation=climateVisitorRadiation(input.climateVisitorId),visitorLuminosity=radiation.luminositySolar||0;
  if(visitorLuminosity>0&&visitor<0)throw new Error('Climate model is missing the luminous visitor.');
  const frameTemperatures=new Float64Array(count*2);frameTemperatures.set(initialState);
  let temperature=Array.from(initialState),trials=0;
  const emissionCoefficient=c.earthEffectiveEmissivity*c.sigma;
  // Construct relative Hermite curves directly to reduce cancellation of large
  // barycentric positions. The quadratic Bezier velocity bound protects short
  // irradiance pulses between retained endpoints, even when endpoint speeds differ.
  function sourceCurve(frame,branch,source,span) {
    const start=frame*stride+branch*n*6,end=start+stride,e=earth*6,s=source*6;
    const p0=[],p1=[],v0=[],v1=[],middle=[];
    for(let axis=0;axis<3;axis++){
      p0[axis]=states[start+s+axis]-states[start+e+axis];p1[axis]=states[end+s+axis]-states[end+e+axis];
      v0[axis]=states[start+s+axis+3]-states[start+e+axis+3];v1[axis]=states[end+s+axis+3]-states[end+e+axis+3];
      middle[axis]=3*(p1[axis]-p0[axis])/span-v0[axis]-v1[axis];
    }
    if(![...p0,...p1,...v0,...v1,...middle].every(Number.isFinite))throw new Error('Climate trajectory contains nonfinite physical states.');
    return {p0,p1,v0,v1,speedBound:Math.max(Math.hypot(...v0),Math.hypot(...middle),Math.hypot(...v1))};
  }
  function separation(curve,u,span) {
    const u2=u*u,u3=u2*u,h00=2*u3-3*u2+1,h10=u3-2*u2+u,h01=-2*u3+3*u2,h11=u3-u2;
    return Math.hypot(...[0,1,2].map(k=>h00*curve.p0[k]+h10*span*curve.v0[k]+h01*curve.p1[k]+h11*span*curve.v1[k]));
  }
  for(let frame=0;frame<count-1;frame++){
    const span=frames[frame+1]-frames[frame];
    if(!Number.isFinite(frames[frame])||!Number.isFinite(span)||!(span>0))throw new Error('Climate frame times must be finite and strictly increasing.');
    const curves=[0,1].map(branch=>({sun:sourceCurve(frame,branch,sun,span),visitor:branch===0&&visitorLuminosity>0?sourceCurve(frame,branch,visitor,span):null}));
    function forcing(time) {
      let geometryStep=Infinity;const heat=[];
      for(let branch=0;branch<2;branch++){
        let flux=0;
        for(const [source,luminosity] of [[curves[branch].sun,1],[curves[branch].visitor,visitorLuminosity]]){
          if(!source||!luminosity)continue;
          const r=separation(source,time/span,span);
          if(!(r>0)||!Number.isFinite(r))throw new Error('Climate flux encountered zero or invalid stellar separation.');
          flux+=c.solarFluxWm2*luminosity*(c.auKm/r)**2;
          if(source.speedBound>0)geometryStep=Math.min(geometryStep,.1*r/source.speedBound);
        }
        heat[branch]=(1-c.earthAlbedo)*flux/4;
      }
      if(!heat.every(Number.isFinite))throw new Error('Climate absorbed power is not finite.');
      return {heat,geometryStep};
    }
    function derivative(time,value) {
      if(!value.every(t=>Number.isFinite(t)&&t>0))return [NaN,NaN];
      const heat=forcing(time).heat;
      return value.map((t,branch)=>(heat[branch]-emissionCoefficient*t**4)/c.earthHeatCapacityJm2K);
    }
    function rk4(time,value,dt) {
      const k1=derivative(time,value),k2=derivative(time+dt/2,value.map((t,i)=>t+dt*k1[i]/2));
      const k3=derivative(time+dt/2,value.map((t,i)=>t+dt*k2[i]/2)),k4=derivative(time+dt,value.map((t,i)=>t+dt*k3[i]));
      return value.map((t,i)=>t+dt*(k1[i]+2*k2[i]+2*k3[i]+k4[i])/6);
    }
    let time=0,suggested=c.maximumStepSeconds;
    while(time<span){
      if(++trials>c.maximumTrials)throw new Error('Thermal integration exceeded its bounded work budget.');
      const start=forcing(time),thermalScale=Math.max(...temperature,...start.heat.map(q=>(q/emissionCoefficient)**.25));
      const coolingStep=.2*c.earthHeatCapacityJm2K/(4*emissionCoefficient*thermalScale**3);
      let dt=Math.min(span-time,c.maximumStepSeconds,suggested,start.geometryStep,coolingStep);
      if(!(dt>0)||!Number.isFinite(dt)||time+dt===time)throw new Error('Thermal integration step underflow.');
      const whole=rk4(time,temperature,dt),half=rk4(time,temperature,dt/2),refined=rk4(time+dt/2,half,dt/2);
      const finite=refined.every(t=>Number.isFinite(t)&&t>0)&&whole.every(t=>Number.isFinite(t)&&t>0);
      const error=finite?Math.max(...refined.map((t,i)=>Math.abs(t-whole[i])/(15*(1e-6+1e-8*Math.abs(t))))):Infinity;
      if(error>1){suggested=dt*(Number.isFinite(error)?Math.max(.1,.8*error**(-.2)):.1);continue;}
      temperature=refined;time=dt===span-time?span:time+dt;
      suggested=dt*(error>0?Math.min(2,Math.max(.5,.9*error**(-.2))):2);
    }
    frameTemperatures.set(temperature,(frame+1)*2);
  }
  return {initialState,finalState:new Float64Array(temperature),frameTemperatures};
}
if(typeof module!=='undefined'&&module.exports)module.exports={CLIMATE_PLANETS,CLIMATE_CONSTANTS,CLIMATE_EARTH,CLIMATE_SOLAR_W_M2,CLIMATE_SIGMA,CLIMATE_AU_KM,climateVisitorRadiation,climatePlanetEstimate,climateIntegrateSlice};
