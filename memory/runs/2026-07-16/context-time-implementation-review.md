# Context-relative time implementation review

Date: 2026-07-16  
Agent: `implementation_review`  
Scope: Read-only review of `space-openai-5.6-sol-ultra.html`; no product or consolidated-memory edits.  
Initially reviewed artifact: SHA-256 `f1cead923eedf57b2ef6108a8840621500d998507c4481da877fcfea9e01183a` (122,879 bytes).  
Post-fix artifact: SHA-256 `d4547559a91a8f635f293f6deb4ce1ad7589a38c8ee5b1aef86e6ecbe37f7288`.

## Status

**Confirmed:** The current `playbackContext()` / `effectiveTimeRate()` design is the smallest robust replacement for absolute Day/Month/Year playback. The absolute date slider remains independent and correct.

**Confirmed and resolved during review:** `setPlaybackPace()` set `state.playing = true` (around lines 2492-2500 in the initially reviewed artifact). Pace selection is configuration, not a transport command. It therefore unexpectedly resumed time when:

- the user explicitly paused;
- reduced-motion preference initialized the model paused;
- a lunar landing-site focus deliberately paused time;
- the absolute slider deliberately paused time;
- a date boundary deliberately stopped time.

The coordinator applied the smallest safe correction: remove only `state.playing = true` from `setPlaybackPace()`. Button/select synchronization, `updatePlaybackUI()`, and the live-region announcement remain. This preserves current play/reverse direction and lets the selected tier apply on the next explicit Play or Reverse action.

Optional clarity after that one-line correction: when paused, `rateLabel()` could show the selected tier or pending rate (for example, `Paused · Earth frame · Normal, 3.9 min/s when played`) instead of only `drag timeline`. This is not required because the selected button already exposes `aria-pressed` and the pace change is announced.

## Why the current reference-period algorithm is appropriate

The model chooses the shortest meaningful period visible in the focused frame, then maps that period to 24 real seconds at Normal:

```text
effective days/second = reference period days / 24 seconds * pace multiplier
Slow / Normal / Fast multiplier = 0.25 / 1 / 4
reference cycle duration = 96 / 24 / 6 real seconds
```

Context resolution is coherent:

| Focus | Reference period | Reason |
|---|---:|---|
| Solar overview | Mercury orbit, 87.9691 d | Fastest primary heliocentric orbit |
| Sun | Solar rotation, 25.38 d | Faster than Mercury orbit |
| Planet | Fastest of its rotation, natural moons, and local spacecraft | Keeps every visible local motion below the tier's maximum angular speed |
| Moon | Its rotation or local craft; Earth's Moon is governed by LRO, 113 min | Avoids aliasing the visible orbiter |
| Asteroid/dwarf planet | Its rotation | Gives a useful focused-body animation instead of its very long solar orbit |
| Spacecraft | Parent-body frame, including sibling local craft | Keeps the local scene temporally safe and consistent |

Representative Normal rates are Solar overview 3.6654 d/s, Sun 1.0575 d/s, Earth 3.8625 simulated min/s (ISS reference), Moon 4.7083 min/s (LRO reference), Jupiter 24.8124 min/s, and Bennu 10.74 min/s.

The important semantic is **focused-frame-relative**, not necessarily **selected-target-relative**. For example, focusing the GEO marker still uses the Earth frame's fastest visible craft (ISS), so the GEO marker does not complete an orbit in 24 seconds. The UI's `Earth frame` wording makes that behavior defensible, and it prevents faster visible siblings from strobing. If strict target-relative timing is desired later, sibling objects would need to be hidden or the rate safety-capped; that is not a minimal refactor.

## Edge-case state audit

| Operation | Current behavior | Intended robust behavior | Finding |
|---|---|---|---|
| Play/Pause | Toggles only `playing`; preserves pace and direction | Same | Correct |
| Pace while playing | Changes tier and continues in current direction | Same | Correct |
| Pace while paused | Changes tier and remains paused after the one-line fix | Same | **Correct; fixed during review** |
| Reverse | Toggles direction and starts playback | Reasonable explicit transport action | Correct, with accessibility caveat below |
| Today | Sets an absolute date; preserves play/pause, direction, pace, and focus | Same | Correct |
| Slider input | Sets an absolute date and pauses; preserves direction, tier, and focus | Same | Correct |
| Focus change | Keeps `simDay`, direction, pace, and play/pause; immediately recalculates rate | Same | Correct |
| Landing-site focus | Focuses Moon and intentionally pauses; pace selection retains pause | Same | **Correct; fixed during review** |
| Boundary reached | Clamps and pauses; preserves tier/direction | Same | Correct |
| Scale toggle | Does not affect temporal context | Same | Correct |

**Accessibility caveat:** `reverseButton` always has `aria-label="Reverse time"`, but it toggles direction. While already reversing, its next action is actually “run time forward.” A small independent cleanup is to expose reverse as a pressed toggle and update its accessible label when direction changes, or rename it “Toggle time direction.” This is not required for the pace refactor.

**Boundary caveat:** Pressing Play while already at 2100 with forward direction (or at 1900 with reverse direction) announces playback, then the next frame immediately pauses at the same boundary. A future transport guard could announce the boundary or require the user to reverse. Pace selection should not trigger this once its auto-play assignment is removed.

## Render timing review

**Confirmed:** Separating `animationDelta = min(0.05, elapsed)` from `simulationDelta = min(0.25, elapsed)` is correct. Camera easing remains stable, while simulation time remains wall-clock accurate during ordinary foreground rendering at 4 FPS or better. Resetting `lastFrame` on `visibilitychange` prevents an inactive tab from jumping ahead on resume.

**Tradeoff, not a blocker:** At sustained foreground frame rates below 4 FPS, or after a main-thread stall longer than 250 ms, the simulation intentionally loses elapsed wall time even though the status describes a rate “per real second.” This bounded slowdown avoids large orbital jumps. If exact low-FPS wall-clock playback becomes a requirement, use a bounded accumulator with multiple deterministic simulation steps; do not feed a potentially huge raw elapsed value into camera easing. No change is warranted for the current atlas.

## Approaches considered

1. **Hard-coded absolute rates per context.** Conservative implementation effort, but duplicates astronomy data and becomes brittle as bodies/craft change. Rejected.
2. **Focused target's own orbit/rotation divided by 24 seconds.** Very intuitive for the selected target, but faster visible moons/craft can alias or strobe, and body-orbit versus body-rotation choice becomes inconsistent. Rejected for the current all-visible scene.
3. **Fastest meaningful period in the focused frame, divided by 24 seconds, with pace multipliers.** Current implementation. Correct, compact, data-driven, scene-safe, and easy to maintain. **Recommended.**
4. **Target-relative rate capped by a fastest-visible safety limit.** More flexible but harder to explain; tiers can collapse to the same effective rate in busy frames and require more UI state. Not justified for a minimal refactor.

Think-out-of-the-box alternative: offer a separate advanced “Track selected cycle” mode that temporarily isolates the selected target and animates exactly one target cycle per 24 seconds. This could coexist with the safe frame-relative default, but it is a distinct feature, not part of this refactor.

## Checks performed

- Inspected timing markup, state, render loop, focus/landing handlers, transport events, slider events, and body/moon/craft period data.
- Parsed the embedded JavaScript with `new Function(...)`: pass.
- Independently calculated representative reference rates and verified that all three multipliers yield 96/24/6-second reference cycles.
- Runtime browser checks on the post-fix artifact confirmed: paused to Slow remains paused with an unchanged date; Apollo 11 landing focus to Fast remains paused with the active site retained; Reverse/Fast survives Saturn-to-Earth focus changes while the context/rate recalculates; an absolute J2000 scrub pauses and preserves Fast; Today preserves current play/pause state; GEO resolves to `Earth frame`; Ceres resolves to `Ceres frame`.
- Coordinator's targeted Chromium regression suite passed **14/14**, covering explicit pause preservation, absolute scrubbing, per-frame playback rates, and mobile behavior.

## Confidence and next step

Confidence: **High** on the state machine, reference-rate math, and exercised browser interactions.

Next minimal step: none for this timing refactor. The reverse-button accessible label and boundary Play behavior remain optional transport-polish follow-ups, not blockers.
