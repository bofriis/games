# Small live integration slices — 2026-09-25

## Scope and implementation

- `Confirmed`: User prefers simulation computed while playback runs, without large precomputed batches or stop–go playback. Coordinator owns worker scheduling, adaptive playback/backpressure and rolling buffers. This agent changed only the standalone engine and added numerical checks.
- `Confirmed`: Minimal continuation support is sufficient. The solver now returns `nextStepSeconds`; pass it back through existing `initialStepSeconds` together with both checkpoint branches, original reference invariants and elapsed offset. This retains the adaptive timestep, including after a rejected trial, instead of starting every slice at60 seconds.
- `Confirmed`: Physical contact returns `nextStepSeconds:null`. It remains terminal. Other existing terminal statuses must still be honored by the coordinator.
- `Confirmed`: Minimum permitted wall budget is5ms (previously10ms); requested12–20ms slices are supported. Initial adaptive step may be as small as1e−8s so a tiny resumed step is not silently reset upward. Force law, tolerances, collision localization and planner behavior are unchanged.
- `Confirmed`: Wall budgets are checked between RK trials. A finishing step, result packing, operating-system scheduling or GC can exceed the nominal deadline; this is a cooperative worker slice, not a hard real-time guarantee.
- `Confirmed`: Engine SHA256 `f745d4fea21bf5c9ea5e5ac0d0836a79fe7c0ec0a2bb54182eb80698d25cab79`.

## Verification

Commands actually executed successfully:

- `node output/playwright/space-astra-nbody-physics.js` — **87 assertions passed**.
- `node output/playwright/space-astra-nbody-slices.js` — **20 assertions passed**.
- `node output/playwright/space-astra-impact-planner-tests.js` — **15 assertions passed**, including exact packaged planner full37 Mars-first contact for the30-day fixture.

The slice tests cover84 forced adaptive checkpoints, unchanged accepted/rejected step counts, exact paired handoff, original-reference conservation, recovery after a zero-progress rejected trial, and the global timing/surface location of a contact spanning multiple slices.

## Measured37-body throughput

Thirty-day input, unchanged strict1e−10 /0.001km /1e−10km/s settings,10,301 accepted steps in every run:

| Requested worker budget | Slices | Median wall time | 95th percentile | Maximum | Total |
|---|---:|---:|---:|---:|---:|
|12ms|127|12.147ms|12.240ms|12.791ms|1.546s|
|16ms|94|16.148ms|16.238ms|17.841ms|1.512s|
|20ms|75|20.132ms|20.191ms|20.865ms|1.500s|

- `Confirmed`: Uninterrupted reference took1.470s in the same run.16ms slicing added about2.9% measured overhead. An earlier run measured about3.5%; a persistent incremental-integrator rewrite is not justified by these results.
- `Confirmed`: Every budget preserved all10,301 accepted steps with zero extra rejected steps. Worst parent-relative endpoint difference against the uninterrupted reference was **0.000001375km (~1.375mm)** position and **1.883e−11km/s** velocity. Small clock-summation differences at the final step account for the non-bitwise endpoint.
- `Confirmed`: Timings are Node measurements in this shared environment, not browser/OS performance guarantees. Browser scheduling and visual smoothness remain the UI verifier's responsibility.
- `Confirmed`: Detailed reproducible measurements: `output/playwright/space-astra-nbody-slices-report.json`.
