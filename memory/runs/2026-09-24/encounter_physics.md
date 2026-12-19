# Encounter Lab physics — 2026-09-24

- `Confirmed`: Modified only encounter-owned portions of `space-openai-6.0-astra-ultra.html`; original 5.6 file preserved. No dependencies installed.
- `Confirmed`: Replaced uniform straight-line local transit with the exact Newtonian target-relative two-body hyperbola: configurable arrival v∞, centre periapsis, orbit tilt and periapsis azimuth. Both masses enter GM; hyperbolic Kepler equation gives varying speed and elapsed physical time. Collision trajectories end at the sum of target/visitor radii, not target centre.
- `Confirmed`: Added sourced JPL individual-body GM for planets and all atlas moons; remaining small-body target mass uses an explicitly disclosed 2,000 kg/m³ density estimate.
- `Confirmed`: Solar reaction replaces divergent small-angle impulse with bounded finite-mass two-body scattering, frozen at one epoch, independently for each body and Sun. It includes relative velocity and focused collision radii. It remains a disclosed approximation, not a self-consistent moving-body/N-body integration.
- `Confirmed`: Aftermath uses a universal-variable two-body Kepler solution instead of fixed-step Verlet. Checks energy/angular-momentum conservation; uses analytic first solar contact time for elliptical/hyperbolic trajectories and a parabolic limit. Samples end at first physical solar contact.
- `Confirmed`: Local first contact suppresses all post-impact planetary response/recoil estimates. Contact animation holds the target at the event; replay remains available. Newtonian reaction and contact energy predictions are suppressed when classical peak speed reaches 0.1 c; the UI flags corrections from 0.01 c.
- `Confirmed`: Added four illustrative scenario presets and local JSON export with actual computed epoch, parameters, conic, physical readouts, validity notes, and numerical residuals. Surface contact energy uses reduced mass (centre-of-mass frame), not visitor-only mass for comparable-mass encounters.
- `Confirmed`: Fixed focused number inputs being overwritten by periodic UI refresh. Corrected a duplicate heading/input DOM ID detected by the browser-verification agent; input is now `encounterAzimuth`.
- `Confirmed`: Preview response cache refreshes on configuration/date actions and launch, not every animation frame. UI describes frozen preview; export refreshes an idle preview before serializing its epoch.

## Verification

- `Confirmed`: `node output/playwright/space-astra-physics.js` passes 494 assertions. Tests extract the actual HTML functions, cover circular orbits through 100 periods; elliptic, near-parabolic, parabolic and hyperbolic propagation; energy/angular-momentum conservation; future Sun contact; 48 mass/speed/periapsis combinations (144 sampled states); gravitational focusing identity; finite contact; and momentum-transfer bound.
- `Confirmed`: Inline JavaScript compiled using `new Function(...)` after changes.
- Browser/interaction validation is coordinated independently by `/root/verification`; final results belong in coordinator's day note.

## Sources inspected

- MIT hyperbolic orbits: https://ocw.mit.edu/courses/16-346-astrodynamics-fall-2008/resources/lec_11/
- MIT hyperbolic orbit/deflection lecture: https://ocw.mit.edu/courses/16-50-introduction-to-propulsion-systems-spring-2012/ef7a14782dfa20ad3abeefb779c02fe5_MIT16_50S12_lec4.pdf
- JPL constants/DE440 GM: https://ssd.jpl.nasa.gov/astro_par.html
- JPL individual-body and satellite GM: https://ssd.jpl.nasa.gov/sats/phys_par/
- JPL SPICE universal-variable propagation background: https://naif.jpl.nasa.gov/pub/naif/toolkit_docs/C/cspice/prop2b_c.html (implementation here is dependency-free, not SPICE)

## Limits

- `Confirmed`: Independent frozen-epoch scattering can be poor for slow, distant, strongly deflected or comparable-mass system encounters. UI flags relevant cases, but numerical conservation only validates the Kepler propagator, not this physical approximation.
- `Confirmed`: Atmosphere, fragmentation, structural tides, radiation, magnetism, accretion and relativistic dynamics remain unmodelled. Presets are illustrative and not historical reconstructions.

## Continuous mutual gravity follow-up

- `Confirmed`: Added `encounterMutualState(seconds)` for exact finite-mass target/visitor motion throughout the displayed hyperbola. With visitor mass fraction f, the target displacement from its freely drifting initial baseline is `-f (r(t) - r0 - v0 Δt)` and its velocity change is `-f (v(t) - v0)`. The visitor position is target offset plus relative position. This gives continuous nonzero attraction, displacement and recoil before periapsis.
- `Confirmed`: The helper clamps at the finite displayed start/end, including first contact, and exposes both mutual accelerations and both velocity changes for independent momentum/force validation.
- `Confirmed`: Selected-planet aftermath now begins at the exact finite-exit target displacement and velocity; Sun recoil remains an explicit approximate frame correction when the Sun is not the local target. Sun-selected scenarios use exact finite-exit Sun recoil/displacement in the heliocentric frame correction.
- `Confirmed`: Extended numerical suite currently passes 712 assertions, including pre-periapsis recoil, inverse-square force directions, equal-and-opposite mass-weighted forces, momentum conservation, finite-difference velocity/acceleration, zero visitor mass, finite-contact clamping and first aftermath-sample position continuity.
- `Do not repeat`: Do not assume finite-passage net recoil must be below the full asymptotic recoil. For strongly bent hyperbolas, remote force tails can partly cancel finite-passage momentum transfer.
- `Open question`: Strong encounters may leave substantial visitor acceleration at the finite display exit. Renderer review identified that an independent post-exit Kepler projection must then be suppressed or visibly qualified; coordinator is choosing the suppression boundary.
- `Confirmed`: Resolved the residual-gravity limitation with a conservative gate: `exitFocusingRatio = 2 μ / (r_exit v∞²)`. If it exceeds 0.1, all post-exit Kepler response rows are withheld with the reason "Visitor gravity remains significant at exit". Exact continuous local two-body motion remains available. This gate is a model-suitability heuristic, not a precision guarantee.
- `Confirmed`: Final follow-up suite `node output/playwright/space-astra-physics.js` passes 723 assertions, including the strong residual-gravity gate and Sun-target finite recoil/displacement correction. Original numerical checks remain included.
- `Confirmed`: The local calculation is in the frame of the target's freely drifting initial baseline. Aftermath retains a frozen atlas epoch for the independent system approximation; it does not propagate all planets through the local passage duration.
