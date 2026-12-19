# Fully coupled N-body Encounter Lab engine — 2026-09-25

## Scope

- `Confirmed`: Implemented the self-contained, dependency-free `simulateNBody(input, onProgress)` engine in `output/playwright/space-astra-nbody-engine-source.js`. Coordinator embeds this function in the HTML worker and owns initial conditions, UI, timeline and rendering.
- `Confirmed`: All input natural bodies and visitor exert pairwise Newtonian gravity and move dynamically. A second simultaneously integrated branch excludes visitor interactions; it is a genuine coupled baseline, not frozen Kepler paths. Baseline visitor position is inertial and unused.
- `Confirmed`: Adaptive Dormand–Prince 5(4), with each body's error scaled to its parent-relative position/velocity, prevents AU-sized coordinates from hiding moon errors. FSAL stage reuse reduces force evaluations. Position and velocity are doubles throughout integration.
- `Confirmed`: All first physical surface contacts are detected, including collisions that cross and leave a body between step endpoints. Quartic RK dense output, a conservative swept interval bound, polynomial extrema and bracketed roots locate the earliest actual or baseline contact. Integration stops before any post-collision dynamics. Trial-stage force evaluation is capped only within overlapping physical radii to avoid singular evaluation during event localization.
- `Confirmed`: Step, wall-time, storage and numerical-underflow limits return explicit incomplete status and attained physical time. No truncated run is labelled completed.

## Playback storage

- `Confirmed`: Full double-precision paired endpoint states are stored in the layout `[frame][actual/baseline][body][x,y,z,vx,vy,vz]`. Frames are thinned only when Hermite reconstruction of every skipped accepted state satisfies the selected parent-relative position and velocity thresholds. Final, contact and budget-ending states are retained.
- `Confirmed`: Adopted representative configuration: relative tolerance 1e-10, absolute position tolerance 0.001 km, absolute velocity tolerance 1e-10 km/s; playback bounds 0.1 km and 0.0002 km/s; 200,000 attempted-step budget, 38,000 retained-frame budget, 30,000 ms wall budget.
- `Confirmed`: Frame storage is bounded in chunks and flattened for transferable worker buffers. Stored output memory is approximately 3,552 bytes per frame for 37 bodies plus frame times; temporary flattening can briefly require roughly twice the final buffer memory.

## Verification

Commands actually executed:

- `node output/playwright/space-astra-nbody-physics.js`: **50 assertions passed**. Finite-mass binary closure, three-body equilateral analytic solution, energy/momentum/angular momentum/barycentre conservation, mass-dependent attraction before passage, independently integrated baseline, convergence with tighter tolerances, high-speed tunneling, grazing contact, initial overlap, curved gravitational contact convergence, explicit budgets, deterministic output, and independent reconstruction of every skipped state.
- `node output/playwright/space-astra-nbody-benchmark.js`: **passed**. Uses the saved 37-body representative input fixture and produces `output/playwright/space-astra-nbody-benchmark-report.json`.
- `shasum -a 256 output/playwright/space-astra-nbody-engine-source.js`: `07159746bab58e4d4a946a8e655f17dcb01fd1d49c43b2d0bd794cbe42ca0863`.

Measured representative results:

- `Confirmed`: Full 365.256-day Sun-like-star scenario completed in **17.715 seconds in Node**, with **125,405 accepted steps**, **36,620 retained frames** and **130,367,200 stored bytes**. Runtime is environment-specific, not a browser performance guarantee.
- `Confirmed`: Every one of **88,786 skipped states** was checked; maximum parent-relative playback reconstruction error was **0.066879 km** position and **0.000199999 km/s** velocity.
- `Confirmed`: Thirty-day independent audit checked all **10,302 full-resolution frames** against the thinned representation, meeting the configured bounds. Thinning leaves solver steps and final physical state unchanged.
- `Confirmed`: Thirty-day baseline Phobos position differed by **0.679589 km**, and velocity by **0.000155609 km/s**, versus a tighter 1e-11/0.0001 km/1e-11 km/s reference. This checks small-moon fidelity independently of global invariants.
- `Confirmed`: Across the full year, baseline Phobos radius stayed between **9,236.489 and 9,521.065 km**; maximum relative change in its Mars-relative specific orbital energy was **2.888512e-6**. The baseline still includes physical perturbations from other bodies.
- `Confirmed`: Maximum sampled total-energy drift was **5.643669e-14** in the visitor branch and **1.610167e-14** in the baseline. Actual-branch momentum drift was **3.212960e-14**, angular-momentum drift **9.383828e-14**; centre-of-mass inertial-line residual was **0.000024168 km**. Conservation metrics are sampled every 64 accepted steps and at the final state.

## Findings and decisions

- `Do not repeat`: Relaxing relative integration tolerance to 3e-7 saved storage but allowed 0.79% baseline Phobos specific-energy drift over a year; excellent global conservation hid the tiny moon's error. Rejected that default.
- `Confirmed`: Tight integration with validated playback thinning is preferable to loosening the physical solver to fit memory. The selected middle setting improves thirty-day Phobos convergence from roughly 18 km to 0.68 km compared with the earlier 1e-9 / 0.01 km / 1e-8 km/s setting.
- `Confirmed`: This is Newtonian point-mass gravity outside spherical finite radii. It does not model deformation, tidal breakup, atmospheres, radiation, relativistic dynamics or post-contact mergers. Numerical conservation does not establish ephemeris or real-event predictive accuracy.

## Source inspected

Dormand–Prince tableau and continuous-extension reference: https://raw.githubusercontent.com/scipy/scipy/main/scipy/integrate/_ivp/rk.py . The engine is independently implemented JavaScript with no SciPy or external runtime dependency.
