# Context-aware time model review

Date: 2026-07-16  
Reviewed file: `space-openai-5.6-sol-ultra.html`, snapshot SHA-256 `f8635988ed8654030260211f1d3436c56ed609aff0f72f8c785aff165b6b606a`.  
Scope: read-only focus/time/orbit review and formula design. Product files and consolidated memory were not edited.

## Finding

`Confirmed`: Playback always advances by the selected raw rate (`1`, `30`, or `365.25` simulated days per real second) at lines 1500–1504, 2041–2052, and 2419–2425. Focus changes visibility and camera tracking at lines 1681–1711 and 2240–2256, but never changes playback rate.

That is coherent for overview date navigation but not for a focused local system. At `30 d/s`, Phobos completes about 94 orbits/s, ISS about 466 orbits/s, Io about 17 orbits/s, and Mimas about 32 orbits/s. The `delta <= 0.05 s` guard limits catch-up, not angular motion, so it cannot prevent whipping.

## Approaches considered

1. Fixed per-system rate table — smallest implementation, but brittle when objects are added and not physically derived.
2. Clamp by the shortest visible mean period — practical and scalable, but ignores eccentric periapsis speed and camera-relative sibling motion.
3. Clamp by peak physical phase rates in the current focus graph — stable, deterministic, eccentricity-safe, and inexpensive. **Recommended.**
4. Live projected-pixel velocity limiter — most literally view-relative, but zoom-dependent, noisy near conjunctions, harder to explain, and capable of visibly pumping the clock rate.

## Recommended constants and formula

```js
const MAX_ORBIT_TURNS_PER_REAL_SECOND = 1 / 12; // 30 deg/s; >= 12 s per fastest orbit
const MAX_SPIN_TURNS_PER_REAL_SECOND  = 1 / 6;  // 60 deg/s; >= 6 s per fastest spin
const RATE_EPSILON = 1e-12;
const MAX_RATE_ECCENTRICITY = 0.95;             // defensive only; current data is <= 0.2488

function peakOrbitTurnsPerSimDay(record) {
  const period = Math.max(RATE_EPSILON, Math.abs(record.periodDays));
  const e = clamp(record.e || 0, 0, MAX_RATE_ECCENTRICITY);
  // d(true anomaly)/dt at periapsis, expressed in turns per simulated day.
  return Math.sqrt(1 - e * e) / (period * (1 - e) ** 2);
}

function spinTurnsPerSimDay(body) {
  return 1 / Math.max(RATE_EPSILON, Math.abs(body.rotationDays));
}

function capFromLoads(orbitLoads, spinLoads) {
  const orbitLoad = orbitLoads.length ? Math.max(...orbitLoads) : 0;
  const spinLoad = spinLoads.length ? Math.max(...spinLoads) : 0;
  const orbitCap = orbitLoad > 0 ? MAX_ORBIT_TURNS_PER_REAL_SECOND / orbitLoad : Infinity;
  const spinCap = spinLoad > 0 ? MAX_SPIN_TURNS_PER_REAL_SECOND / spinLoad : Infinity;
  return Math.min(orbitCap, spinCap); // simulated days / real second
}

function effectiveDaysPerSecond() {
  const requested = Math.abs(state.timeRate);       // preserve the selected preset
  const cap = viewRateCapDaysPerSecond(state.focusId);
  return Math.min(requested, cap);
}

// Render integration:
state.simDay += delta * effectiveDaysPerSecond() * state.direction;
```

The periapsis factor is the exact Keplerian maximum
`sqrt(1-e^2) / (1-e)^2`; using it makes the cap constant for a focus context instead of slowing and accelerating the clock around each eccentric orbit.

### View-load selection

- No focus (`focusId === null`): return `Infinity`; overview retains the requested calendar-navigation rate.
- Focused Sun: orbital loads are the displayed primary heliocentric bodies; spin load is the Sun.
- Focused planet/dwarf/asteroid: orbital loads are all directly displayed child moons and spacecraft; spin load is the focused body.
- Focused natural moon: orbital loads are its displayed child spacecraft; spin load is the moon's synchronous `peakOrbitTurnsPerSimDay(moon)` rather than a uniform-period approximation.
- Focused spacecraft `C` around parent `P`:
  - include `qC = peakOrbitTurnsPerSimDay(C)` for motion of the parent relative to the tracked craft;
  - for every other displayed moon/craft sibling `S`, include the conservative relative-motion bound `qC + peakOrbitTurnsPerSimDay(S)`;
  - include the parent body's spin load.

The craft records are circular in the current model, so their `peakOrbitTurnsPerSimDay` is simply `1 / periodDays`. Do not include the focused planet's heliocentric translation when its camera target follows that planet; it cancels in the local view.

Keep `state.timeRate` as the requested preset and compute the effective rate separately. Leaving focus should immediately restore the requested overview speed. Show both when clamped, for example: `Month preset · view-limited to 7.73 min/s`; the existing `rateLabel()` at lines 2390–2395 must not claim `30 days/s` while capped.

## Numerical expectations

These are caps for the current data; `Day`, `Month`, and `Year` use `min(requested, cap)`:

| Focus context | Expected cap (sim days / real s) | Human readout | Limiting visible motion |
|---|---:|---:|---|
| Mars system | `0.0257822422` | `37.1264 min/s` | Phobos: 12.0 s/orbit at periapsis |
| Earth system | `0.00536458333` | `7.7250 min/s` | ISS: 12.0 s/orbit |
| Jupiter system | `0.0689233333` | `99.2496 min/s` | Jupiter: 6.0 s/spin; Io >= 25.46 s/orbit |
| Saturn system | `0.0740016667` | `106.5624 min/s` | Saturn: 6.0 s/spin; Mimas >= 12.24 s/orbit |
| Moon system | `0.00653935185` | `9.4167 min/s` | LRO: 12.0 s/orbit |
| ISS or Hubble tracked | `0.00271515939` | `3.9098 min/s` | conservative ISS/Hubble relative bound: 12.0 s/turn |
| GEO tracked | `0.00503929093` | `7.2566 min/s` | GEO plus ISS relative bound: 12.0 s/turn |
| Io alone | `0.292446257` | `7.0187 h/s` | synchronous surface: 6.0 s/turn |
| Mimas alone | `0.151002203` | `3.6241 h/s` | synchronous surface: 6.0 s/turn |
| Titan alone | `2.50773534` | `60.1856 h/s` | synchronous surface: 6.0 s/turn |

## Test expectations

- At the `delta` ceiling of `0.05 s`, no capped orbit advances more than `1.5 deg/frame` and no capped spin more than `3 deg/frame`.
- Mars, Earth, Jupiter, Saturn, Moon, ISS, Hubble, GEO, Io, Mimas, and Titan match the caps above within `1e-9 d/s` from the current data.
- Reverse playback uses the identical magnitude cap and only changes sign.
- Switching focus changes only the derivative of `simDay`; it never jumps simulation time or orbital phase.
- Leaving focus restores the selected `1/30/365.25 d/s` overview rate without changing the selected button.
- Pause, reduced-motion startup, landing-site pause, timeline scrubbing, and Today remain exact and bypass no safety invariant; direct scrubbing may jump by design, but continuous playback is capped.
- The UI and `aria-live` output state the effective rate whenever it differs from the requested preset.

Confidence: **high**. The formula follows the current Kepler periods/eccentricities and exact focus visibility graph, is stable across time, and bounds the visual phase rate independently of frame rate and distance compression.

## Think out of the box

If distinct local speed choices are later needed, keep this safety cap and add semantic `Inspect / Observe / Fast` budgets of `15 / 30 / 60 deg/s` rather than pretending the global Day/Month/Year presets remain achievable in minute-period satellite views.
