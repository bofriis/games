# Surface strike targeting — 2026-09-25

## Requirement and diagnosis

- `Confirmed`: The previous initializer translates a target-relative hyperbola from the target state at T−H. It is not an intercept solver for a planet which curves around the Sun and responds to the visitor. The prior centered-window review already identified potentially large planetary misses over long windows.
- `Confirmed`: The reported fixture is white dwarf (0.6 solar masses), Mars, v∞70 km/s, initial aim0.5 Mars radii, ±10 years. The verifier captured exact inputs in `space-astra-mars-strike-input.json`, plus correct distinct-epoch ±30-day and ±1-day fixtures.
- `Superseded`: A backward contact-conditioned history is physically coherent, but changes the natural initial Solar System state and requires a separate baseline construction. Coordinator selected shooting to preserve all original natural states at T−H.

## Implemented pure planner

- `Confirmed`: New self-contained `planNBodyImpact(input,onProgress)` in `output/playwright/space-astra-impact-planner-source.js`; it uses `simulateNBody` from the same worker scope. Coordinator owns embedding and UI.
- `Confirmed`: Keeps Sun, eight planets, Moon, selected target/parent and visitor. Omitted moons have their mass, position and momentum collapsed into their parent's family barycentre for guidance. The final full input preserves every original natural body and velocity exactly; only the visitor's launch position changes.
- `Confirmed`: Three-dimensional finite-difference Newton shooting uses the visitor–target position at H, bounded corrections and backtracking. Every reduced trial retains physical first-contact detection. Target contact is provisional guidance success; unrelated contact or an unfinished trial is never treated as a completed H endpoint.
- `Confirmed`: For a massive, extended visitor targeting a planet with moons, a bounded second correction guides the osculating periapsis toward0.9×sum of physical radii. It derives q from valid states up to contact; it never propagates through a body. This grazing refinement helps prevent a deep aimed strike from accreting a moon before reaching the planet.
- `Confirmed`: Budgets are14 Newton iterations,100 evaluations,30 seconds total,≤5 seconds per reduced solve, plus at most6 bounded grazing iterations within the same total evaluation/time limits. Progress is emitted for every trial. Input is not mutated.
- `Confirmed`: Return includes `success`, `plannedPositionKm`, `evaluations`, `reducedBodyCount`, `elapsedMs`, `predictedContactTimeSeconds`, explicit `status`/`reason`, `grazingRefinement`, and always `verified:false`, `requiresFullModelValidation:true`. Only a subsequent full37 actual contact can verify the selected target.

## Executed checks

- `Confirmed`: `node output/playwright/space-astra-impact-planner-tests.js`: **11 assertions passed**. Real reduced-model contact, nonmutation, deterministic repeated result, progress, collapsed model metadata, explicit incomplete-trial/unrelated-contact failure and input validation.
- `Confirmed`: Initial ±10-year reduced prototype found a Mars surface contact in29 solves /3.906 seconds Node. The ±30-day prototype needed5 solves /24ms Node. These initial deep candidates were not full-model successes.
- `Confirmed`: Strict full37 validation of the deep ±30-day candidate stopped first on **Deimos–visitor contact**, T−19,074.139s, while Mars range was146,067.938km. Strict full37 validation of the deep ±10-year candidate also stopped first on **Deimos–visitor**, T−1,543.575s, Mars range101,056.842km. These are actual earlier contacts; neither is claimed to strike Mars.
- `Confirmed`: Grazing refinement changed the ±30-day reduced q to9,350.578km. Strict full37 validation then reached **Mars–visitor as the first contact**, at T−18,886.743s, range10,389.5km, without ignoring moon contacts. Runtime1.370s Node,10,620 accepted steps, actual energy residual9.99e−13. Report: `space-astra-mars-strike-30d-grazing-0.9-input-planned-validation-report.json`.
- `Confirmed`: Full validation runner asserts every natural initial body record and all initial velocities are identical to the unchanged source fixture. Paired actual/baseline checkpoints remain exact across continuation boundaries.
- `Confirmed`: The ±10-year grazing candidate predicts q9,350.808km and Mars contact at T−373.218s in the reduced model. Its full37 validation is running separately; a reduced prediction is not final verification.

## Scientific context

Primary references inspected: [ESA shooting-method discussion](https://conference.sdo.esoc.esa.int/proceedings/sdc8/paper/53) and [poliastro boundary-value/propagation distinction](https://docs.poliastro.space/en/stable/quickstart.html). The numerical method here is independent JavaScript; no new dependency is used.

The visible aim value is a seed, not a preserved actual periapsis constraint after correction. Grazing guidance should be disclosed. Numerical targeting does not model tidal destruction, fluid accretion or post-contact evolution; the existing finite-surface stop remains authoritative.

## Full reported-case verification

- `Confirmed`: Strict full37 integration of the ±10-year grazing candidate reached **Mars–white dwarf as the first physical contact**, without any earlier moon/body collision. Time **T−373.219264s**, separation **10,389.500000000002km**, relative speed **3,915.519707km/s**. It integrated **1,254,502 accepted steps** over41 continuation segments in **181.226 seconds Node**. Actual/baseline global energy residuals were **3.336897e−12 /6.317359e−14**. Report: `space-astra-mars-strike-grazing-0.9-input-planned-validation-report.json`.
- `Confirmed`: The finalized pure planner independently returned success on the exact10-year fixture in **41 evaluations /6.297 seconds Node**, with grazing q **9,350.807947km** and predicted contact time315580810.781703s. Its computed initial position differs by **5.17 metres** from the verified prototype candidate due to correction-versus-absolute-position arithmetic; reduced contact predictions differ0.00011s. The contact margin in osculating q is roughly1,039km. This is reported explicitly rather than claiming bitwise identity of those two candidates. Formal result: `space-astra-mars-strike-formal-planner-report.json`.
- `Confirmed`: Final standalone planner SHA256 **d7b609f4b8e14a5d0fe1f9621a6456b2261f1ecaf1d8b682a4d59dc508852410**. Extracted embedded `impactPlannerSource` and confirmed exact trimmed equality with the standalone source.

- `Confirmed`: Expanded `node output/playwright/space-astra-impact-planner-tests.js` now passes **15 assertions**, including the exact packaged planner's ±30-day full37 first-contact pair and physical surface-gap verification.
- `Confirmed`: Started an additional strict full37 continuation of the exact packaged10-year output (`space-astra-mars-strike-formal-input-planned.json`), as requested by the coordinator, to replace the5.17-metre prototype comparison with direct production-candidate verification. Planner source is frozen.

## Exact packaged production candidate: final verification

- `Confirmed`: The exact finalized planner output, without the prototype position difference, completed strict full37 validation. **First contact: Mars–visitor**, at global315580810.7806204s = **T−373.2193796s**. Centre separation **10,389.499999999998km**, surface gap **−1.82e−12km** (floating-point event-location residual). **No earlier contact with any moon or other body** occurred.
- `Confirmed`: **41 continuation segments,1,254,502 accepted steps**, largest segment **32,132,560 bytes**. Runtime **280.195 seconds Node** while other verification work ran concurrently; this is not a browser timing promise. Original-reference energy residuals actual **2.728025e−11**, baseline **7.736312e−14**.
- `Confirmed`: Reproducible command: `node output/playwright/space-astra-impact-validation.js output/playwright/space-astra-mars-strike-formal-input-planned.json`. Exit0. Direct report: `output/playwright/space-astra-mars-strike-formal-input-planned-validation-report.json`. This supersedes the prior5.17-metre candidate-equivalence inference.
