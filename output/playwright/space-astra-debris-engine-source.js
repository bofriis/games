/* Live, all-to-all Newtonian debris dynamics. Requires simulateNBody and
 * impactEffectsModel in this scope. Units: km, seconds, kg; energies are J.
 * Fragment release is a bounded subgrid initial-condition model, not hydro/SPH.
 * Context: https://arxiv.org/html/1106.6084v3 and https://arxiv.org/abs/1109.4588
 * Ejecta depend on material and geometry; no universal radial explosion law:
 * https://data.boulder.swri.edu/ksinger/Papers/Housen%26Holsapple_2011_Ejecta_from_Impact_craters_Icarus.pdf
 * Sources motivate limitations, NOT a claim to implement their calibrated laws.
 * Post-contact reference branch is a DUPLICATE ACTUAL branch, not visitor-free.
 */
const DEBRIS_G_KM = 6.67430e-20;
function debrisAdd(a,b,s=1){return a.map((x,k)=>x+s*b[k]);}
function debrisScale(a,s){return a.map(x=>x*s);}
function debrisDot(a,b){return a.reduce((s,x,k)=>s+x*b[k],0);}
function debrisCross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function debrisNorm(a){return Math.hypot(...a);}
function debrisUnit(a,fallback=[1,0,0]){const n=debrisNorm(a);return n>1e-15?debrisScale(a,1/n):fallback.slice();}
function debrisCloneBody(b){return {...b,positionKm:b.positionKm.slice(),velocityKmS:b.velocityKmS.slice(),spinAngularMomentumKgKm2S:(b.spinAngularMomentumKgKm2S||[0,0,0]).slice(),sourceIds:(b.sourceIds||[b.id]).slice()};}
function debrisInvariants(bodies){
  let massKg=0,momentumScale=0,kineticJ=0,potentialJ=0,selfBindingJ=0;
  const momentumKgKmS=[0,0,0],angularMomentumKgKm2S=[0,0,0],spinAngularMomentumKgKm2S=[0,0,0],weighted=[0,0,0];
  for(let i=0;i<bodies.length;i++){
    const b=bodies[i],m=b.massKg,p=debrisScale(b.velocityKmS,m);massKg+=m;momentumScale+=debrisNorm(p);
    kineticJ+=.5*m*debrisDot(b.velocityKmS,b.velocityKmS)*1e6;
    selfBindingJ-=.6*DEBRIS_G_KM*m*m/b.radiusKm*1e6;
    const angular=debrisCross(b.positionKm,p);
    for(let k=0;k<3;k++){momentumKgKmS[k]+=p[k];weighted[k]+=m*b.positionKm[k];angularMomentumKgKm2S[k]+=angular[k];spinAngularMomentumKgKm2S[k]+=(b.spinAngularMomentumKgKm2S||[0,0,0])[k];}
    for(let j=0;j<i;j++)potentialJ-=DEBRIS_G_KM*m*bodies[j].massKg/Math.max(1e-20,debrisNorm(debrisAdd(b.positionKm,bodies[j].positionKm,-1)))*1e6;
  }
  return {massKg,momentumKgKmS,momentumScale,orbitalAngularMomentumKgKm2S:angularMomentumKgKm2S,spinAngularMomentumKgKm2S,totalAngularMomentumKgKm2S:debrisAdd(angularMomentumKgKm2S,spinAngularMomentumKgKm2S),barycentreKm:debrisScale(weighted,1/massKg),kineticJ,potentialJ,selfBindingJ,mechanicalEnergyJ:kineticJ+potentialJ+selfBindingJ};
}
function debrisBookkeeping(world){
  const current=debrisInvariants(world.bodies),initial=world.initialInvariants;
  return {evaluatedAtSeconds:world.timeSeconds,initialMassKg:initial.massKg,massKg:current.massKg,massRelativeError:(current.massKg-initial.massKg)/initial.massKg,
    initialMomentumKgKmS:initial.momentumKgKmS.slice(),momentumKgKmS:current.momentumKgKmS,momentumRelativeError:debrisNorm(debrisAdd(current.momentumKgKmS,initial.momentumKgKmS,-1))/Math.max(1,initial.momentumScale),
    initialAngularMomentumKgKm2S:initial.totalAngularMomentumKgKm2S.slice(),angularMomentumKgKm2S:current.totalAngularMomentumKgKm2S,unresolvedSpinAngularMomentumKgKm2S:current.spinAngularMomentumKgKm2S,
    mechanicalEnergyJ:current.mechanicalEnergyJ,initialMechanicalEnergyJ:initial.mechanicalEnergyJ,dissipatedEnergyJ:world.dissipatedEnergyJ,
    collisionCount:world.eventCount,discardedEventCount:world.discardedEventCount,fragmentCount:world.bodies.filter(b=>b.isFragment).length,bodyCount:world.bodies.length,
    energyBudgetJ:world.energyBudgetJ,assignedEjectaKineticJ:world.assignedEjectaKineticJ,placementWorkJ:world.placementWorkJ,coalescenceWorkJ:world.coalescenceWorkJ,
    unresolvedSpin:true,referenceBranch:'duplicate actual; no visitor-free control after contact'};
}
function debrisSnapshot(world){return {timeSeconds:world.timeSeconds,bodies:world.bodies.map(debrisCloneBody),bookkeeping:debrisBookkeeping(world)};}
function debrisPairEnergyParts(pair,others,origin){
  let self=0,internal=0,external=0;
  for(let i=0;i<pair.length;i++){
    const b=pair[i];self-=.6*DEBRIS_G_KM*b.massKg*b.massKg/b.radiusKm*1e6;
    for(let j=0;j<i;j++)internal-=DEBRIS_G_KM*b.massKg*pair[j].massKg/debrisNorm(debrisAdd(b.positionKm,pair[j].positionKm,-1))*1e6;
    // Subtract a common CM potential analytically. This avoids subtracting two
    // enormous heliocentric potential totals to find a small ejecta-work change.
    const offset=debrisAdd(b.positionKm,origin,-1);
    for(const other of others){
      const d=debrisAdd(origin,other.positionKm,-1),r0=debrisNorm(d),r=debrisNorm(debrisAdd(d,offset));
      const invDelta=-(2*debrisDot(d,offset)+debrisDot(offset,offset))/(r*r0*(r+r0));
      external-=DEBRIS_G_KM*b.massKg*other.massKg*invDelta*1e6;
    }
  }
  return {self,internal,external};
}
function debrisResolveContact(world,ids){
  const indices=ids.map(id=>world.bodies.findIndex(b=>b.id===id));
  if(indices.length!==2||indices.some(i=>i<0)||indices[0]===indices[1])throw new Error('Debris contact requires two distinct live body IDs.');
  let a=world.bodies[indices[0]],b=world.bodies[indices[1]];
  if(b.massKg>a.massKg)[a,b]=[b,a];
  const r=debrisAdd(b.positionKm,a.positionKm,-1),v=debrisAdd(b.velocityKmS,a.velocityKmS,-1),distance=debrisNorm(r),sumRadius=a.radiusKm+b.radiusKm;
  if(distance>sumRadius*(1+1e-5)+.1)throw new Error('Cannot resolve bodies that have not reached contact.');
  const total=a.massKg+b.massKg,fb=b.massKg/total,mu=b.massKg/(1+b.massKg/a.massKg);
  const centre=debrisAdd(a.positionKm,r,fb),velocity=debrisAdd(a.velocityKmS,v,fb),energy=.5*mu*debrisDot(v,v)*1e6;
  const originalL=debrisAdd(debrisScale(debrisCross(r,v),mu),debrisAdd(a.spinAngularMomentumKgKm2S,b.spinAngularMomentumKgKm2S));
  const normal=debrisUnit(r),tangentVelocity=debrisAdd(v,normal,-debrisDot(v,normal));
  const tangent=debrisNorm(tangentVelocity)>Math.max(1,debrisNorm(v))*1e-12?debrisUnit(tangentVelocity):debrisUnit(debrisCross(normal,Math.abs(normal[1])<.9?[0,1,0]:[1,0,0])),bitangent=debrisCross(normal,tangent);
  const others=world.bodies.filter(body=>body.id!==a.id&&body.id!==b.id),beforeParts=debrisPairEnergyParts([a,b],others,centre);
  let model=null;
  if(Math.abs(distance-sumRadius)<=Math.max(.1,sumRadius*1e-5)&&debrisDot(v,normal)<=Math.max(1e-6,debrisNorm(v)*1e-8)){
    try{model=impactEffectsModel({contactConfirmed:true,target:a,visitor:b,relativePositionKm:r,relativeVelocityKmS:v});}catch(error){/* Finite initial overlaps conservatively coalesce; no invented surface model. */}
  }
  const volume=a.radiusKm**3+b.radiusKm**3,combinedRadius=Math.cbrt(volume),generation=Math.max(a.fragmentGeneration||0,b.fragmentGeneration||0)+1;
  const rocky=a.kind==='rocky'&&b.kind==='rocky',disruptive=model?.outcome.disruptionPlausible===true;
  const existingFragments=others.filter(body=>body.isFragment).length,slots=Math.max(0,Math.min(world.fragmentLimit-existingFragments,world.maxBodies-others.length-1));
  let count=rocky&&model?.validity.newtonian&&generation<=2?Math.min(slots,world.fragmentLimit):0;
  // Reserve at most half the assumed coupled energy for placement plus ejecta;
  // retain the scale model's stricter kinetic-only cap (5% surface / 20% breakup).
  const budget=model&&count>0?.5*model.energy.coupledJ:0;
  let ejectaMass=model&&count>0?Math.min(model.animation.ejectedMassKg,total*.5):0;
  if(!(ejectaMass>total*1e-15)||!(budget>0))count=0;
  let children=null,placement=0,ejectaKinetic=0,releaseReason=count?'budgeted release':'coalescence / no resolved ejecta budget or slots';
  function build(mass){
    const weights=Array.from({length:count},(_,i)=>(i+1)**(-.8)),weightTotal=weights.reduce((a,b)=>a+b,0);
    const remnantMass=total-mass,remnantRadius=combinedRadius*Math.cbrt(remnantMass/total);
    const pieces=[],rawOffsets=[],rawVelocity=[];
    const tangentialBias=debrisNorm(v)>0?debrisNorm(tangentVelocity)/debrisNorm(v):0;
    for(let i=0;i<count;i++){
      const pieceMass=mass*weights[i]/weightTotal,pieceRadius=combinedRadius*Math.cbrt(pieceMass/total);
      const phi=i*Math.PI*(3-Math.sqrt(5)),s=(i+.5)/count;let offset,direction;
      if(disruptive){
        // Impact-aligned anisotropic ellipsoid, rather than fixed world axes.
        const z=1-2*s,ring=Math.sqrt(1-z*z),radial=debrisAdd(debrisAdd(debrisScale(normal,z*1.25),tangent,ring*Math.cos(phi)),bitangent,ring*Math.sin(phi)*.7);
        direction=debrisUnit(radial);offset=debrisScale(direction,(remnantRadius+pieceRadius*1.2)*(1.04+.1*Math.abs(z)));
      }else{
        const footprint=Math.max(model.crater.available?model.crater.radiusKm:Math.min(a.radiusKm*.05,b.radiusKm*4),pieceRadius*3),radial=Math.sqrt(s)*footprint;
        offset=debrisAdd(debrisAdd(debrisScale(normal,remnantRadius+pieceRadius*1.04),tangent,radial*Math.cos(phi)),bitangent,radial*Math.sin(phi));
        const sideways=debrisAdd(debrisScale(tangent,Math.cos(phi)),bitangent,Math.sin(phi));
        direction=debrisUnit(debrisAdd(debrisAdd(debrisScale(normal,.8),sideways,.6),tangent,.35*tangentialBias));
      }
      rawOffsets.push(offset);rawVelocity.push(debrisScale(direction,.4+.9*s));
      pieces.push({massKg:pieceMass,radiusKm:pieceRadius});
    }
    const meanR=[0,0,0],meanV=[0,0,0];
    for(let i=0;i<count;i++)for(let k=0;k<3;k++){meanR[k]+=pieces[i].massKg*rawOffsets[i][k]/total;meanV[k]+=pieces[i].massKg*rawVelocity[i][k]/total;}
    const survivor=a.kind==='compact'||a.kind==='star'||a.kind==='gas-giant'?a:b.kind==='compact'||b.kind==='star'||b.kind==='gas-giant'?b:a;
    const remnant={...debrisCloneBody(survivor),massKg:remnantMass,muKm3S2:remnantMass*DEBRIS_G_KM,radiusKm:remnantRadius,positionKm:debrisAdd(centre,meanR,-1),velocityKmS:velocity.slice(),isRemnant:true,isFragment:false,fragmentGeneration:generation};
    const result=[remnant];
    for(let i=0;i<count;i++)result.push({...pieces[i],positionKm:debrisAdd(centre,debrisAdd(rawOffsets[i],meanR,-1)),velocityKmS:velocity.slice(),_direction:debrisAdd(rawVelocity[i],meanV,-1),kind:'rocky',isFragment:true,isRemnant:false,renderAsNatural:false,fragmentGeneration:generation,spinAngularMomentumKgKm2S:[0,0,0]});
    remnant._direction=debrisScale(meanV,-1);
    for(let i=0;i<result.length;i++){
      for(let j=0;j<i;j++)if(debrisNorm(debrisAdd(result[i].positionKm,result[j].positionKm,-1))<=1.0000001*(result[i].radiusKm+result[j].radiusKm))return null;
      for(const other of others)if(debrisNorm(debrisAdd(result[i].positionKm,other.positionKm,-1))<=1.0000001*(result[i].radiusKm+other.radiusKm))return null;
    }
    const after=debrisPairEnergyParts(result,others,centre),cost=(after.self-beforeParts.self)+(after.internal-beforeParts.internal)+(after.external-beforeParts.external);
    if(Math.max(0,cost)>budget*.8)return null;
    let coefficient=0;for(const body of result)coefficient+=.5*body.massKg*debrisDot(body._direction,body._direction)*1e6;
    const desired=model.animation.ejectaSpeedKmS,scale=Math.min(desired,Math.sqrt(Math.min(model.animation.kineticBudgetJ,Math.max(0,budget-Math.max(0,cost)))/Math.max(coefficient,1e-100)));
    if(!(scale>0))return null;
    for(const body of result){body.velocityKmS=debrisAdd(velocity,body._direction,scale);delete body._direction;}
    return {bodies:result,cost,kinetic:coefficient*scale*scale};
  }
  if(count>0)for(let attempt=0;attempt<16;attempt++){
    const candidate=build(ejectaMass);if(candidate){children=candidate.bodies;placement=candidate.cost;ejectaKinetic=candidate.kinetic;break;}
    ejectaMass*=.5;if(ejectaMass<total*1e-15)break;
  }
  if(!children){
    count=0;ejectaMass=0;releaseReason=slots===0?'resolution cap: conservative coalescence':'conservative coalescence; finite release could not fit energy/space constraints';
    const survivor=a.kind==='compact'?a:b.kind==='compact'?b:a.kind==='star'||a.kind==='gas-giant'?a:b.kind==='star'||b.kind==='gas-giant'?b:a;
    // Adding ordinary-body volume to a compact remnant would inflate a 10 km
    // pulsar to Earth size and manufacture an enormous binding-energy deficit.
    // Retain its radius as an unresolved accretion-sink approximation; no
    // compact equation of state, tidal breakup, or radiation is inferred.
    const remnantRadius=survivor.kind==='compact'?survivor.radiusKm:combinedRadius;
    if(survivor.kind==='compact')releaseReason='compact accretion sink; radius retained, material response unresolved';
    children=[{...debrisCloneBody(survivor),massKg:total,muKm3S2:total*DEBRIS_G_KM,radiusKm:remnantRadius,positionKm:centre.slice(),velocityKmS:velocity.slice(),isRemnant:true,isFragment:false,fragmentGeneration:generation}];
    const after=debrisPairEnergyParts(children,others,centre);
    // Form the compact self-binding difference directly: subtracting two
    // ~10^46 J totals loses an Earth-sized (or smaller) accretion increment.
    const incoming=survivor===a?b:a;
    const selfChange=survivor.kind==='compact'
      ?-.6*DEBRIS_G_KM*1e6*((2*survivor.massKg*incoming.massKg+incoming.massKg**2)/remnantRadius-incoming.massKg**2/incoming.radiusKm)
      :after.self-beforeParts.self;
    placement=selfChange+(after.internal-beforeParts.internal)+(after.external-beforeParts.external);
  }
  const dissipated=energy-ejectaKinetic-placement;
  if(dissipated<0)throw new Error('Contact resolution exceeds available mechanical energy; no mass was removed. A material-response model is required.');
  const sourceIds=Array.from(new Set([...(a.sourceIds||[a.id]),...(b.sourceIds||[b.id])])),remnant=children[0];
  if(disruptive&&count>0){remnant.id='remnant-'+(++world.nextBodyId);remnant.name='Impact remnant';remnant.renderAsNatural=false;}
  remnant.sourceIds=sourceIds;remnant.parentId=others.some(other=>other.id===remnant.parentId)?remnant.parentId:null;
  let postL=[0,0,0];
  for(const child of children)postL=debrisAdd(postL,debrisScale(debrisCross(debrisAdd(child.positionKm,centre,-1),debrisAdd(child.velocityKmS,velocity,-1)),child.massKg));
  remnant.spinAngularMomentumKgKm2S=debrisAdd(originalL,postL,-1);
  for(let i=1;i<children.length;i++)Object.assign(children[i],{id:'debris-'+(++world.nextBodyId),name:'Resolved ejecta '+world.nextBodyId,muKm3S2:children[i].massKg*DEBRIS_G_KM,parentId:remnant.id,sourceIds:sourceIds.slice()});
  // An exact CM construction accounts for all mass; no tombstones or particles
  // with zero gravity remain in the array. External parent links follow remnant.
  for(const other of others)if(ids.includes(other.parentId))other.parentId=remnant.id;
  world.bodies=[...others,...children];world.nextStepSeconds=null;
  world.dissipatedEnergyJ+=dissipated;world.energyBudgetJ+=budget;world.assignedEjectaKineticJ+=ejectaKinetic;world.placementWorkJ+=count?Math.max(0,placement):0;world.coalescenceWorkJ+=count?0:Math.max(0,placement);
  world.eventCount++;
  const pairMass=children.reduce((sum,child)=>sum+child.massKg,0),pairP=[0,0,0],pairWeighted=[0,0,0];
  for(const child of children)for(let k=0;k<3;k++){pairP[k]+=child.massKg*child.velocityKmS[k];pairWeighted[k]+=child.massKg*child.positionKm[k];}
  const surfaceContactPositionKm=debrisAdd(a.positionKm,normal,a.radiusKm);
  const event={id:world.eventCount,timeSeconds:world.timeSeconds,kind:count?'fragmentation':'accretion',ids:[a.id,b.id],sourceIds,positionKm:surfaceContactPositionKm.slice(),surfaceContactPositionKm,centreOfMassPositionKm:centre.slice(),remnantId:remnant.id,fragmentIds:children.slice(1).map(body=>body.id),
    outcome:model?.outcome||null,energy:{centreOfMassJ:energy,coupledJ:model?.energy.coupledJ||0,ejectaBudgetJ:budget,ejectaKineticJ:ejectaKinetic,placementWorkJ:count?Math.max(0,placement):0,coalescenceWorkJ:count?0:Math.max(0,placement),signedPotentialChangeJ:placement,dissipatedJ:dissipated},
    bookkeeping:{pairInitialMassKg:total,pairFinalMassKg:pairMass,pairMassRelativeError:(pairMass-total)/total,pairInitialMomentumKgKmS:debrisScale(velocity,total),pairFinalMomentumKgKmS:pairP,centreOfMassPositionErrorKm:debrisNorm(debrisAdd(debrisScale(pairWeighted,1/total),centre,-1)),unresolvedSpinAngularMomentumKgKm2S:remnant.spinAngularMomentumKgKm2S.slice()},
    reason:releaseReason,fragmentInitialization:count?'Finite nonoverlapping impact-aligned release; placement gravitational work is included. This approximates unresolved shock/crater formation.':remnant.kind==='compact'?'No resolved pieces; mass and momentum enter a compact sink with retained radius. Tides, compact structure and radiation are unresolved.':'No resolved pieces; incoming matter and momentum retained in a coalesced body.',spinUnresolved:true};
  world.events.push(event);if(world.events.length>128){world.events.shift();world.discardedEventCount++;}
  return {...event,postSnapshot:debrisSnapshot(world)};
}
function createDebrisWorld(input){
  if(!input||!Array.isArray(input.bodies)||input.bodies.length<2||input.bodies.length>64)throw new Error('Debris world requires 2–64 initial bodies.');
  const ids=new Set();
  const bodies=input.bodies.map((value,index)=>{
    if(!value.id||ids.has(value.id))throw new Error('Debris body IDs must be unique.');ids.add(value.id);
    if(!Number.isFinite(value.massKg)||value.massKg<=0||!Number.isFinite(value.radiusKm)||value.radiusKm<=0||!['rocky','gas-giant','star','compact'].includes(value.kind)||!value.positionKm||!value.velocityKmS||value.positionKm.length!==3||value.velocityKmS.length!==3||![...value.positionKm,...value.velocityKmS].every(Number.isFinite))throw new Error('Invalid debris body.');
    return {...debrisCloneBody(value),id:String(value.id),name:value.name||value.id,muKm3S2:value.massKg*DEBRIS_G_KM,parentId:value.parentId??(Number.isInteger(value.parentIndex)&&value.parentIndex>=0&&value.parentIndex!==index?input.bodies[value.parentIndex]?.id:null),renderAsNatural:value.renderAsNatural??(!value.isFragment&&value.id!=='visitor'),isFragment:!!value.isFragment,isRemnant:!!value.isRemnant,fragmentGeneration:value.fragmentGeneration||0};
  });
  for(const field of ['fragmentLimit','maxBodies'])if(input[field]!==undefined&&(!Number.isFinite(input[field])||input[field]<0))throw new Error('Invalid debris resolution limit.');
  const time=input.timeSeconds??0;if(!Number.isFinite(time))throw new Error('Invalid debris epoch.');
  const maxBodies=Math.min(64,Math.max(bodies.length,Math.floor(input.maxBodies||64))),fragmentLimit=Math.max(0,Math.min(24,Math.floor(input.fragmentLimit??24)));
  const world={schema:'sol-atlas-live-debris-v1',timeSeconds:time,bodies,maxBodies,fragmentLimit,events:[],eventCount:0,discardedEventCount:0,nextBodyId:Math.max(0,...bodies.map(body=>Number(/^(?:debris|remnant)-(\d+)$/.exec(body.id)?.[1]||0))),nextStepSeconds:null,
    dissipatedEnergyJ:0,energyBudgetJ:0,assignedEjectaKineticJ:0,placementWorkJ:0,coalescenceWorkJ:0,initialInvariants:debrisInvariants(bodies),solver:input.solver||{},status:'ready',
    limitations:['Fragments are resolved mass parcels from a parameterized release, not a hydrodynamic material prediction.','All live bodies mutually gravitate; finite-radius secondary contacts change topology.','At spatial/energy/body-resolution limits and after two fragmentation generations, collisions conservatively coalesce. Hit-and-run, fluid flow and material strength are not resolved.','Compact remnants retain their radius as unresolved accretion sinks. Tides, compact structure, relativity and radiation are not modeled; their Newtonian energy ledger is formal.','Orbital angular momentum transferred at contact is retained as unresolved spin bookkeeping; rotational stability and spin energy are not modeled.','Mechanical energy includes uniform-sphere self-binding only as a bookkeeping approximation. Lost mechanical energy is recorded as unresolved internal energy.','After contact both numerical branches are identical actual states; the pre-impact visitor-free comparison ends.']};
  if(input.collision)world.initialEvent=debrisResolveContact(world,input.collision.ids||input.collision.bodyIds);
  world.snapshot=debrisSnapshot(world);return world;
}
function advanceDebrisWorld(world,options){
  const duration=options?.durationSeconds,maxWallMs=options?.maxWallMs??12;
  if(!Number.isFinite(duration)||duration<0||!Number.isFinite(maxWallMs)||maxWallMs<=0)throw new Error('Invalid debris advance interval.');
  const start=world.timeSeconds,metadata=world.bodies.map(debrisCloneBody),n=metadata.length;
  let result;
  if(n===1){
    const b=world.bodies[0],states=new Float64Array(24);for(let branch=0;branch<2;branch++)states.set([...b.positionKm,...b.velocityKmS],branch*6);
    b.positionKm=debrisAdd(b.positionKm,b.velocityKmS,duration);for(let branch=0;branch<2;branch++)states.set([...b.positionKm,...b.velocityKmS],12+branch*6);
    result={status:'completed',reachedTimeSeconds:duration,frameTimes:new Float64Array([0,duration]),frameStates:states,frameStride:12,bodyIds:[b.id],collision:null,nextStepSeconds:duration,diagnostics:null,steps:0};
  }else{
    const bodies=world.bodies.map(body=>({...body,parentIndex:world.bodies.findIndex(parent=>parent.id===body.parentId)}));
    result=simulateNBody({...world.solver,bodies,visitorIndex:-1,targetIndex:-1,durationSeconds:duration,maxWallMs:Math.min(1000,maxWallMs),maxSteps:4000,maxStoredFrames:Math.min(512,Math.max(4,options.maxStoredFrames||512)),
      relativeTolerance:world.solver.relativeTolerance??1e-10,positionToleranceKm:world.solver.positionToleranceKm??.001,velocityToleranceKmS:world.solver.velocityToleranceKmS??1e-10,
      framePositionToleranceKm:.05,frameVelocityToleranceKmS:1e-4,sampleCount:8,...(world.nextStepSeconds?{initialStepSeconds:world.nextStepSeconds}:{})});
    for(let i=0;i<n;i++){world.bodies[i].positionKm=Array.from(result.finalState.slice(i*6,i*6+3));world.bodies[i].velocityKmS=Array.from(result.finalState.slice(i*6+3,i*6+6));}
  }
  world.timeSeconds=start+result.reachedTimeSeconds;world.nextStepSeconds=result.nextStepSeconds;
  const collision=result.collision?{...result.collision,timeSeconds:world.timeSeconds}:null;
  const segments=[{startTimeSeconds:start,endTimeSeconds:world.timeSeconds,bodies:metadata,bodyIds:result.bodyIds,frameTimes:result.frameTimes,frameStates:result.frameStates,frameStride:result.frameStride,collision,diagnostics:result.diagnostics,steps:result.steps}];
  const events=[];if(collision)events.push(debrisResolveContact(world,collision.ids));
  world.status=result.status==='contact'?'contact-resolved':result.status;
  world.snapshot=debrisSnapshot(world);
  return {segments,events,snapshot:world.snapshot,status:world.status,reachedTimeSeconds:world.timeSeconds,advancedSeconds:world.timeSeconds-start,requestedDurationSeconds:duration,nextStepSeconds:world.nextStepSeconds};
}
