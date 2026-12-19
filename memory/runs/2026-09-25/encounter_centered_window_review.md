# Centred encounter window review — 2026-09-25

## Scope and changes

- `Confirmed`: Reviewed the coordinator's proposal to interpret the selected atlas date as nominal/planned local two-body periapsis T0 and run the N-body experiment from T0−H to T0+H.
- `Confirmed`: Did not edit the HTML. At coordinator request, raised only the standalone engine's hard caps from 60,000 to 84,000 retained frames and from 300,000 to 450,000 attempted steps. Merely raising caller options without these engine changes would otherwise silently clamp the two-year request.
- `Confirmed`: New standalone engine SHA256: `efac366183df9c0a197567d66b60dd46a02c185359a868171d1e8fd90faae98d`. Coordinator must synchronize this into the embedded worker source.

## Physics/epoch review

- `Confirmed`: Correct initialization samples every natural body's position and velocity while the temporary atlas date is T0−H, resolves giant-family reflex at that same date once, removes the same solar-system centre-of-mass velocity from every natural body, and only then adds the visitor's target-relative hyperbolic state at t=−H to the corrected target state.
- `Confirmed`: Earth already has the lunar barycentre correction and must not receive the giant-family correction a second time.
- `Confirmed`: Restoring the base atlas date to T0 after capturing initial positions, velocities and rotation models preserves the atlas. Active encounter calendar time must be `input.startEpochDay + elapsedSeconds/86400`, not nominal T0 plus elapsed time.
- `Confirmed`: Flagged the observer-desk epoch calculation as another consumer requiring the start-epoch correction. Flagged idle visitor preview and old finite-boundary duration/path readouts as requiring the same −H origin.
- `Confirmed`: T0 is nominal, not guaranteed actual closest approach. For Sun-target stellar flybys the many-body deviation should be modest. For planetary/moon targets over long half-windows, parent gravity bends the target orbit substantially: a local two-body aim can miss that body by a large amount. The UI should not imply the difference is merely a small timing shift.
- `Confirmed`: Physical surface contact and explicit computational limits may stop before T0 or before T0+H. They must remain visibly incomplete windows; the time axis must not silently rescale them into a completed symmetric encounter.

## Verification actually performed

- `Confirmed`: `node output/playwright/space-astra-nbody-physics.js` passes all **50** assertions after the hard-cap change.
- `Confirmed`: Ran the 37-body strict configuration for **730.512 days** after relocating the stellar visitor to the exact local hyperbolic state at **T−365.256 days**. The original natural-body fixture epoch was reused for this capacity benchmark; it does not verify the coordinator's separate temporary-date adapter.
- `Confirmed`: Two-year benchmark **completed**, with **250,809 accepted steps**, **73,241 retained frames**, **29.651 seconds Node runtime**, and **260,737,960 stored bytes**.
- `Confirmed`: Checked **177,569** skipped accepted states; maximum parent-relative Hermite error **0.0668784 km** position and **0.0001999995 km/s** velocity, within the configured bounds.
- `Confirmed`: Maximum sampled actual/baseline energy drift **7.8907e-14 / 1.9468e-14**. Actual barycentre inertial-line residual **0.00008937 km**.
- `Confirmed`: Closest saved Sun–visitor frame was approximately **T−0.009894 days** at **149,671,008 km**. This is a sampled minimum, not a refined continuous closest-approach event.
- Benchmark artifact: `output/playwright/space-astra-nbody-centered2y-review-report.json`.

## Bounded resource implication

- `Confirmed`: A representative two-year run stores approximately **261 MB** of trajectory buffers; flattening chunk storage briefly requires roughly twice that buffer memory. The proposed caps bound output to approximately **299 MB** for 37 bodies. Worker runtime is environment-dependent; Node timing is not a browser performance guarantee. Harder/longer scenarios may still truncate explicitly.

## Final adapter source review

Confirmed: read the completed `launchEncounter`, `nbodyInitialInput`, `configureEncounterGeometry`, interpolation/clock helpers, timeline handlers, JSON export and observation/shader epoch callers. Natural positions, finite-difference velocities, family reflex corrections and initial spin matrices are sampled at T0−H; the enclosing `try/finally` restores atlas T0. Visitor starts from `encounterLocalState(-H)`. Elapsed solver time remains nonnegative; signed UI/export subtract H, while physical calendar callers use startEpochDay+elapsed. The T=0 button selects 0.5 and is unavailable if partial computation stops before H. No blocker found in this bounded source review. Browser interaction verification belongs to the verification agent.

Confirmed: extracted `nbodyEngineSource` in the HTML and compared its trimmed text with the standalone engine. Exact match, standalone SHA256 `efac366183df9c0a197567d66b60dd46a02c185359a868171d1e8fd90faae98d`.
