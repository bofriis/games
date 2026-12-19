# Mercury trail aliasing and tiny difference readouts — 2026-09-25

## Findings from current production source

- `Confirmed`: Before the coordinator's trail correction, `nbodyStreamAppendPaths` sampled the full requested window at480 equal intervals; `writeReactionPath` connected them using `GL.LINE_STRIP`. A±10-year window gives15.219days between vertices. Mercury's87.9691-day orbit receives only5.7802 samples per revolution, a62.2814° angular step even for a circular orbit. The successive polygon orientations create a rosette without any physical precession or incorrect integration.
- `Confirmed`: Independent exact-circle calculation reproduces the defect: chord midpoint radius falls14.4100% inside the true circular orbit, about8.345millionkm for Mercury's nominal radius.128 samples/orbit reduce this circular chord error by about478×. This establishes a rendering-sampling cause without relying on the numerical solver.
- `Confirmed`: `formatKm` rounded any displacement below0.5m to`0 m`, while `formatDeltaV` printed arbitrarily small values with three significant figures. The inconsistent formatter policy alone explains why a tiny exponential velocity could accompany an apparently exact-zero displacement.
- `Confirmed`: More seriously, `updateEncounterPosition` separately differentiated actual and reference AU-scale Hermite polynomials before subtracting velocities. A constant one-ULP spatial translation at60millionkm, identical40km/s endpoint velocities,30-second frame span andu=.13 generated a false difference of−2.3283064e−7m/s. The mathematically correct velocity difference is zero. This is avoidable cancellation in the diagnostic, independent of orbital integration error.

## Bounded numerical checks

`node output/playwright/space-astra-trail-precision-audit.js` — **12 assertions passed**.

- `Confirmed`: Ran three10-day full37-body integrations: zero visitor mass, a distant Halley-mass visitor, and the same visitor with10× tighter tolerances. The controlled visitor starts66.8459AU from the coordinate origin at54.6km/s; this is not a claim to reproduce the screenshot's exact start state.
- `Confirmed`: The catalogue Halley mass2.2e14kg gives GM1.468346e−5km³/s² and a solar mass ratio1.10636e−16. A direct far-distance acceleration estimate is1.53e−22m/s²; over10days its direct velocity/displacement scales are1.32e−16m/s and5.70e−11m. Indirect many-body sensitivity is not included in this simple estimate.
- `Confirmed`: All natural-body actual/reference endpoint states were bitwise identical for the zero-mass and both distant-Halley runs. Thus the physically nonzero distant perturbation is not resolved by this short calculation; it must not be advertised as an exact physical zero.
- `Confirmed`: Default versus tighter **reference** endpoints differed by0.0000273m /8.33e−11m/s for Mercury and0.000242m /2.16e−10m/s for Earth. Excellent convergence in this short fixture does not establish the same error after years or during a close encounter.
- `Confirmed`: Nominal local Mercury scales are about6.79m position and4.84e−6m/s velocity under current tolerances. Stored playback permits100m and0.2m/s reconstruction error for each branch at audited skipped states. These are **not global-error bounds or bounds on the paired difference**; common-mode errors may cancel. Do not use them to claim a precise uncertainty interval.
- `Confirmed`: Three short integrations completed in1.68s Node in the final run. No full20-year benchmark or browser was run.
- `Confirmed`: Detailed report: `output/playwright/space-astra-trail-precision-audit-report.json`.

## Diagnostic helper delivered

At coordinator request, added `output/playwright/space-astra-difference-source.js` with:

```
nbodyHermiteDifference(data,a,b,baselineA,baselineB,dt,u)
  -> {positionKm:[dx,dy,dz], velocityKmS:[dvx,dvy,dvz]}
```

- `Confirmed`: The helper forms paired endpoint differences first and evaluates their small cubic polynomial. Exact endpoints and zero-span snapshots return stored endpoint differences. It does not mutate input or change actual/control trajectories, gravity, initial states or solver tolerances.
- `Confirmed`: Constant translation now gives exactly zero velocity difference rather than the false−2.328e−7m/s result. Some difference information may already have been lost in the stored double-precision endpoints; this helper cannot recover it or improve the solver's intrinsic accuracy.
- `Confirmed`: `node --check output/playwright/space-astra-difference-source.js` passed.
- `Confirmed`: `node output/playwright/space-astra-difference-tests.js` — **48 assertions passed**. Independent analytic cubic differences verify both position and velocity on three axes at six times; identical branches, endpoints, zero-span sampling, no input mutation and the cancellation regression are included.
- `Confirmed`: Source SHA256 `a35eda12065453fb7a6a9347021ff4a77bb1a3afb4a816d20f2b1446c8d96893`; report `output/playwright/space-astra-difference-test-report.json`.

## Formatting recommendation and limits

- `Recommendation`: Show `<1 m` and `<1 mm/s` below those **display** floors instead of contradictory zeros and highly precise exponential noise. Retain raw values only in diagnostics/export if clearly identified as numerical output. Zero/nonzero magnitude alone is not evidence of detectability.
- `Recommendation`: Visible explanation: readouts are rounded; very small differences may be numerical noise. Explicitly avoid calling the floors guaranteed numerical accuracy. Do not hide physical strong perturbations or alter trajectories merely to suppress a readout.
- `Confirmed`: Coordinator owns production trail drawing, embedding the helper and readout formatting. This agent edited only standalone helper/test/report files and this run log. Exact screenshot state and long-run tiny-difference convergence were not independently reproduced; the analytic sampling and cancellation defects were directly demonstrated.
