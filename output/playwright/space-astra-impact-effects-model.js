/* Contact-only impact scale model; not a hydrodynamic or extinction forecast.
 * Leinhardt & Stewart (2012), eqs 1, 27: reduced-mass collision energy and
 * uniform-sphere binding benchmark. Their calibrated Q* model is NOT implemented.
 * https://arxiv.org/html/1106.6084v3
 * Collins, Melosh & Marcus (2005), eq 21: gravity-regime transient rock crater.
 * https://spiral.imperial.ac.uk/bitstreams/8065368c-096c-4787-aab7-cbaf1a7d7277/download
 * Chicxulub scale (not an extinction threshold): ~100 trillion tons TNT.
 * https://www.lpi.usra.edu/features/chicxulub/
 * Modern NASA attribution: a large asteroid, not a known comet.
 * https://science.nasa.gov/solar-system/asteroids/facts/
 */
function impactEffectsModel(input) {
  if (!input || input.contactConfirmed !== true) throw new Error('Impact effects require measured, confirmed first contact.');
  const G = 6.67430e-11, C_KM_S = 299792.458, TNT_MEGATON_J = 4.184e15, CHICXULUB_J = 4.184e23;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const positive = (value, label) => { if (!Number.isFinite(value) || value <= 0) throw new Error(label + ' must be positive and finite.'); return value; };
  const vector = (value, label) => { if (!value || value.length !== 3 || !Array.from(value).every(Number.isFinite)) throw new Error(label + ' requires three finite components.'); return Array.from(value); };
  const body = (value, label) => {
    if (!value || !['rocky','gas-giant','star','compact'].includes(value.kind)) throw new Error(label + ' requires a supported kind.');
    return {id:String(value.id || label),name:String(value.name || value.id || label),kind:value.kind,massKg:positive(value.massKg,label+' mass'),radiusKm:positive(value.radiusKm,label+' radius')};
  };
  const target = body(input.target,'target'), visitor = body(input.visitor,'visitor');
  const r = vector(input.relativePositionKm,'Contact separation'), v = vector(input.relativeVelocityKmS,'Relative velocity');
  const separation = positive(Math.hypot(...r),'Contact separation'), speed = Math.hypot(...v), contactRadius = target.radiusKm + visitor.radiusKm;
  if (Math.abs(separation - contactRadius) > Math.max(.1,contactRadius * 1e-5)) throw new Error('Contact geometry is not at the two surfaces.');
  const normal = r.map(value => value / separation), radialSpeed = normal.reduce((sum,value,axis) => sum + value * v[axis],0);
  if (radialSpeed > Math.max(1e-6,speed*1e-8)) throw new Error('First-contact velocity must approach or touch the surface.');
  const sine = speed > 0 ? clamp(-radialSpeed / speed,0,1) : 0;
  const angle = Math.asin(sine)*180/Math.PI, efficiency = input.couplingEfficiency ?? .25;
  if (!Number.isFinite(efficiency) || efficiency < 0 || efficiency > 1) throw new Error('Coupling efficiency must lie between zero and one.');
  const mt = target.massKg, mi = visitor.massKg, totalMass = mt + mi, reducedMass = Math.min(mt,mi)/(1+Math.min(mt,mi)/Math.max(mt,mi));
  const speedMS = speed*1000, eCM = .5*reducedMass*speedMS*speedMS, eTarget = .5*mi*speedMS*speedMS;
  const coupled = eCM*efficiency*sine*sine, binding = .6*G*mt*mt/(target.radiusKm*1000);
  const escape = Math.sqrt(2*G*mt/(target.radiusKm*1000))/1000, mutualEscape = Math.sqrt(2*G*totalMass/(contactRadius*1000))/1000;
  const gravityMS2 = G*mt/(target.radiusKm*1000)**2, bindingRatio = eCM/binding, coupledRatio = coupled/binding;
  const visitorFraction = mi/totalMass, compactness = Math.max(2*G*mt/(target.radiusKm*1000*(C_KM_S*1000)**2),2*G*mi/(visitor.radiusKm*1000*(C_KM_S*1000)**2));
  const relativistic = speed >= .1*C_KM_S || compactness >= .05;
  if (![totalMass,eCM,eTarget,coupled,binding,gravityMS2].every(Number.isFinite)) throw new Error('Impact parameters exceed the model numeric range.');
  const assumptions = [
    'Newtonian spherical bodies at measured first contact; no atmospheric entry, material strength, ocean depth, or internal structure is simulated.',
    'Assumed coupled energy = centre-of-mass kinetic energy × coupling efficiency × sin²(contact angle above the tangent). This is an illustrative coupling choice, not a calibrated disruption law.',
    'Uniform-sphere binding 3GM²/(5R) is an energy benchmark, not a guaranteed disruption threshold. Outcome labels guide the illustration.',
    'This contact-scale model supplies approximate damage and ejecta parameters. The live debris layer resolves mass-bearing pieces, conserves collision mass and linear momentum, and continues mutual gravity.'
  ];
  const limitations = ['Extinction, survivors, global climate, material phase changes, and the final remnant cannot be inferred from energy alone.'];
  let regime = 'crater', label = 'Crater / local-to-regional damage', mode = 'surface-impact', disruptionPlausible = false;
  let removeTarget = false, removeVisitor = true;
  const stellar = target.kind === 'star' || visitor.kind === 'star', compact = target.kind === 'compact' || visitor.kind === 'compact', gas = target.kind === 'gas-giant' || visitor.kind === 'gas-giant';
  if (compact) {
    regime = 'compact-contact'; label = 'Compact-object contact · accretion / tidal response unresolved'; mode = 'engulfment';
    removeTarget = target.kind !== 'compact'; removeVisitor = visitor.kind !== 'compact';
    limitations.push('Compact-object tides, accretion, radiation, and relativity require a different physical model. No rocky fragmentation is predicted.');
  } else if (stellar) {
    regime = target.kind === 'star' && visitor.kind === 'star' ? 'stellar-collision' : 'stellar-engulfment';
    label = regime === 'stellar-collision' ? 'Stellar fluid collision · outcome unresolved' : 'Stellar engulfment / plasma interaction'; mode = 'engulfment';
    removeTarget = target.kind !== 'star'; removeVisitor = visitor.kind !== 'star';
    limitations.push('Stellar fluid dynamics and thermal energy are omitted. The stellar body is retained; this is not an Earth-like rock explosion.');
  } else if (relativistic) {
    regime = 'relativistic-contact'; label = 'High-energy contact · Newtonian outcome unavailable'; mode = 'contact-flash'; removeVisitor = false;
  } else if (gas) {
    regime = 'gas-giant-impact'; label = 'Gas-envelope impact · atmospheric deposition unresolved'; mode = 'gas-impact';
    removeTarget = target.kind !== 'gas-giant'; removeVisitor = visitor.kind !== 'gas-giant';
    limitations.push('There is no solid gas-giant surface or terrestrial crater. Atmospheric penetration, envelope loss, and mixing are unmodeled.');
  } else if (coupledRatio >= 1) {
    regime = 'disruption-plausible'; label = 'Planetary disruption plausible · assumed coupling'; mode = 'disruption'; disruptionPlausible = true; removeTarget = true;
  } else if (mi/mt >= .001) {
    regime = speed <= 1.1*mutualEscape ? 'accretion-or-hit-and-run' : 'giant-impact';
    label = regime === 'accretion-or-hit-and-run' ? 'Giant collision · accretion / hit-and-run unresolved' : 'Giant impact · heating and mass loss possible'; mode = 'giant-impact';
  } else if ((target.id === 'earth' && eCM >= 1e23) || coupledRatio >= .01) {
    regime = 'global-devastation'; label = target.id === 'earth' ? 'Global environmental catastrophe potential · intact Earth illustration' : 'Body-wide damage potential · retained-target illustration';
  }
  if (relativistic) limitations.push('Contact speed or compactness exceeds the Newtonian validity screen; quoted kinetic/binding energies are formal Newtonian values only.');
  const crater = {available:false,radiusKm:0,transientDiameterKm:null,reason:'Outside the restricted rocky, small-projectile, gravity-cratering domain.'};
  const targetDensity = input.targetDensityKgM3 ?? 2750;
  positive(targetDensity,'Rock density');
  const impactorDensity = mi/((4*Math.PI/3)*(visitor.radiusKm*1000)**3);
  // Additional guards are conservative application limits, not fitted boundaries.
  if (target.kind === 'rocky' && visitor.kind === 'rocky' && !relativistic && mi/mt < 1e-4 && target.radiusKm >= 100 && speed >= 3 && speed <= 80 && angle >= 15 && impactorDensity >= 100 && impactorDensity <= 20000) {
    const diameterM = 1.161*(impactorDensity/targetDensity)**(1/3)*(2*visitor.radiusKm*1000)**.78*speedMS**.44*gravityMS2**(-.22)*sine**(1/3);
    if (diameterM >= 200 && diameterM <= .2*target.radiusKm*1000) Object.assign(crater,{available:true,radiusKm:diameterM/2000,transientDiameterKm:diameterM/1000,reason:null,kind:'transient cavity, not final crater',targetDensityKgM3:targetDensity,method:'Collins et al. (2005), equation 21; solid rock, gravity regime'});
    else crater.reason = 'Estimated cavity is outside the 0.2 km minimum / small-curvature range; no crater size is reported.';
  }
  if (crater.available) limitations.push('Crater is a rough transient cavity for an intact projectile reaching rock. Atmosphere, water, fragmentation, collapse, and local geology may change it substantially.');
  const animation = {mode,removeTarget,removeVisitor,fragmentCount:0,fragmentSpeedKmS:0,ejectaSpeedKmS:0,shockSpeedKmS:0,flashSeconds:1,durationSeconds:20,maxAftermathSeconds:20,ejectedMassKg:0,remnantMassKg:mt,remnantRadiusKm:target.radiusKm,kineticBudgetJ:0,fragmentKineticJ:0,gravitationalWorkBudgetJ:0,unresolvedVisitorMassKg:mi,illustrative:true};
  if (mode === 'disruption') {
    const combinedRadius = Math.cbrt(target.radiusKm**3 + visitor.radiusKm**3);
    const specificEscape = G*totalMass/(combinedRadius*1000), terminalSpeed = Math.min(speed*.15,escape)*1000;
    const budget = .2*coupled, specificCost = specificEscape + .5*terminalSpeed**2;
    const ejectaMass = Math.min(.5*totalMass,budget/Math.max(specificCost,1e-30));
    const remnantMass = totalMass-ejectaMass, terminalKinetic = .5*ejectaMass*terminalSpeed**2;
    Object.assign(animation,{fragmentCount:192,ejectedMassKg:ejectaMass,remnantMassKg:remnantMass,remnantRadiusKm:combinedRadius*Math.cbrt(remnantMass/totalMass),unresolvedVisitorMassKg:0,
      fragmentSpeedKmS:terminalSpeed/1000,ejectaSpeedKmS:Math.sqrt(2*specificCost)/1000,kineticBudgetJ:budget,fragmentKineticJ:terminalKinetic,gravitationalWorkBudgetJ:ejectaMass*specificEscape,
      maxAftermathSeconds:clamp(6*combinedRadius/Math.max(terminalSpeed/1000,.001),60,86400),shockSpeedKmS:Math.min(10,speed),flashSeconds:Math.max(1,2*combinedRadius/Math.max(speed,.001))});
    assumptions.push('The contact-scale estimate caps possible ejecta at half the combined mass with a nominal 20% coupled-energy budget. Live debris initialization can reduce this estimate to pay for nonoverlapping placement and gravitational lift; its actual mass and energy ledger is reported separately.');
  } else if (mode === 'surface-impact' || mode === 'giant-impact') {
    const localRadius = crater.available ? crater.radiusKm : Math.min(target.radiusKm*.08,Math.max(visitor.radiusKm*3,.01));
    const launchSpeed = Math.min(speed*.1,escape*.25,Math.sqrt(gravityMS2*localRadius*1000)/1000);
    const localVolumeMass = targetDensity*Math.PI*(localRadius*1000)**3/3;
    const budget = .05*coupled, ejectaMass = budget > 0 && launchSpeed > 0 ? Math.min(mt*.01,mi*20,localVolumeMass) : 0;
    const kinetic = Math.min(budget,.5*ejectaMass*(launchSpeed*1000)**2);
    const actualSpeed = ejectaMass > 0 ? Math.sqrt(2*kinetic/ejectaMass)/1000 : 0;
    const global = regime === 'global-devastation' || mode === 'giant-impact', shockSpeed = Math.min(5,speed*.5);
    Object.assign(animation,{fragmentCount:kinetic>0?Math.round(clamp(24+8*Math.log10(Math.max(1,eCM/1e12)),24,160)):0,ejectedMassKg:ejectaMass,remnantMassKg:mt-ejectaMass,remnantRadiusKm:target.radiusKm*Math.cbrt(1-ejectaMass/mt),
      fragmentSpeedKmS:actualSpeed,ejectaSpeedKmS:actualSpeed,kineticBudgetJ:budget,fragmentKineticJ:kinetic,
      maxAftermathSeconds:clamp(Math.max(10,4*actualSpeed*1000/gravityMS2,global?Math.PI*target.radiusKm/Math.max(shockSpeed,.001):10*localRadius/Math.max(shockSpeed,.001)),10,86400),shockSpeedKmS:shockSpeed,flashSeconds:Math.max(.1,2*visitor.radiusKm/Math.max(speed,.001))});
    assumptions.push('Surface ejecta is an illustrative target-mass reservoir bounded by a local cavity volume, 20 projectile masses, and 1% target mass; its kinetic energy is at most 5% of assumed coupled energy. These are contact-scale estimates. The live resolver includes projectile mass in the remnant and resolved debris and adjusts the surviving spherical radius; detailed excavation and vapor phases are unresolved.');
  } else {
    animation.maxAftermathSeconds = clamp(4*contactRadius/Math.max(speed,.001),10,86400);
    animation.flashSeconds = Math.max(.1,contactRadius/Math.max(speed,.001));
  }
  return {
    model:'contact-energy-scale-v1',contactConfirmed:true,bodies:{target,visitor},
    energy:{centreOfMassJ:eCM,targetFrameJ:eTarget,reducedMassKg:reducedMass,totalMassKg:totalMass,tntMegatons:eCM/TNT_MEGATON_J,specificSystemJkg:eCM/totalMass,specificTargetJkg:eCM/mt,coupledJ:coupled,couplingEfficiency:efficiency,angleCouplingFactor:sine*sine,bindingRatio,coupledBindingRatio:coupledRatio,chicxulubScale:eCM/CHICXULUB_J,chicxulubReferenceJ:CHICXULUB_J},
    gravity:{targetBindingJ:binding,escapeKmS:escape,mutualEscapeKmS:mutualEscape,surfaceAccelerationMS2:gravityMS2},
    geometry:{separationKm:separation,contactRadiusKm:contactRadius,relativeSpeedKmS:speed,normalSpeedKmS:Math.max(0,-radialSpeed),impactAngleDeg:angle,outwardNormal:normal,incomingDirection:speed>0?v.map(value=>-value/speed):normal.slice(),centerOfMassOffsetKm:r.map(value=>value*visitorFraction),centerOfMassVelocityOffsetKmS:v.map(value=>value*visitorFraction)},
    outcome:{regime,label,disruptionPlausible,forecast:false},crater,animation,validity:{newtonian:!relativistic,relativisticScreen:relativistic},assumptions,limitations,
    sources:[{label:'Collision outcome scaling (Leinhardt & Stewart)',url:'https://arxiv.org/html/1106.6084v3'},{label:'Rock crater scaling (Collins et al.)',url:'https://spiral.imperial.ac.uk/entities/publication/1ba449a0-eff6-475c-abaf-9c50b38401a0'},{label:'Chicxulub evidence and energy scale (LPI)',url:'https://www.lpi.usra.edu/features/chicxulub/'},{label:'Asteroid facts (NASA)',url:'https://science.nasa.gov/solar-system/asteroids/facts/'}]
  };
}
