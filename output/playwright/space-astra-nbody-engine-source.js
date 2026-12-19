/* Standalone Newtonian N-body solver. No DOM, imports, or dependencies.
 * Units: km, s, GM in km^3/s^2. Both branches contain all bodies in input order;
 * baseline excludes the visitor's interactions (its unused baseline path is inertial).
 * Dormand-Prince 5(4) tableau and quartic continuous extension: Dormand/Prince,
 * Shampine; reference https://github.com/scipy/scipy/blob/main/scipy/integrate/_ivp/rk.py
 * frameStates layout: [frame][actual then baseline][body][x,y,z,vx,vy,vz].
 * Hermite playback frames are thinned only after checking reconstruction of every
 * skipped accepted state; sparse sample indices are only for path drawing.
 * Continuation: initialState supplies both branches in the same flattened layout.
 * Optional referenceInvariants and elapsedOffsetSeconds keep conservation checks
 * relative to the original run. Returned times remain local to this segment.
 * For short wall-budget slices, pass returned nextStepSeconds back as
 * initialStepSeconds so an adaptive step (including a rejected trial) is resumed.
 */
function simulateNBody(input, onProgress) {
  const clock = typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
  const wallStart = clock();
  const bodies = input.bodies;
  if (!Array.isArray(bodies) || bodies.length < 2 || bodies.length > 64) throw new Error('Provide 2–64 bodies.');
  const n = bodies.length, branchSize = n * 6, size = branchSize * 2;
  const visitor = Number.isInteger(input.visitorIndex) ? input.visitorIndex : -1;
  if (visitor < -1 || visitor >= n) throw new Error('Invalid visitorIndex.');
  const target = input.targetIndex === undefined ? -1 : input.targetIndex;
  if (!Number.isInteger(target) || target < -1 || target >= n || target >= 0 && (visitor < 0 || target === visitor)) throw new Error('Invalid targetIndex.');
  const positive = (value, fallback, min, max) => Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
  const duration = input.durationSeconds;
  if (!Number.isFinite(duration) || duration < 0 || duration > 86400 * 36525) throw new Error('Invalid durationSeconds.');
  const relativeTolerance = positive(input.relativeTolerance, 1e-8, 1e-12, 1e-3);
  const positionTolerance = positive(input.positionToleranceKm, .001, 1e-12, 100);
  const velocityTolerance = positive(input.velocityToleranceKmS, 1e-8, 1e-13, .01);
  const maxStep = positive(input.maxStepSeconds, 86400, 1e-6, 86400 * 365);
  const maxSteps = Math.floor(positive(input.maxSteps, 30000, 1, 450000));
  const maxFrames = Math.floor(positive(input.maxStoredFrames, 30000, 2, 84000));
  const maxWallMs = positive(input.maxWallMs, 12000, 5, 120000);
  const framePositionTolerance = positive(input.framePositionToleranceKm, .1, 1e-9, 10);
  const frameVelocityTolerance = positive(input.frameVelocityToleranceKmS, 1e-4, 1e-12, .1);
  const maxFrameInterval = positive(input.maxFrameIntervalSeconds, 3600, 1e-4, 86400);
  const thinFrames = input.thinFrames !== false;
  const sampleCount = Math.floor(positive(input.sampleCount, 256, 2, 2048));
  const mu = new Float64Array(n), radius = new Float64Array(n), parents = new Int32Array(n);
  let y = new Float64Array(size);
  for (let i = 0; i < n; i++) {
    const body = bodies[i];
    if (!Number.isFinite(body.muKm3S2) || body.muKm3S2 < 0 || !Number.isFinite(body.radiusKm) || body.radiusKm < 0) throw new Error('Invalid body mass or radius.');
    if (!body.positionKm || !body.velocityKmS || body.positionKm.length !== 3 || body.velocityKmS.length !== 3 || ![...body.positionKm, ...body.velocityKmS].every(Number.isFinite)) throw new Error('Invalid body state.');
    mu[i] = body.muKm3S2; radius[i] = body.radiusKm;
    parents[i] = Number.isInteger(body.parentIndex) && body.parentIndex >= 0 && body.parentIndex < n && body.parentIndex !== i ? body.parentIndex : -1;
    for (let axis = 0; axis < 3; axis++) { y[i * 6 + axis] = body.positionKm[axis]; y[i * 6 + axis + 3] = body.velocityKmS[axis]; }
  }
  y.set(y.subarray(0, branchSize), branchSize);
  if (input.initialState !== undefined) {
    const supplied = input.initialState;
    if ((!Array.isArray(supplied) && !ArrayBuffer.isView(supplied)) || supplied.length !== size || !Array.from(supplied).every(Number.isFinite)) throw new Error('initialState must contain both branches as 12 finite values per body.');
    y.set(supplied);
  }
  const initialState = y.slice();
  // Store in bounded chunks, so short/failed runs do not allocate the full cap.
  const chunkFrames = 256, chunks = [], timeChunks = [];
  let frameCount = 0;
  function storeFrame(time, state) {
    const chunk = Math.floor(frameCount / chunkFrames), offset = frameCount % chunkFrames;
    if (!chunks[chunk]) { chunks[chunk] = new Float64Array(Math.min(chunkFrames, maxFrames - chunk * chunkFrames) * size); timeChunks[chunk] = new Float64Array(chunks[chunk].length / size); }
    chunks[chunk].set(state, offset * size); timeChunks[chunk][offset] = time; frameCount++;
  }
  let anchorState = y.slice(), anchorTime = 0, pendingFrames = [], pendingErrors = {positionKm:0,velocityKmS:0};
  const interpolation = {maximumPositionErrorKm:0,maximumVelocityErrorKmS:0,checkedStates:0};
  function interpolationErrors(candidateTime, candidate) {
    const span = candidateTime - anchorTime;
    let maxPosition = 0, maxVelocity = 0;
    const positionError = new Float64Array(n * 3), velocityError = new Float64Array(n * 3);
    for (const pending of pendingFrames) {
      const u = (pending.time - anchorTime) / span, u2 = u*u, u3 = u2*u;
      const h00=2*u3-3*u2+1,h10=u3-2*u2+u,h01=-2*u3+3*u2,h11=u3-u2;
      const d00=(6*u2-6*u)/span,d10=3*u2-4*u+1,d01=(-6*u2+6*u)/span,d11=3*u2-2*u;
      for(let branch=0;branch<2;branch++){
        for(let body=0;body<n;body++)for(let axis=0;axis<3;axis++){
          const o=branch*branchSize+body*6+axis;
          positionError[body*3+axis]=h00*anchorState[o]+h10*span*anchorState[o+3]+h01*candidate[o]+h11*span*candidate[o+3]-pending.state[o];
          velocityError[body*3+axis]=d00*anchorState[o]+d10*anchorState[o+3]+d01*candidate[o]+d11*candidate[o+3]-pending.state[o+3];
        }
        for(let body=0;body<n;body++){
          const parent=parents[body];let p2=0,v2=0;
          for(let axis=0;axis<3;axis++){
            const ep=positionError[body*3+axis]-(parent>=0?positionError[parent*3+axis]:0);
            const ev=velocityError[body*3+axis]-(parent>=0?velocityError[parent*3+axis]:0);
            p2+=ep*ep;v2+=ev*ev;
          }
          maxPosition=Math.max(maxPosition,Math.sqrt(p2));maxVelocity=Math.max(maxVelocity,Math.sqrt(v2));
        }
      }
    }
    return {positionKm:maxPosition,velocityKmS:maxVelocity};
  }
  function flushPending() {
    if(!pendingFrames.length)return;
    const last=pendingFrames[pendingFrames.length-1];
    interpolation.maximumPositionErrorKm=Math.max(interpolation.maximumPositionErrorKm,pendingErrors.positionKm);
    interpolation.maximumVelocityErrorKmS=Math.max(interpolation.maximumVelocityErrorKmS,pendingErrors.velocityKmS);
    interpolation.checkedStates+=Math.max(0,pendingFrames.length-1);
    storeFrame(last.time,last.state);anchorTime=last.time;anchorState=last.state;
    pendingFrames=[];pendingErrors={positionKm:0,velocityKmS:0};
  }
  function retainStep(time,state) {
    if(!thinFrames){storeFrame(time,state);return;}
    const errors=interpolationErrors(time,state);
    if(pendingFrames.length&&(errors.positionKm>framePositionTolerance||errors.velocityKmS>frameVelocityTolerance||time-anchorTime>maxFrameInterval||pendingFrames.length>=32)){
      flushPending();pendingErrors={positionKm:0,velocityKmS:0};
    }else pendingErrors=errors;
    pendingFrames.push({time,state:state.slice()});
  }
  const pairs = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([i * 6, j * 6, mu[i], mu[j], radius[i] + radius[j], i, j]);
  let evaluations = 0;
  function derivatives(state, out) {
    out.fill(0);
    for (let offset = 0; offset < size; offset += 6) { out[offset] = state[offset + 3]; out[offset + 1] = state[offset + 4]; out[offset + 2] = state[offset + 5]; }
    for (let branch = 0; branch < 2; branch++) {
      const base = branch * branchSize;
      for (let pair = 0; pair < pairs.length; pair++) {
        const p = pairs[pair];
        if (branch && (p[5] === visitor || p[6] === visitor)) continue;
        const a = base + p[0], b = base + p[1];
        const x = state[b] - state[a], yy = state[b + 1] - state[a + 1], z = state[b + 2] - state[a + 2];
        const r2 = x * x + yy * yy + z * z;
        // Trial stages can cross contact; cap only inside the physical surfaces.
        // An accepted trajectory always terminates at the first contact event.
        const safeR2 = Math.max(r2, p[4] * p[4], 1e-24);
        const inverseCube = 1 / (safeR2 * Math.sqrt(safeR2));
        const ga = p[3] * inverseCube, gb = p[2] * inverseCube;
        out[a + 3] += ga * x; out[a + 4] += ga * yy; out[a + 5] += ga * z;
        out[b + 3] -= gb * x; out[b + 4] -= gb * yy; out[b + 5] -= gb * z;
      }
    }
    evaluations++;
  }
  const A = [[], [1/5], [3/40,9/40], [44/45,-56/15,32/9], [19372/6561,-25360/2187,64448/6561,-212/729], [9017/3168,-355/33,46732/5247,49/176,-5103/18656], [35/384,0,500/1113,125/192,-2187/6784,11/84]];
  const B = A[6];
  const E = [35/384-5179/57600,0,500/1113-7571/16695,125/192-393/640,-2187/6784+92097/339200,11/84-187/2100,-1/40];
  const P = [[1,-8048581381/2820520608,8663915743/2820520608,-12715105075/11282082432],[0,0,0,0],[0,131558114200/32700410799,-68118460800/10900136933,87487479700/32700410799],[0,-1754552775/470086768,14199869525/1410260304,-10690763975/1880347072],[0,127303824393/49829197408,-318862633887/49829197408,701980252875/199316789632],[0,-282668133/205662961,2019193451/616988883,-1453857185/822651844],[0,40617522/29380423,-110615467/29380423,69997945/29380423]];
  const stages = Array.from({length:7}, () => new Float64Array(size));
  const scratch = new Float64Array(size), next = new Float64Array(size), errors = new Float64Array(size), dense = new Float64Array(size * 4);
  derivatives(y, stages[0]);
  function trialStep(h) {
    for (let stage = 1; stage <= 6; stage++) {
      const coefficients = A[stage];
      for (let index = 0; index < size; index++) {
        let sum = 0;
        for (let previous = 0; previous < stage; previous++) sum += coefficients[previous] * stages[previous][index];
        scratch[index] = y[index] + h * sum;
      }
      derivatives(scratch, stages[stage]);
    }
    for (let index = 0; index < size; index++) {
      let sum = 0, error = 0;
      for (let stage = 0; stage < 7; stage++) { if (stage < 6) sum += B[stage] * stages[stage][index]; error += E[stage] * stages[stage][index]; }
      next[index] = y[index] + h * sum; errors[index] = h * error;
    }
    let worst = 0;
    // Scale each moon by its parent-relative state, avoiding AU-sized tolerances.
    for (let branch = 0; branch < 2; branch++) for (let body = 0; body < n; body++) {
      const offset = branch * branchSize + body * 6;
      const parent = parents[body] >= 0 ? branch * branchSize + parents[body] * 6 : -1;
      let r2 = 0, v2 = 0, ep2 = 0, ev2 = 0;
      for (let axis = 0; axis < 3; axis++) {
        const position = next[offset + axis] - (parent >= 0 ? next[parent + axis] : 0);
        const velocity = next[offset + axis + 3] - (parent >= 0 ? next[parent + axis + 3] : 0);
        const ep = errors[offset + axis] - (parent >= 0 ? errors[parent + axis] : 0);
        const ev = errors[offset + axis + 3] - (parent >= 0 ? errors[parent + axis + 3] : 0);
        r2 += position * position; v2 += velocity * velocity; ep2 += ep * ep; ev2 += ev * ev;
      }
      const rp = positionTolerance + relativeTolerance * Math.sqrt(r2);
      const rv = velocityTolerance + relativeTolerance * Math.sqrt(v2);
      const local = Math.sqrt((ep2 / (rp * rp) + ev2 / (rv * rv)) / 6);
      if (!Number.isFinite(local)) return Infinity;
      worst = Math.max(worst, local);
    }
    return worst;
  }
  function buildDense(h) {
    for (let index = 0; index < size; index++) for (let power = 0; power < 4; power++) {
      let sum = 0;
      for (let stage = 0; stage < 7; stage++) sum += stages[stage][index] * P[stage][power];
      dense[index * 4 + power] = h * sum;
    }
  }
  function denseState(fraction) {
    const state = new Float64Array(size);
    for (let index = 0; index < size; index++) {
      const offset = index * 4;
      state[index] = y[index] + fraction * (dense[offset] + fraction * (dense[offset + 1] + fraction * (dense[offset + 2] + fraction * dense[offset + 3])));
    }
    return state;
  }
  const evaluatePolynomial = (coefficients, x) => { let value = 0; for (let i = coefficients.length - 1; i >= 0; i--) value = value * x + coefficients[i]; return value; };
  function polynomialRoots(coefficients) {
    let scale = 0;
    for (const value of coefficients) scale = Math.max(scale, Math.abs(value));
    if (!scale) return [];
    const c = coefficients.map(value => value / scale);
    while (c.length > 1 && Math.abs(c[c.length - 1]) < 1e-14) c.pop();
    if (c.length === 1) return [];
    if (c.length === 2) { const root = -c[0] / c[1]; return root > 0 && root < 1 ? [root] : []; }
    const derivative = c.slice(1).map((value,index) => value * (index + 1));
    const boundaries = [0,...polynomialRoots(derivative),1], roots = [];
    for (let i = 0; i < boundaries.length - 1; i++) {
      let low = boundaries[i], high = boundaries[i + 1];
      let left = evaluatePolynomial(c, low), right = evaluatePolynomial(c, high);
      if (low > 0 && Math.abs(left) < 1e-12) roots.push(low);
      if (left * right >= 0) continue;
      for (let iteration = 0; iteration < 48; iteration++) {
        const middle = (low + high) / 2, value = evaluatePolynomial(c, middle);
        if (left * value <= 0) { high = middle; right = value; } else { low = middle; left = value; }
      }
      roots.push((low + high) / 2);
    }
    return roots.sort((a,b)=>a-b).filter((value,index,array)=>!index || value-array[index-1]>1e-10);
  }
  // Measure the actual target approach from the solver's continuous extension,
  // independently of sparse drawing paths and stored Hermite playback frames.
  let targetApproach = null;
  function recordTargetApproach(time, h=0, endFraction=0) {
    if (target < 0) return;
    const a=target*6,b=visitor*6;
    const relative=Array.from({length:6},(_,axis)=>[y[b+axis]-y[a+axis],...Array.from({length:4},(_,power)=>h?dense[(b+axis)*4+power]-dense[(a+axis)*4+power]:0)]);
    const radial=new Array(8).fill(0);
    for(let axis=0;axis<3;axis++)for(let j=0;j<5;j++)for(let k=1;k<5;k++)radial[j+k-1]+=relative[axis][j]*relative[axis][k]*k;
    const variableBound=radial.slice(1).reduce((sum,value,index)=>sum+Math.abs(value)*endFraction**(index+1),0);
    const roots=h&&Math.abs(radial[0])<=variableBound?polynomialRoots(radial).filter(f=>f<=endFraction):[];
    for(const fraction of [0,...roots,endFraction]) {
      const position=relative.slice(0,3).map(c=>evaluatePolynomial(c,fraction));
      const distanceKm=Math.hypot(...position);
      if(targetApproach && distanceKm>=targetApproach.distanceKm)continue;
      const velocity=relative.slice(3).map(c=>evaluatePolynomial(c,fraction));
      targetApproach={timeSeconds:time+h*fraction,distanceKm,surfaceGapKm:distanceKm-radius[target]-radius[visitor],
        relativeSpeedKmS:Math.hypot(...velocity),radialSpeedKmS:distanceKm?position.reduce((sum,value,index)=>sum+value*velocity[index],0)/distanceKm:0};
    }
  }
  function firstContact(h, initialOnly) {
    let first = null;
    for (let branch = 0; branch < 2; branch++) {
      const base = branch * branchSize;
      for (let pairIndex = 0; pairIndex < pairs.length; pairIndex++) {
        const pair = pairs[pairIndex], R = pair[4];
        if (R <= 0 || (branch && (pair[5] === visitor || pair[6] === visitor))) continue;
        const a = base + pair[0], b = base + pair[1];
        const x = y[b]-y[a], yy=y[b+1]-y[a+1], z=y[b+2]-y[a+2];
        if (x*x+yy*yy+z*z <= R*R*(1+1e-12)) return {fraction:0,branch,pair:[pair[5],pair[6]],contactDistanceKm:R};
        if (initialOnly) continue;
        // Conservative swept interval bound from the quartic coefficients.
        let lowerSquared = 0;
        for (let axis = 0; axis < 3; axis++) {
          const initial = y[b+axis]-y[a+axis];
          let extent = 0;
          for (let power = 0; power < 4; power++) extent += Math.abs(dense[(b+axis)*4+power]-dense[(a+axis)*4+power]);
          const lower = Math.max(0,Math.abs(initial)-extent); lowerSquared += lower*lower;
        }
        if (lowerSquared > R*R) continue;
        const vectors = Array.from({length:3},(_,axis)=>[y[b+axis]-y[a+axis],...Array.from({length:4},(_,power)=>dense[(b+axis)*4+power]-dense[(a+axis)*4+power])]);
        const radialDerivative = new Array(8).fill(0);
        for (const v of vectors) for (let j=0;j<5;j++) for (let k=1;k<5;k++) radialDerivative[j+k-1] += v[j]*v[k]*k;
        const gap = fraction => {
          let squared=0;
          for(const v of vectors){const value=evaluatePolynomial(v,fraction);squared+=value*value;}
          return squared-R*R;
        };
        const limits=[0,...polynomialRoots(radialDerivative),1];
        for(let interval=1;interval<limits.length;interval++){
          let low=limits[interval-1],high=limits[interval];
          if(gap(high)>R*R*1e-11)continue;
          for(let iteration=0;iteration<52;iteration++){const middle=(low+high)/2;if(gap(middle)>0)low=middle;else high=middle;}
          const fraction=(low+high)/2;
          if(!first||fraction<first.fraction)first={fraction,branch,pair:[pair[5],pair[6]],contactDistanceKm:R};
          break;
        }
      }
    }
    return first;
  }
  function invariants(state, branch) {
    const base=branch*branchSize, momentum=[0,0,0], angular=[0,0,0], weightedPosition=[0,0,0];
    let kinetic=0,potential=0,mass=0,momentumScale=0,angularScale=0;
    for(let body=0;body<n;body++){
      if(branch&&body===visitor)continue;
      const o=base+body*6,m=mu[body],x=state[o],yy=state[o+1],z=state[o+2],vx=state[o+3],vy=state[o+4],vz=state[o+5];
      mass+=m;kinetic+=.5*m*(vx*vx+vy*vy+vz*vz);momentumScale+=m*Math.hypot(vx,vy,vz);
      const h=[yy*vz-z*vy,z*vx-x*vz,x*vy-yy*vx];angularScale+=m*Math.hypot(...h);
      for(let axis=0;axis<3;axis++){momentum[axis]+=m*state[o+3+axis];weightedPosition[axis]+=m*state[o+axis];angular[axis]+=m*h[axis];}
    }
    for(const pair of pairs){if(branch&&(pair[5]===visitor||pair[6]===visitor))continue;const a=base+pair[0],b=base+pair[1];const distance=Math.hypot(state[b]-state[a],state[b+1]-state[a+1],state[b+2]-state[a+2]);if(distance>0)potential-=pair[2]*pair[3]/distance;}
    return {energy:kinetic+potential,energyScale:Math.max(Math.abs(kinetic),Math.abs(potential),1e-100),momentum,angularMomentum:angular,momentumScale:Math.max(momentumScale,Math.sqrt(Math.abs((kinetic+potential)*mass)),1e-100),angularScale:Math.max(angularScale,1e-100),barycentreKm:weightedPosition.map(value=>mass?value/mass:0),barycentreVelocityKmS:momentum.map(value=>mass?value/mass:0)};
  }
  const initialInvariants=[invariants(y,0),invariants(y,1)];
  const elapsedOffset = input.elapsedOffsetSeconds === undefined ? 0 : input.elapsedOffsetSeconds;
  if (!Number.isFinite(elapsedOffset) || elapsedOffset < 0) throw new Error('Invalid elapsedOffsetSeconds.');
  if (elapsedOffset > 0 && input.referenceInvariants === undefined) throw new Error('An elapsed offset requires original referenceInvariants.');
  let referenceInvariants = initialInvariants;
  if (input.referenceInvariants !== undefined) {
    const supplied = input.referenceInvariants;
    if (!Array.isArray(supplied) || supplied.length !== 2) throw new Error('Provide referenceInvariants for both branches.');
    referenceInvariants = supplied.map(original => {
      const result = {};
      for (const field of ['energy','energyScale','momentumScale','angularScale']) {
        if (!original || !Number.isFinite(original[field]) || (field !== 'energy' && original[field] <= 0)) throw new Error('Invalid reference invariant scalar.');
        result[field] = original[field];
      }
      for (const field of ['momentum','angularMomentum','barycentreKm','barycentreVelocityKmS']) {
        const vector = original[field];
        if (!vector || vector.length !== 3 || !Array.from(vector).every(Number.isFinite)) throw new Error('Invalid reference invariant vector.');
        result[field] = Array.from(vector);
      }
      return result;
    });
  }
  const maximumDrift=[{energy:0,momentum:0,angularMomentum:0,barycentreKm:0},{energy:0,momentum:0,angularMomentum:0,barycentreKm:0}];
  function recordDrift(state,time){
    for(let branch=0;branch<2;branch++){
      const original=referenceInvariants[branch],current=invariants(state,branch),d=maximumDrift[branch];
      d.energy=Math.max(d.energy,Math.abs(current.energy-original.energy)/original.energyScale);
      d.momentum=Math.max(d.momentum,Math.hypot(...current.momentum.map((v,i)=>v-original.momentum[i]))/original.momentumScale);
      d.angularMomentum=Math.max(d.angularMomentum,Math.hypot(...current.angularMomentum.map((v,i)=>v-original.angularMomentum[i]))/original.angularScale);
      d.barycentreKm=Math.max(d.barycentreKm,Math.hypot(...current.barycentreKm.map((v,i)=>v-original.barycentreKm[i]-original.barycentreVelocityKmS[i]*(elapsedOffset+time))));
    }
  }
  recordDrift(y,0);
  recordTargetApproach(0);
  storeFrame(0,y);
  let time=0,accepted=0,rejected=0,attempts=0,status='completed',event=firstContact(0,true),maxAcceptedError=0;
  let h=Math.min(maxStep,positive(input.initialStepSeconds,Math.min(60,duration||60),1e-8,maxStep),duration||maxStep);
  let lastProgress=wallStart;
  if(event)status='contact';
  while(time<duration&&!event){
    if(attempts>=maxSteps){status='step-limit';break;}
    if(frameCount>=(thinFrames?maxFrames-1:maxFrames)){status='storage-limit';break;}
    if(clock()-wallStart>=maxWallMs){status='time-limit';break;}
    h=Math.min(h,maxStep,duration-time);
    if(h<Math.max(1e-8,Math.abs(time)*Number.EPSILON*32)){status='step-underflow';break;}
    const error=trialStep(h);attempts++;
    if(error>1){h*=Math.max(.1,.9*Math.pow(error,-.2));rejected++;continue;}
    buildDense(h);
    event=firstContact(h,false);
    recordTargetApproach(time,h,event?event.fraction:1);
    if(event){
      time+=h*event.fraction;y=denseState(event.fraction);accepted++;retainStep(time,y);status='contact';break;
    }
    time+=h;y.set(next);accepted++;maxAcceptedError=Math.max(maxAcceptedError,error);
    retainStep(time,y);stages[0].set(stages[6]);
    if(accepted%64===0)recordDrift(y,time);
    const now=clock();
    if(typeof onProgress==='function'&&now-lastProgress>300){onProgress({timeSeconds:time,reachedTimeSeconds:time,durationSeconds:duration,requestedDurationSeconds:duration,acceptedSteps:accepted,steps:accepted,frameCount});lastProgress=now;}
    h*=error===0?5:Math.min(5,Math.max(.2,.9*Math.pow(error,-.2)));
  }
  if(thinFrames)flushPending();
  recordDrift(y,time);
  // Flatten once for efficient transfer from a worker. Parent may transfer buffers.
  const frameTimes=new Float64Array(frameCount),frameStates=new Float64Array(frameCount*size);
  let copied=0;
  for(let chunk=0;chunk<chunks.length;chunk++){
    const count=Math.min(chunkFrames,frameCount-copied);
    frameTimes.set(timeChunks[chunk].subarray(0,count),copied);frameStates.set(chunks[chunk].subarray(0,count*size),copied*size);copied+=count;
  }
  const pathSampleIndices=new Uint32Array(Math.min(sampleCount,frameCount));
  for(let i=0;i<pathSampleIndices.length;i++)pathSampleIndices[i]=Math.round(i*(frameCount-1)/Math.max(1,pathSampleIndices.length-1));
  if(event){event.timeSeconds=time;event.ids=event.pair.map(index=>bodies[index].id);event.branch=event.branch?'baseline':'actual';delete event.fraction;}
  return {
    status,complete:status==='completed'&&time>=duration,timeSeconds:time,reachedTimeSeconds:time,requestedDurationSeconds:duration,steps:accepted,targetApproach,
    nextStepSeconds:event?null:Math.min(maxStep,h),
    bodyIds:bodies.map(body=>body.id),bodyCount:n,visitorIndex:visitor,frameStride:size,frameCount,frameTimes,frameStates,pathSampleIndices,
    finalState:y.slice(),initialState,contact:event,collision:event,sampleIndices:pathSampleIndices,
    diagnostics:{method:'Dormand–Prince 5(4), coupled Newtonian gravity, paired visitor-free baseline',acceptedSteps:accepted,rejectedSteps:rejected,forceEvaluations:evaluations,maxAcceptedScaledError:maxAcceptedError,relativeTolerance,positionToleranceKm:positionTolerance,velocityToleranceKmS:velocityTolerance,maximumDrift,interpolation:{...interpolation,positionToleranceKm:framePositionTolerance,velocityToleranceKmS:frameVelocityTolerance,retainedFrames:frameCount,skippedAcceptedSteps:accepted+1-frameCount},initialInvariants,referenceInvariants,elapsedOffsetSeconds:elapsedOffset,finalInvariants:[invariants(y,0),invariants(y,1)],wallMs:clock()-wallStart,storedBytes:frameTimes.byteLength+frameStates.byteLength}
  };
}
if(typeof module!=='undefined'&&module.exports)module.exports={simulateNBody};
