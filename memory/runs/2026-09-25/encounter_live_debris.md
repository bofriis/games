# Live gravitational debris and secondary contacts

Status: Confirmed pure engine and numerical tests. Coordinator owns production HTML, camera/lifecycle and worker integration. No production edits by this agent.

## User requirement / chosen approach

The new request supersedes the earlier frozen-orbit impact illustration: preserve the user's camera, continue actual mutual gravity after contact, and allow released matter to strike other moving bodies. We reuse the existing validated `simulateNBody` solver, unchanged, for each short live worker slice. Collisions are boundaries between dense-output segments with different body IDs/counts; no interpolation is permitted across a topology boundary.

Created `output/playwright/space-astra-debris-engine-source.js` and `output/playwright/space-astra-debris-engine-tests.js`.

## API

- `createDebrisWorld({bodies, collision:{ids:[a,b]}, timeSeconds:0, fragmentLimit:24, maxBodies:64})` constructs a serializable actual-state world and resolves the specified measured contact. `collision:null` initializes a world without resolving a contact (useful for physical secondary-event tests).
- Input bodies require `id,name,kind,massKg,radiusKm,positionKm,velocityKmS`; optional parentIndex/parentId and natural/fragment metadata are retained.
- `advanceDebrisWorld(world,{durationSeconds,maxWallMs:12})` requests a duration **relative to current world time**, mutates world, and performs exactly one bounded solver call. Returns topology-specific `segments`, newly resolved `events`, post-event `snapshot`, `status`, absolute `reachedTimeSeconds`, relative `advancedSeconds`, and `nextStepSeconds`.
- Segment `frameTimes` are local to `startTimeSeconds`. `frameStates` uses the existing `[frame][actual,duplicate actual][body][xyz,vxyz]` layout; `frameStride`, `bodyIds`, and cloned `bodies` are supplied separately for each segment. The post-contact second branch is explicitly **not** a visitor-free counterfactual.
- Events include absolute world time, physical contact IDs, surface contact position plus separate pair CM position, remnant/fragment IDs, energy and conservation bookkeeping, and `postSnapshot`. Retained event history omits dense postSnapshot data and is capped at 128; total/discarded counts remain available.
- Natural survivors retain identity/mass. Non-disruptive Earth retains `id:earth`, updated physical mass/radius, `renderAsNatural:true`. Disruptive replacement gets `remnant-N`, `renderAsNatural:false`; pieces use `debris-N`. Original source IDs are recorded. Parent relationships are redirected to the new remnant, avoiding stale indices.

## Physics / assumptions

Confirmed implementation:

1. Every resolved piece has positive physical mass, finite radius and GM. All retained natural bodies and pieces interact mutually through the existing adaptive solver; there are no massless visual tracers or frozen planets in this engine.
2. Pair mass, centre of mass and linear momentum are preserved at resolution. Angular momentum not carried by resolved translational motion is recorded as unresolved remnant spin. Spin energy, rotational stability and material mechanics are not modeled; this is bookkeeping, not rigid-body rotation.
3. Fragment positions/velocities derive from measured contact normal and tangential relative velocity. Surface releases form a local cone/cavity footprint; disruptive releases form an anisotropic impact-aligned cloud. Exactly head-on geometry uses a stable orthogonal fallback. No other planet is chosen as an ejecta destination.
4. Finite fragment spheres start separated from remnant, each other and every external body. The release includes its change in pair, self-binding and external gravitational potential. External-potential differences subtract a common CM potential analytically, avoiding large heliocentric-energy cancellation.
5. At most half the explicitly assumed coupled impact energy funds release work plus ejecta kinetic energy. Kinetic energy also respects the earlier scale model's stricter cap (5% coupled for surface, 20% for disruption). A candidate that cannot satisfy geometry or energy constraints is reduced or conservatively coalesced. Coalescence work is reported separately from ejecta work and funded by incoming collision energy. A negative remaining mechanical-energy balance fails explicitly before topology mutation rather than creating energy.
6. Coalescence retains all mass and linear momentum. There are no zero-mass tombstones. At body/fragment/spatial/energy limits, and after two fragmentation generations, the subgrid model coalesces. Stars/gas/compact objects do not become rocky swarms.
7. The unchanged solver determines every subsequent contact and stops its segment there. The resolver updates topology at that measured event; gravity then continues. Bound pieces can fall back naturally. A nearby miss produces no fabricated hit.

Material limitations: Fragment masses, directions and launch speeds are parameterized coarse initial conditions, not hydrodynamic predictions. At most 24 resolved pieces represent an unresolved size spectrum. Uniform-sphere binding/volume and conservative coalescence are approximation choices, not an accurate collision-outcome law. Hit-and-run, shocks, thermal/atmospheric evolution, material strength, spin stability and compact-object relativity are not resolved. Subsequent gravity is physically integrated given these approximate release states.

## Primary research consulted

- [Leinhardt & Stewart 2012](https://arxiv.org/html/1106.6084v3): collisional outcomes depend on mass ratio, angle, speed and material response; pure energy alone is not a universal disruption law.
- [Stewart & Leinhardt 2012, diversity of impact outcomes](https://arxiv.org/abs/1109.4588): perfect merging misses partial accretion and hit-and-run behavior. Our resolution-limit coalescence is explicitly labeled an approximation.
- [Housen & Holsapple 2011, ejecta from impact craters](https://data.boulder.swri.edu/ksinger/Papers/Housen%26Holsapple_2011_Ejecta_from_Impact_craters_Icarus.pdf): ejecta mass and speed distributions depend on geometry and material properties. We do not claim to implement the paper's calibrated empirical model.

## Findings fixed before integration

- A tiny floating tangent residual in nearly head-on collisions initially produced a degenerate basis. A relative tangential-speed threshold now chooses the orthogonal fallback; head-on releases have finite spread in both perpendicular directions.
- The visual-only kinetic budget did not pay all release/structural work. The live engine now computes potential changes and budgets the release explicitly.
- Coalescence potential work is separated from ejecta placement work so a no-fragment event does not falsely appear to exceed a zero ejecta budget.

## Checks actually run

- `node --check output/playwright/space-astra-debris-engine-source.js`: passed.
- `node output/playwright/space-astra-debris-engine-tests.js`: **3,253 checks passed**, approximately 0.09 s in the measured run.
- `node output/playwright/space-astra-debris-independent-tests.js`: **6/6 cases, 598 assertions passed**. This independently authored suite was also rerun after final source changes.

Coverage: small and severe actual-contact release; nonoverlap for every body pair; mass/CM/P and angular ledger; collision-relative energy budgets; input immutability/serialization; boost/translation and oblique rotation invariance; exact duplicate actual branch; topology-specific frame strides; physically curved fragment paths; real secondary contact then continuation; genuine miss; bounded fallback/reaccretion; zero-fragment coalescence; stellar preservation; unchanged complete catalog and solver body cap; one-body inertial continuation.

Measured fixtures:

- Earth plus Chicxulub-class analogue (2.0907e15 kg, 5.5 km radius, 20 km/s normal contact): 24 positive-mass pieces released, Earth retained. In the simple Sun/Earth fixture the bound pieces naturally return; by 106.1155 s there have been 26 total events and only Sun + accreted Earth remain. This is the selected coarse release's computed behavior, not a Chicxulub reconstruction.
- Equal Earth masses at 80 km/s: 24 separated massive pieces plus a remnant. They subsequently accelerate under mutual gravity.
- Independent Earth/Moon/fragment fixture: first Moon–fragment contact at **2610.7887511742188 s**. The 3-body pre-contact segment changes to a 2-body post-accretion state; Earth and Moon then continue. A 6000 km out-of-plane offset is a clean 5000 s miss. Results agree across 12/16 ms slices.
- A captured real 37-body catalog input, changed only to a synthetic touching Earth/visitor state, produces **60 live bodies** (35 other originals + remnant + 24 pieces), below the unchanged 64-body solver limit. All untouched natural IDs/masses, including Moon and Phobos, remain present and advance in a 12 ms-budget solver call.

Frozen source SHA256: `2a0e5837c332083d4cc2ae79000a4a130bae3b4fc7f4c24dbae423ceed30d7fa`.

## Performance / next step

One adaptive solver call per advance; at most 64 bodies, 512 stored frames and 4000 attempted steps per call. Pair force work is O(N²) with this fixed bound. Event history is capped. Dense playback/cache/backpressure and unchanged-camera behavior are coordinator responsibilities; browser verification remains separate.


## Integration audit / final metadata corrections

Read-only reviewed canonical `space-astra-debris-bridge-source.js`, playback source and renderer interaction. Confirmed currentBodies supply the measured physical initial state; GM-to-kg conversion is correct; parent IDs survive topology changes. Init snapshots are post-resolution. Per-segment IDs/stride preserve pre-event history, and playback selects the new topology exactly at measured event time. New masses/radii flow to the render state; the scar normal rotates via a saved body-local vector and current model basis. Automatic start/replay/seek contain no camera setters; View is an explicit action.

Coordinator-requested engine metadata corrections (physical states unchanged):

- `event.positionKm` now aliases `surfaceContactPositionKm = a.position + normal*Ra`, so collision markers are at the contact surface rather than hidden at pair CM. `centreOfMassPositionKm` retains the distinct mass centroid. Added two-surface intersection assertions.
- `bookkeeping.evaluatedAtSeconds` records the time conservation values were calculated. Interpolated playback may carry the previous transition's ledger, so its drift values must not be presented as newly measured at the interpolated time. Mass remains invariant between events.

Reported integration issues corrected by coordinator: post-contact climate comparison needs to exit before accessing now-unavailable baseline positions; merged/removed stars must not continue shining from old catalog positions; export metadata must distinguish actual-only debris from paired pre-contact dynamics. A remaining minor visual approximation was reported: eclipse candidate radii still used catalog rather than live accreted radii, while the body shader already used live radius. This does not affect integrated gravity.

Final syntax check, 3,253 own checks and 598 independent assertions passed after both metadata corrections. Source frozen at the SHA above.

## Per-call storage/step budget continuation review

Confirmed: `step-limit` and `storage-limit` are resumable budget yields, like `time-limit`, when the call made positive progress. Both limits are checked before a new solver step; the accepted `finalState`, reached time, flushed dense frames and positive `nextStepSeconds` are returned. `advanceDebrisWorld` retains this accepted state and the suggested adaptive step. The bridge should reserve fatal handling for `step-underflow` and retain its no-progress guard. No engine source was changed for this review.

Added and executed `node output/playwright/space-astra-debris-budget-resume-tests.js`: **105 assertions passed**. A forced 512-frame cap stopped after 511 steps and resumed in two calls to 100.037 s. A forced 4000-attempt step cap resumed in three calls to 9.2537 s. Every actual and duplicate-actual state component matched exactly across each slice boundary; canonical time had no jump and no collision was introduced. Against uninterrupted reference runs, maximum final discrepancies were 2.32e-12 km and 6.18e-18 km/s. Total bounded test runtime was approximately 0.5 s.

Separate observed edge, reported to coordinator: an artificial fixed 0.1 s maximum step toward exactly 100 s reached 99.9999999999986 s, then reported `step-underflow` on its remaining 1.4e-12 s. The budget-resume test uses non-multiple endpoints to isolate the requested budget behavior; this engine endpoint-rounding guard was not modified or silently treated as a complete reference run.
