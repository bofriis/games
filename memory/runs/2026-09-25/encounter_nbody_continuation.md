# N-body continuation for the full ±10-year window

## Scope and API

- `Confirmed`: Added a minimal continuation API to the standalone engine. Coordinator owns worker scheduling, bounded browser caches, timeline, and embedding into HTML.
- `Confirmed`: `input.initialState`, when supplied, must contain exactly 12 finite numbers per body in the existing `[actual/baseline][body][x,y,z,vx,vy,vz]` layout. It is copied, not mutated. Body metadata/order must remain unchanged across segments. This preserves the independently evolved visitor-free baseline.
- `Confirmed`: `input.referenceInvariants` accepts the original run's `diagnostics.initialInvariants`; `input.elapsedOffsetSeconds` supplies the elapsed time at this segment start. Nonzero offset without the original reference is rejected. Initial, sampled and final drift are measured relative to that reference, including the barycentre's inertial displacement over offset + local time.
- `Confirmed`: Returned `frameTimes`, `timeSeconds`, `reachedTimeSeconds` and collision/event times remain segment-local. The coordinator adds its offset exactly once. `diagnostics.initialInvariants` remains segment-local; `diagnostics.referenceInvariants` and `diagnostics.elapsedOffsetSeconds` describe the global comparison. Aggregate segment maximumDrift fields using maxima to retain the full run's sampled drift.
- `Confirmed`: Positive-progress step/storage/time-budget results can continue. Surface contact and step-underflow are terminal physical/numerical states. A coordinator must stop on repeated zero progress rather than retry forever.
- `Confirmed`: No tolerance relaxation, new dependency, force-law change, or contact interpolation change was introduced.

## Tests

- `Confirmed`: `node output/playwright/space-astra-nbody-physics.js` passed **81 assertions**. New checks cover three-segment versus monolithic actual/baseline states, exact paired checkpoint preservation, input nonmutation, moving global barycentre, direct global energy/momentum drift checks, baseline-only initial contact, contact restart, malformed checkpoints/references, and repeated storage-limit continuation through the requested endpoint.
- `Confirmed`: Initial new test compared JSON serialization order instead of object equality and failed. Changed that test to `assert.deepStrictEqual`; the invariant content was identical. The solver required no correction for this test failure.
- `Confirmed`: Standalone engine SHA256: `d449a5227e1f3629ccb1be14bf2a7108ebcd3891e8e395b49f21d0eeba5333b2`.

## Full-window benchmark

- `Confirmed`: Started `node output/playwright/space-astra-nbody-streaming-benchmark.js` against the verifier's real UI fixture `output/playwright/space-astra-streaming-input.json`: rogue Jupiter, Sun target, v∞25 km/s, nominal aim 215 solar radii, calendar T0 2027-01-22T16:14Z, requested T−10 years → T+10 years (7,305.12 days).
- `Confirmed`: Uses 90-day local segments with 12,000 retained frames, 12-second wall budget and 450,000 attempted steps per segment; strict original tolerances remain 1e-10 / 0.001 km / 1e-10 km/s. It discards dense frames after extracting the checkpoint, aggregated diagnostics and sampled closest approach.
- `Confirmed`: Runner asserts exact actual/baseline checkpoint continuity, full requested-time completion, T=0 coverage, bounded segment storage and all checked reconstruction tolerances. Full results are recorded separately in `output/playwright/space-astra-nbody-streaming-benchmark-report.json` when the run finishes.

## Completed 20-year result

- `Confirmed`: Full actual-UI fixture completed exactly **7,305.12 days**, T−10 years → T+10 years, in **82 successful segments**. No segment ended on contact or a computation/storage budget. Total **2,508,204 accepted steps**, **352.966 seconds in Node**. This is measured CPU-environment throughput, not a browser performance promise.
- `Confirmed`: Largest retained segment was **9,025 frames / 32,129,000 bytes**; dense data were discarded between segments. The previous whole-run storage cap no longer truncates this continuation calculation.
- `Confirmed`: Maximum original-reference sampled energy residual: actual **1.382011e−13**, baseline **4.853598e−14**. Momentum residual: actual **7.125493e−15**, baseline **4.626710e−15**. Maximum barycentre inertial-line residual: actual **6.925893e−7 km**, baseline **2.622431e−7 km**. These comparisons never reset at chunk boundaries.
- `Confirmed`: Checked **1,775,791 skipped accepted states**. Maximum parent-relative Hermite reconstruction errors: **0.0671049 km** and **0.0001999999645 km/s**, within the unchanged 0.1 km / 0.0002 km/s bounds.
- `Confirmed`: T=0 lies between retained global times 315580350.247603 and 315581354.2194597 seconds. Closest retained Sun–visitor frame has range **147,678,858.281 km** at **T+112398.767 s** (~1.301 days). This is a sampled minimum, not a refined closest-approach event, and demonstrates that many-body closest approach can differ from planned T0.
- `Confirmed`: At the final endpoint, baseline Phobos remains Mars-bound: radius **9281.731861 km**, specific relative energy **-2.283169859141 km²/s²**. This is an endpoint sanity check, not a 20-year convergence claim.
- `Confirmed`: Detailed reproducible result: `output/playwright/space-astra-nbody-streaming-benchmark-report.json`. Runner exited 0 with all full-window assertions passing.
