# Focus-relative playback — reproduction and post-fix validation

Status: `Confirmed`

## Scope and evidence boundary

- Product: `space-openai-5.6-sol-ultra.html`
- Pre-fix source observed at SHA-256 `f8635988ed8654030260211f1d3436c56ed609aff0f72f8c785aff165b6b606a`.
- Stable post-fix Brave run started and ended at SHA-256 `d4547559a91a8f635f293f6deb4ce1ad7589a38c8ee5b1aef86e6ecbe37f7288`.
- Browser: installed Brave (`149.0.7827.201`) driven by locally cached Playwright `1.53.0`, direct offline `file://`, `1440 × 900`, software WebGL.
- No product HTML or consolidated project memory was edited by this agent.

`Confirmed`: the product changed while the first quantitative reproduction was running. It moved from the old global-rate implementation through SHA `f1cead923eedf57b2ef6108a8840621500d998507c4481da877fcfea9e01183a` to the stable adaptive implementation at SHA `d4547559...`. The old page's selector disappeared during the run, so no claim below treats the interrupted browser sample as a stable measurement. Pre-fix rates are exact source-derived values from the observed global clock and configured periods; post-fix values are stable browser measurements.

## Pre-fix defect

At SHA `f8635988...`, the runtime had `state.timeRate = 30` and advanced every context with:

```text
simDay += elapsedSeconds × 30 × direction
```

The UI therefore advanced the absolute date by 30 simulated days per real second at its default Month setting in overview and every focused system. Dividing that browser clock by each configured orbit/rotation period gives the visible rates below.

| View | Pre-fix default effect |
|---|---|
| Solar overview | Mercury `0.341` orbit/s, one orbit every `2.93 s`; Earth `0.082` orbit/s, one every `12.18 s` |
| Mars focus | Phobos `94.070` orbits/s (`10.6 ms`/orbit); Deimos `23.764` orbits/s; Mars `29.241` rotations/s |
| Earth focus | ISS `466.019` orbits/s (`2.15 ms`/orbit); GEO reference `30.082` orbits/s; Moon `1.098` orbits/s (`0.91 s`/orbit); Earth `30.082` rotations/s |
| Jupiter focus | Jupiter `72.544` rotations/s (`13.8 ms`/rotation); Io `16.957` orbits/s; Callisto `1.798` orbits/s |
| Saturn focus | Saturn `67.566` rotations/s (`14.8 ms`/rotation); Mimas `31.833` orbits/s; Titan `1.881` orbits/s; Iapetus `0.378` orbits/s |

`Confirmed`: this was a presentation/interaction defect, not an orbital-period-data defect. Close-focus motion exceeded perceptual and often display sampling limits; the shortest cycles alias into jumps or apparently random positions instead of readable orbital motion. The same 30-day clock was reasonable only as an accelerated overview choice.

## Stable post-fix Brave measurements

The new Normal pace targets 24 real seconds for the fastest visible cycle in the active frame. All five fitted slider rates matched the expected context rate within `0.56%`.

| Context | Expected days/s | Measured days/s | Slider delta / wall time | Fastest relevant cycle | Old-to-new clock reduction |
|---|---:|---:|---:|---:|---:|
| Solar overview | `3.6653792` | `3.6516651` | `9.0520204 d / 2.391 s` | Mercury `24.09 s/orbit` | `8.18×` |
| Mars frame | `0.0132879` | `0.0132781` | `0.0320053 d / 2.409 s` | Phobos `24.02 s/orbit` | `2,257.69×` |
| Earth frame | `0.0026823` | `0.0026892` | `0.0065797 d / 2.393 s` | ISS `23.94 s/orbit` | `11,184.47×` |
| Jupiter frame | `0.0172308` | `0.0171733` | `0.0392915 d / 2.353 s` | Jupiter rotation target `24 s`; Io measured `103.02 s/orbit` | `1,741.06×` |
| Saturn frame | `0.0185004` | `0.0186039` | `0.0432170 d / 2.354 s` | Saturn rotation target `24 s`; Mimas measured `50.66 s/orbit` | `1,621.59×` |

Visible label motion was continuous at Normal pace. The largest sampled 40 ms displacement was Mars/Phobos `6.70 px`; Earth-family labels stayed at or below `1.33 px`, Jupiter-family labels at or below `1.24 px`, and Saturn-family labels at or below `2.24 px`. No whipping, frame-to-frame teleporting, focus loss, page error, console error, or failed request occurred.

Visual inspection of the Mars and Saturn artifacts showed readable orbit paths, stable labels, correctly framed bodies, and no playback-related visual defect.

## State semantics observed after the final edit

- Paused Mars → selecting Slow: remained paused, day remained `0`, and Slow became selected.
- Apollo 11 landing focus → selecting Fast: remained paused; Apollo 11 remained active and Fast became selected.
- Reverse + Fast → Saturn focus → Earth focus: direction and Fast pace were preserved while the status recalculated from `Reverse · Saturn frame · 1.8 hours/s` to `Reverse · Earth frame · 15 min/s`.
- Timeline scrub to day `0`: set `1 January 2000`, paused playback, retained Fast, and retained the Earth frame.
- Today preserved transport state: paused stayed paused; playing reverse stayed playing reverse.
- Reverse invoked while paused started playback and toggled direction; in the exercised sequence it changed Reverse to `Forward · Earth frame · 15 min/s`.
- GEO reference focus used `Earth frame`, correctly inheriting the fastest Earth-family period rather than GEO's own slower period.
- Ceres focus used `Ceres frame`; Overview restored `Solar overview`. Pace selection survived both context changes.

Coordinator verification on the current product also reports:

- targeted Chromium playback checks: **15/15 passed**;
- full browser smoke: **23/23 passed**.

No unresolved timing or visual defect was found in the final adaptive implementation.

## Proposed post-fix browser regression matrix

| Case | Required assertion |
|---|---|
| Overview Normal | Status names Solar overview; fitted slider rate is within ±5% of `87.9691 / 24 d/s`; Mercury cycle is approximately 24 s |
| Mars Normal | Mars frame; rate within ±5% of `0.31891 / 24 d/s`; Phobos approximately 24 s/orbit; no >12 px/40 ms label jump |
| Earth Normal | Earth frame; rate within ±5% of `(92.7/1440) / 24 d/s`; ISS approximately 24 s/orbit; Moon remains slow and stable |
| Jupiter Normal | Jupiter frame; rate within ±5% of `0.41354 / 24 d/s`; body rotation approximately 24 s; Galilean labels remain continuous |
| Saturn Normal | Saturn frame; rate within ±5% of `0.44401 / 24 d/s`; body rotation approximately 24 s; moon/ring labels remain stable |
| Slow / Normal / Fast | Same context produces `0.25× / 1× / 4×` signed slider slopes and fastest-cycle times near `96 / 24 / 6 s`; changing pace does not change paused/playing state |
| Focus changes while playing | Preserve pace and direction; synchronously recalculate frame label, displayed rate, and actual signed slider slope |
| Reverse | Signed slider slope becomes negative with unchanged magnitude, pace, and context; reverse transport starts playback when paused |
| Absolute scrub | Any input value updates bodies immediately, displays the matching UTC date, pauses, and preserves pace/direction/context |
| Today | Snaps to current UTC date while preserving paused/playing, direction, pace, and context |
| Landing focus | Selecting a landing pauses; changing pace remains paused; explicit Play is required to move the site |
| Craft focus | ISS, Hubble, GPS, and GEO all report Earth frame and use the Earth-family fastest period |
| Moon/LRO focus | Moon frame uses the fastest visible Moon-family cycle; landing selection remains stable while paused |
| Asteroid focus | Ceres/Vesta/Bennu report their own frame and derive Normal pace from the visible body's rotation when no faster child exists |
| Reset overview | Returns to Solar overview without resetting pace or direction |
| Long-frame stall | Block/suspend the page, then verify the separate capped simulation delta prevents a multi-orbit jump on resume |
| Mobile | Slow/Normal/Fast selector remains visible and operable; status/range fit without horizontal overflow or detail/timeline overlap |
| Runtime/visual | Zero page/console/request errors; focused body stays centred; labels remain visible and have bounded consecutive displacement |

An additional high-signal test is to record five seconds of label coordinates and calculate path continuity/maximum frame jump. This detects orbital aliasing directly and is more sensitive than comparing two screenshots.

## Artifacts

- `output/playwright/focus-time-adaptive-validation.js`
- `output/playwright/focus-time-mars-normal.png`
- `output/playwright/focus-time-saturn-normal.png`

## Caveats

- Pre-fix browser timing could not be completed against a stable file because the coordinator replaced the implementation mid-run; its rates above are exact derivations from the observed `30 d/s` source clock and the product's configured periods.
- Post-fix validation used headless Brave with SwiftShader, not a physical hardware-GPU/mobile device.

