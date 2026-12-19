# Live adapter and contact replay verification — 2026-09-25

## Scope

- `Confirmed`: Coordinator owns the production streaming adapter and embedded HTML. This agent added independent deterministic adapter tests and a strict full37-body contact/replay comparison; no production adapter or HTML edits were made by this agent in this task.
- `Confirmed`: Tested adapter SHA256 `4f732efb7d16840b94deae0464f26f79513cc6def5b2830cd675ed772b107543`; numerical engine SHA256 `f745d4fea21bf5c9ea5e5ac0d0836a79fe7c0ec0a2bb54182eb80698d25cab79`.

## Controller tests

`node output/playwright/space-astra-stream-adapter-tests.js` — **75 assertions, 13/13 cases passed** after coordinator fixes.

- `Confirmed`: Pure Node VM tests use a virtual clock, fake worker and exact linear actual/reference states; they require no browser, GPU or expensive numerical integration.
- `Confirmed`: Coverage includes 16ms/512-frame jobs, the physical total-window/320 job cap, adaptive timestep and paired-state continuation, variable worker latency and a 2.9-second stall, monotonic playback bounded by contiguous loaded data, pause/no new work, hidden-first-result recovery, gaps in cached history, no contact overshoot or terminal acceleration, initial-terminal playback, exact-window-end contact, ten-page memory backpressure, sparse90-day checkpoints and bounded paths, uncached seeks, independent actual/reference reconstruction, superseding a pending seek, and replay from the first checkpoint.
- `Confirmed`: Tests exposed terminal playback acceleration and hidden-first-result zero-throughput deadlock. Coordinator fixed both; regressions pass.
- `Confirmed`: Coordinator noticed the exact-total contact status edge. Added test reproduced the failure: contact was relabeled `completed` by the duration-first ternary. Coordinator made contact status take precedence; regression passes.
- `Confirmed`: Synthetic controller tests verify scheduling/state logic, not visual smoothness or physical interpolation accuracy. Browser verification is independently owned by the verification agent.

## Strict Mars contact replay

`node output/playwright/space-astra-mars-contact-replay.js` — **12 assertions passed**.

- `Confirmed`: Used the exact saved `space-astra-mars-strike-30d-grazing-0.9-input-planned.json` with all37 bodies, both actual and visitor-free branches, strict1e−10 relative /0.001km position /1e−10km/s velocity tolerances. All continuation calls preserve original invariant references, exact paired state, elapsed offset and next adaptive timestep.
- `Confirmed`: Compared uninterrupted integration with16ms forward slices and12ms replay slices, both applying the production total-window/320 physical duration cap. The30-day inbound window is shorter than the90-day checkpoint interval; this comparison reconstructs from the initial checkpoint and does not claim a late-checkpoint gravitational-contact test.
- `Confirmed`: Every run reaches **Mars–visitor first contact**, physical radius sum10,389.5km. Surface gap magnitude is below6.3e−9km. Full contact elapsed time is2,573,113.25734665s.
- `Confirmed`: Forward contact differs from uninterrupted by **+1.68e−8 seconds**. Replay differs from forward by **−6.52e−9 seconds**, comfortably inside the adapter's1e−4-second reconstruction guard.
- `Confirmed`: Forward/replay used163/164 slices and10,724/10,721 accepted steps; physical endcaps change the accepted sequence slightly. One-shot used10,620 steps. Max absolute component difference across the paired final state was0.003364563 (mixed position/velocity array, dominated by positions); the test's guarantee is contact pair/time/surface agreement, not bitwise state equality.
- `Confirmed`: Wall times in this shared Node environment: uninterrupted1.290s, forward1.641s, replay1.590s. Maximum measured slices16.247ms and12.564ms. These are measurements, not hard real-time deadlines or browser guarantees.
- `Confirmed`: Detailed artifacts: `output/playwright/space-astra-stream-adapter-test-report.json` and `output/playwright/space-astra-mars-contact-replay-report.json`.

## Thermal checkpoint follow-up

- `Confirmed`: Coordinator added climate wiring to the adapter. Extended the existing deterministic test harness so every synthetic worker result includes independent linear actual/reference temperature histories, paired initial/final temperatures, and frame-major thermal arrays. No production adapter/HTML edits by this agent.
- `Confirmed`: `node output/playwright/space-astra-stream-adapter-tests.js` now passes **114 assertions /17 cases**. All previous75 checks remain passing. Tested source SHA256 `4df047348ac208bec0a19f0d0e2c21ba3ad62b45e1999b9bb15324410b638c14`.
- `Confirmed`: New checks cover forward `climateInitialState` handoff; separate `nextClimateState`; immutability of prior pages/checkpoint temperatures; activated physics/thermal page pairing; all four90-day checkpoint temperatures in a360-day history;80 bytes for four sparse paired thermal states plus the final paired state; and inclusion of thermal arrays in dense-cache byte totals.
- `Confirmed`: A cold seek to225days starts at the180-day sparse orbital **and thermal** checkpoint. Two deliberately partial worker replies at180.25 and180.45days retain their paired temperatures through `seekResume` and the next posted job. Reconstruction pauses at225days without advancing or overwriting the computed future temperature or physics frontier.
- `Confirmed`: A superseded45-day seek discards its thermal continuation and restarts the200-day request at the180-day checkpoint. Replay from reconstructed history carries the cached tail's temperatures, stops under ten-page backpressure, leaves sparse checkpoints/future state unchanged, and schedules no further jobs after pausing.
- `Confirmed`: No adapter defect was found in this thermal follow-up. These tests intentionally use virtual time and synthetic worker results; they validate continuation/controller contracts without numerical climate computation, browser load or GPU work.
