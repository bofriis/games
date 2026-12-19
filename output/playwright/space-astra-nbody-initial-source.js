/* Standalone N-body initial-state adapter for the Sol Atlas catalogue.
 * Does not mutate the atlas or require a library. Distances: km. Speeds: km/s.
 * Caller supplies its existing orbital functions; this is not a new ephemeris.
 *
 * Sources, read 2026-09-25:
 * https://ssd.jpl.nasa.gov/astro_par.html
 * https://ssd.jpl.nasa.gov/sats/phys_par/
 * https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/gm_de440.tpc
 * https://www.nature.com/articles/s41586-019-1033-6 (Bennu GM table)
 * https://ssd.jpl.nasa.gov/planets/approx_pos.html (initial state limitations)
 */
const SOL_ATLAS_NBODY_GM = Object.freeze({
  sun:1.3271244004127942e11,
  mercury:22031.868551, venus:324858.592, earth:398600.435507,
  // Individual planets, NOT their planet-plus-satellite system GMs.
  mars:42828.37362, jupiter:126686531.9, saturn:37931206.23,
  uranus:5793951.3, neptune:6835099.97, pluto:869.3,
  ceres:62.628888644409933, pallas:13.665878145967422,
  vesta:17.288232879171513, eros:4.463e-4, bennu:4.892e-9,
  moon:4902.800118, phobos:.0007087, deimos:.0000962,
  io:5959.91547, europa:3202.71210, ganymede:9887.83275, callisto:7179.28340,
  mimas:2.50349, enceladus:7.21037, tethys:41.21353, dione:73.11607,
  rhea:153.94175, titan:8978.13710, iapetus:120.51511,
  miranda:4.3, ariel:83.5, umbriel:85.1, titania:226.9, oberon:205.3,
  proteus:2.58342, triton:1428.49546
});

function solAtlasRecenterInitialStates(states) {
  const totalGM = states.reduce((sum, item) => sum + item.gm, 0);
  if (!(totalGM > 0)) throw Error('Initial system must contain positive mass');
  const centre = [0,0,0], velocity = [0,0,0];
  for (const item of states) for (let axis=0; axis<3; axis++) {
    centre[axis] += item.positionKm[axis] * (item.gm / totalGM);
    velocity[axis] += item.velocityKmS[axis] * (item.gm / totalGM);
  }
  const shifted = states.map(item => ({ ...item,
    positionKm:item.positionKm.map((x, axis) => x-centre[axis]),
    velocityKmS:item.velocityKmS.map((x, axis) => x-velocity[axis])
  }));
  return { states:shifted, originPositionKm:centre, originVelocityKmS:velocity };
}

function solAtlasNaturalInitialStates({
  bodies, day, orbitalPoint, primaryPhysicalPositionAtDay, primaryVelocityMS,
  gmById = SOL_ATLAS_NBODY_GM,
  balanceSatelliteFamilies = true,
  barycentric = true
}) {
  if (!Number.isFinite(day)) throw Error('A finite initial epoch is required');
  const states = [], byId = new Map();
  // Existing primaryPhysicalPositionAtDay already converts EMB to Earth geocentre.
  for (const body of bodies.filter(body => body.type !== 'Moon')) {
    const gm = gmById[body.id];
    if (!(gm > 0)) throw Error(`Missing individual GM for ${body.id}`);
    const item = {
      id:body.id, name:body.name, parentId:body.parent || null,
      gm, radiusKm:body.radiusKm,
      positionKm:[...primaryPhysicalPositionAtDay(body, day)],
      velocityKmS:primaryVelocityMS(body, day).map(value => value * .001)
    };
    states.push(item); byId.set(item.id, item);
  }
  const relative = new Map(), dtDays=.0001, intervalSeconds=2*dtDays*86400;
  for (const body of bodies.filter(body => body.type === 'Moon')) {
    const gm = gmById[body.id], parent = byId.get(body.parent);
    if (!(gm > 0) || !parent) throw Error(`Missing mass/parent for ${body.id}`);
    const positionKm = orbitalPoint(body, day, null, true);
    const before = orbitalPoint(body, day-dtDays, null, true);
    const after = orbitalPoint(body, day+dtDays, null, true);
    const velocityKmS = after.map((value, axis) => (value-before[axis])/intervalSeconds);
    relative.set(body.id, { positionKm, velocityKmS });
    const item = {
      id:body.id, name:body.name, parentId:body.parent,
      gm, radiusKm:body.radiusKm,
      positionKm:positionKm.map((value, axis) => value+parent.positionKm[axis]),
      velocityKmS:velocityKmS.map((value, axis) => value+parent.velocityKmS[axis])
    };
    states.push(item); byId.set(item.id, item);
  }
  if (balanceSatelliteFamilies) for (const parent of states.filter(item => item.parentId === 'sun')) {
    // Do not repeat the already-applied Earth/Moon barycentre correction.
    if (parent.id === 'earth') continue;
    const children = states.filter(item => item.parentId === parent.id);
    if (!children.length) continue;
    const gmFamily = parent.gm + children.reduce((sum,item) => sum+item.gm, 0);
    const offset = [0,0,0], drift = [0,0,0];
    for (const child of children) for (let axis=0; axis<3; axis++) {
      offset[axis] += relative.get(child.id).positionKm[axis] * child.gm/gmFamily;
      drift[axis] += relative.get(child.id).velocityKmS[axis] * child.gm/gmFamily;
    }
    // This treats the approximate primary fit as the family baseline, a modelling
    // convention: JPL's coarse giant-planet fits are not exact centre ephemerides.
    for (const item of [parent, ...children]) for (let axis=0; axis<3; axis++) {
      item.positionKm[axis] -= offset[axis]; item.velocityKmS[axis] -= drift[axis];
    }
  }
  for (const item of states) {
    if (![...item.positionKm, ...item.velocityKmS, item.radiusKm, item.gm].every(Number.isFinite)) {
      throw Error(`Nonfinite initial state for ${item.id}`);
    }
  }
  return barycentric ? solAtlasRecenterInitialStates(states) : {
    states, originPositionKm:[0,0,0], originVelocityKmS:[0,0,0]
  };
}

/* Append the visitor at its finite incoming boundary, then recenter ALL bodies.
 * q and vInfinity are nominal Sun+visitor two-body parameters, not a guaranteed
 * periapsis under the later full N-body solution. The initial Sun velocity is
 * retained; it must subsequently be integrated just like every other body.
 */
function solAtlasAppendStellarVisitor(states, {
  id='encounter-visitor', name='Passing Sun-like star',
  gm=SOL_ATLAS_NBODY_GM.sun, radiusKm=695700,
  periapsisAU=8, speedInfinityKmS=30, boundaryAU=40,
  inclinationDeg=25, headingDeg=45
} = {}) {
  const sun = states.find(item => item.id === 'sun');
  if (!sun) throw Error('Stellar visitor requires a Sun initial state');
  if (!(periapsisAU > 0 && boundaryAU > periapsisAU && speedInfinityKmS > 0 && gm > 0)) throw Error('Invalid stellar passage');
  const AU=149597870.7, mu=sun.gm+gm, q=periapsisAU*AU, boundary=boundaryAU*AU;
  const a=mu/speedInfinityKmS**2, e=1+q/a, b=Math.sqrt(q*(q+2*a));
  const H=-2*Math.asinh(Math.sqrt((boundary-q)/(2*a*e)));
  const x=q-a*2*Math.sinh(H/2)**2, y=b*Math.sinh(H);
  const hRate=speedInfinityKmS/boundary;
  const vx=-a*Math.sinh(H)*hRate, vy=b*Math.cosh(H)*hRate;
  const h=headingDeg*Math.PI/180, i=inclinationDeg*Math.PI/180;
  const radial=[Math.cos(h),0,Math.sin(h)];
  const along=[-Math.sin(h)*Math.cos(i),Math.sin(i),Math.cos(h)*Math.cos(i)];
  const visitor = { id, name, parentId:null, gm, radiusKm,
    positionKm:radial.map((value,axis) => sun.positionKm[axis]+value*x+along[axis]*y),
    velocityKmS:radial.map((value,axis) => sun.velocityKmS[axis]+value*vx+along[axis]*vy)
  };
  const timeToNominalPeriapsisSeconds=-(a/speedInfinityKmS)*(e*Math.sinh(H)-H);
  return { ...solAtlasRecenterInitialStates([...states,visitor]),
    nominal:{ periapsisAU, speedInfinityKmS, boundaryAU,
      timeToPeriapsisSeconds:timeToNominalPeriapsisSeconds,
      totalDurationSeconds:2*timeToNominalPeriapsisSeconds }
  };
}

if (typeof module !== 'undefined' && module.exports) module.exports = {
  SOL_ATLAS_NBODY_GM, solAtlasRecenterInitialStates,
  solAtlasNaturalInitialStates, solAtlasAppendStellarVisitor
};
