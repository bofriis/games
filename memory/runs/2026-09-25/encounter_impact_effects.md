# Contact energy and illustrative impact aftermath

Status: Confirmed pure model and numerical checks; production integration is owned by coordinator.

## Scope / contract

Created `output/playwright/space-astra-impact-effects-model.js`, a dependency-free `impactEffectsModel(input)` requiring `contactConfirmed:true`, two body objects (`id,name,kind,massKg,radiusKm`), and measured visitor-minus-target relative position/velocity in km and km/s. It rejects non-contact, receding, malformed, and nonfinite geometry. Supported body kinds: `rocky`, `gas-giant`, `star`, `compact`.

Returns body metadata, reduced-mass and target-rest-frame energies, TNT equivalent, specific energies, uniform-sphere binding benchmark, escape speeds, angle and outward normal, explicit phenomenological regime, restricted transient crater estimate, and a bounded animation budget. Renderer and coordinator have the exact API. Orbital simulation must remain frozen at actual contact; this module does not produce post-impact N-body states.

## Verified facts and sources

- [Leinhardt & Stewart 2012, equations 1 and 27](https://arxiv.org/html/1106.6084v3): centre-of-mass collision energy is `0.5*reducedMass*vRelative²`; disruption depends on impact angle, mass ratio, material and interacting mass. Uniform-sphere binding is a useful energy comparison, not the paper's calibrated catastrophic disruption criterion. We deliberately do **not** claim to implement that calibrated model.
- [Collins, Melosh & Marcus 2005, equation 21](https://spiral.imperial.ac.uk/bitstreams/8065368c-096c-4787-aab7-cbaf1a7d7277/download): transient solid-rock gravity-regime crater scaling. The code reports a transient cavity only, with conservative guards for size, speed, angle, mass ratio, density and curvature. It does not include atmospheric passage, water, geological layers or final collapse.
- [LPI / David Kring's Chicxulub synthesis](https://www.lpi.usra.edu/features/chicxulub/): roughly 180 km observed crater and order `4.184e23 J` impact-energy scale. The model uses that energy as a comparison, not an extinction threshold.
- [NASA asteroid facts](https://science.nasa.gov/solar-system/asteroids/facts/): Chicxulub is attributed to a large asteroid. The catalog is an asteroid analogue; a specific comet should not be asserted.

## Explicit assumptions and material limitations

- Assumed coupling is `0.25*sin²(angle above tangent)` by default. This is an exposed illustrative choice, not an empirical universal energy efficiency or a survival prediction.
- A ratio of coupled energy to target binding >=1 enables the **plausible-disruption illustration**, not guaranteed complete breakup. Large non-disruptive mass-ratio collisions are described as uncertain giant impacts / accretion / hit-and-run.
- Chicxulub-like energy can devastate an environment while being almost nine orders of magnitude below Earth's gravitational binding energy. Global environmental damage is not equivalent to planetary fragmentation.
- Stars and compact objects never generate rocky-planet fragment swarms. Stellar bodies are retained; fluid dynamics, tides, accretion and radiation are unresolved. Gas giants have no terrestrial crater. Speed >=0.1c or compactness >=0.05 marks formal Newtonian quantities as outside the physical validity screen.
- Surface artwork uses a target ejecta reservoir bounded by local volume, 20 projectile masses and 1% target mass; energy <=5% of assumed coupled energy. Visitor matter remains an unresolved vapor/debris reservoir.
- Disruption artwork assumes an illustrative mixed remnant, at most half combined mass ejected, and escape work plus terminal ejecta kinetic energy <=20% of assumed coupled energy. Equal/opposite fragment pairs around pair centre of mass are recommended to the renderer. This is energy/mass budgeting, not a hydrodynamic trajectory model.
- The physical aftermath clock is compressed into a suggested 20 wall seconds. Physical endpoint is <=86400 seconds; tracer count <=192. No unbounded computation or dependencies.

## Verification actually executed

- `node --check output/playwright/space-astra-impact-effects-model.js` passed.
- `node output/playwright/space-astra-impact-effects-tests.js` passed **90 assertions**.
- Tests cover independently computed energy, reduced-mass and frame symmetry, SI crater expression, geometry, angular scaling, explicit mass/energy budgets, Chicxulub, a tiny comet, Moon-scale impact, equal-Earth severe impact, both stellar directions, star-star contact, gas envelopes, compact/relativistic limits, zero-speed and tangent contact, invalid input, determinism, input immutability and bounded artwork.

Measured examples (scenario inputs, not reconstructions):

| Case | Result |
|---|---|
| Earth + 1e15 kg / 5.5 km radius analogue, 20 km/s at 45° | E_CM = 1.9999999997e23 J; E/U = 8.92097e-10; assumed coupled/U = 1.11512e-10; transient cavity 55.842 km; intact Earth retained |
| Equal Earth masses/radii, 60 km/s at 45° | assumed coupled/U = 2.99688; illustrative combined ejecta 8.04629%; mixed remnant radius 7805.619 km; mass and energy bounds pass |

Catalog suggestion sent to coordinator: the existing 11 km diameter / 1e15 kg analogue implies density ~1435 kg/m³. Choosing 3000 kg/m³ gives mass 2.0907e15 kg and energy ~4.18e23 J at 20 km/s, internally consistent with a representative rocky impactor and the quoted energy scale. This is optional catalog input improvement, not a claim of exact known Chicxulub parameters.

Frozen source SHA256: `86377fc327fac7005a94560e080e4dc05136ef206a7e61b723ed4156d77cf04c`.

## Open questions / next step

Coordinator embeds source and confirms actual-contact wiring; renderer separately verifies drawing and safe timeline behavior. No atmosphere, extinction census, coupled debris gravity, spin/angular-momentum evolution or hydrodynamics is implemented; UI must retain these limitations.

## Integrated bridge review and controller checks

Confirmed read-only review of `space-astra-impact-bridge-source.js` and its HTML hooks:

- Target mass conversion `muKm3S2 * 1e9 / G` correctly converts km³/s² to SI before dividing by G.
- Automatic effects require actual-branch selected-target/visitor contact, a loaded current state, no pending history seek, and displayed time at contact. Merely computing a future contact cannot start the illustration; a different body struck first cannot be presented as the selected target strike.
- Effects update a separate progress/seconds state. Pure tests show physical positions, climate history, selected epoch, and orbital time remain unchanged.
- `rogue-earth` is already treated as a known zero-luminosity visitor by the climate module's dark-body fallback. No new production climate branch is needed. The description explicitly omits intrinsic heat, reflected light, and impact heating; impact-active UI hides the climate HUD.
- Public readout identifies centre-of-mass energy, transient rather than final crater, assumed coupling/binding comparison, schematic damage, and unresolved biology/atmosphere.
- Found a missing `!document.hidden` condition in impact advancement; coordinator patched it. Added a regression check.
- Found renderer engulfment stream always pointed toward visitor, incorrect when the retained star/compact object is the **target**. Renderer agent fixed stream direction and bounded star-target plume scale/lifetime using the smaller contactor. Renderer verification is owned by that agent.
- Announcement discrepancy corrected by coordinator: suppressed automatic playback after paused seek now announces the paused state rather than “Playing”. Coordinator also reran the 36 controller assertions successfully.

Created `output/playwright/space-astra-impact-controller-tests.js` using actual pure model, renderer geometry, bridge and climate functions in a stubbed DOM. Executed `node output/playwright/space-astra-impact-controller-tests.js`: **36 assertions passed**. Covers contact gating, mass conversion, readouts, preserved physical/thermal state, pause/replay/scrub/end/reset, hidden-page pause, drawing-error suppression, explicit impact-intent launch and new visitor routing. No browser or expensive solver benchmarks were run by this agent during the browser agent's verification.

Material caveat: mass/energy-budgeted effects do not solve material mechanics, angular momentum redistribution or debris gravity. Their label must remain illustrative; the original N-body solution ends at first contact.

## Camera-framing regression extension

Coordinator added camera diagnostics and changed physical site close-up / disruption bounds. Updated only the controller test harness with real vector helpers, camera distance, and pan-offset state. Camera-specific tests now execute the actual bridge framing functions, rather than the lifecycle tests' camera stubs.

Executed `node output/playwright/space-astra-impact-controller-tests.js`: **117,684 sampled assertions passed in approximately 0.50 seconds**. This total includes the original 36 lifecycle assertions plus bounded repeated geometry checks:

- Nine surface framing cases (three viewport shapes and three strike normals), 201 progress samples each: site focus and close camera held through progress 0.50; coordinated smooth pullback; whole-target focus from 0.85; camera always outside physical target; minimum tested altitude **475.129 km**. Body radii and crater sizes unchanged.
- Three disruption viewport cases, 101 progress samples each: independently recomputed bounds include all visible bodies, particles and fragments, and exclude the original target/visitor after their hide state. Every sphere fits the conservative framing sphere; camera remains outside every sphere. Late focus matches the moving remnant centre of mass rather than the empty contact origin. Minimum tested remnant clearance **27,732.34 km**.
- Camera diagnostics report finite kilometre values. Frozen physical bodies and model radii remain unchanged by either camera path.

These are deterministic framing-function checks. Actual WebGL appearance and eased camera motion remain browser-agent coverage. No production edits by this agent.
