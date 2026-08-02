# Verification plan: `doom-openai-5.6-sol-ultra.html`

## Scope

- `Confirmed`: Read-only inspection and verification design for a standalone Canvas raycasting FPS. This agent did not create or edit the game file.
- `Confirmed`: The only file created by this agent is this run log.
- `Confirmed`: Repository convention is one directly opened HTML file with inline CSS/JavaScript and no build pipeline.

## Repository evidence and available tools

- `Confirmed`: There is no `package.json`, shared test suite, or checked-in browser harness. Existing game verification is intentionally ad hoc.
- `Confirmed`: Prior successful patterns are: extract executable inline JavaScript and run `node --check`; open the page with `file://`; collect page/console errors; perform real keyboard interactions; save screenshots under `output/playwright/`; and reject blank rendering with pixel sampling.
- `Confirmed`: Node `v24.14.0`, `npx 11.9.0`, Python 3, Pillow `12.2.0`, NumPy `2.4.6`, and Brave `149.1.91.180` are available.
- `Confirmed`: Playwright CLI and the required wrapper are present, but the wrapper cannot currently launch: its default Google Chrome channel is absent and its requested WebKit revision is not installed. Installing either would require approval and is unnecessary.
- `Confirmed`: Cached `playwright-core` can launch the already installed Brave executable at `/Applications/Brave Browser.app/Contents/MacOS/Brave Browser` without adding a project dependency. A probe loaded `donkey.html` directly from `file://`, reported a `896x1024` Canvas, sampled a `0.599` non-dark ratio, and recorded no page or console errors.
- `Confirmed`: For Canvas 2D, `getImageData()` is suitable for frame validation. The project warning about an empty default drawing buffer applies to WebGL screenshots, not this Canvas raycaster.

## Verification approaches considered

| Approach | Correctness | Simplicity / maintenance | Performance/security | Effort / risk | Flexibility |
|---|---:|---:|---:|---:|---:|
| Static syntax plus manual play — conservative | Medium; catches parse failures and gross UX issues but is not reproducible | High | High; no new tooling | Low effort, high regression risk | Low |
| Playwright CLI commands — practical when provisioned | High | High | High | Currently blocked by missing expected browser channel | High |
| One-shot Playwright Core script against installed Brave — practical/current | High; captures errors, pixels, state, and real input | Medium-high; no repository dependency | High; local/offline | Low-medium | High |
| Checked-in Playwright test project — scalable | Very high | High after setup | Medium-high | Requires dependency approval and changes repo architecture | Very high |
| Deterministic replay/golden state hook — creative | Very high for simulation logic; complements rather than replaces visual QA | Medium | High | Medium implementation risk if coupled to normal timing | Very high |

`Confirmed`: Use Playwright Core + Brave for the browser smoke, combined with static syntax validation and a small deterministic debug hook. Do not add a test framework or browser install for this task.

## Required deterministic debug contract

Expose the hook only for `file.html?debug=1`; normal play must not depend on it. The hook must be installed before the title reports ready and must not change normal timing until manual-clock mode is enabled.

```js
window.__DOOM_DEBUG__ = {
  version: 1,
  get ready() {},
  getState() {},
  reset({ seed = 0xD00D, scenario = "level" } = {}) {},
  setManualClock(enabled) {},
  step(frames = 1, input = {}) {}
};
```

Minimum `getState()` payload:

```js
{
  mode, tick, level, objective, simTime,
  player: { x, y, angle, health, armor, ammo, key },
  stats: { shots, pellets, hits, kills, damageTaken },
  enemies: [{ id, type, x, y, health, state, alive }],
  doors: [{ id, open, locked }],
  counts: { enemies, projectiles, particles, pickups },
  render: { frames, internalWidth, internalHeight }
}
```

Contract rules:

- Use a seeded PRNG for gameplay/procedural choices; do not call `Math.random()` from deterministic simulation after reset.
- `setManualClock(true)` freezes the RAF-driven simulation but still permits an explicit render.
- `step(n, input)` executes exactly `n` fixed `1/60`-second simulation updates and returns `getState()` after rendering once.
- Return JSON-safe data with stable IDs and finite numbers; round exposed floating-point positions/angles to six decimals.
- `reset()` must reconstruct all mutable state without reloading or adding listeners.
- Useful bounded scenarios are `level`, `combat-smoke` (one unobstructed enemy centered nearby), `wall-occlusion`, and `stress` (declared active caps). If only one extra scenario fits, implement `combat-smoke`.

## Verification sequence and pass criteria

### 1. Static JavaScript and standalone checks

Target:

```bash
FILE=/Users/bofriis/Dropbox/workspace/games/doom-openai-5.6-sol-ultra.html
```

Extract executable inline scripts (exclude JSON/import-map blocks) into `/tmp/doom-openai-5.6-sol-ultra.mjs`, then run:

```bash
node --check /tmp/doom-openai-5.6-sol-ultra.mjs
```

Also assert:

- exactly one root game file exists at the requested name;
- no `http://`, `https://`, external `src`, module import, fetch, or runtime asset URL is present;
- no duplicate element IDs and every literal `getElementById("...")` target exists;
- the executable script is non-empty and all expected Canvas/HUD elements exist;
- no merge markers or obvious placeholder markers remain.

Any parse failure, missing target, or external runtime dependency is a hard failure.

### 2. Direct `file://` boot with network disabled

Use cached Playwright Core with installed Brave. The current working module path is:

```bash
NODE_PATH="$HOME/.npm/_npx/31e32ef8478fbf80/node_modules"
```

The one-shot Node smoke should:

1. Launch `chromium` with Brave's `executablePath` and a `1280x720` viewport.
2. Register `pageerror`, console `error`, failed-request, and request URL listeners before navigation.
3. Set the browser context offline, then navigate to `pathToFileURL(FILE).href` with `waitUntil: "load"`.
4. Require `document.readyState === "complete"`, a visible Canvas with positive CSS/backing dimensions, and a visible title/start affordance within 3 seconds.
5. Require all observed URLs to use only `file:`, `data:`, or `blob:` and require no failed request, page error, or console error.
6. Repeat with `?debug=1&seed=53261`; require `__DOOM_DEBUG__.ready === true` and finite state values within 3 seconds.

This is the canonical direct-open check; an HTTP-server pass is optional and cannot replace it.

### 3. Screenshot and nonblank-frame checks

Save these artifacts:

- `output/playwright/doom-openai-5.6-sol-ultra/title.png`
- `output/playwright/doom-openai-5.6-sol-ultra/gameplay.png`
- `output/playwright/doom-openai-5.6-sol-ultra/paused.png`
- `output/playwright/doom-openai-5.6-sol-ultra/mobile-landscape.png`

For both title and gameplay, sample the Canvas backing pixels with `getImageData()` and assert:

- alpha/nonempty coverage above `95%`;
- pixels with luminance above 12 exceed `10%`;
- 5th-to-95th percentile luminance span exceeds `40`;
- at least `32` distinct RGB bins after quantizing each channel to 4 bits.

Validate the saved PNGs with Pillow/NumPy using the same luminance checks. Require gameplay to differ from title in at least `5%` of pixels by more than 20 in one RGB channel. These thresholds reject a transparent, solid-color, or title-only Canvas while allowing a deliberately dark industrial palette.

Visually inspect `gameplay.png` once for coherent walls/floor/ceiling perspective, a readable weapon/HUD, sprite depth/occlusion, no stretched textures, no seam-sized bright columns, and no overlay clipping. Automated pixel checks prove activity, not visual correctness.

### 4. Real-input interaction smoke

Drive controls through Playwright keyboard/mouse events; use the debug hook only to observe or arrange a deterministic scenario.

1. Start with the visible Start button or `Enter`; assert `TITLE -> PLAYING`.
2. Press `E` at the initial ordinary door, then hold `W` for 500 ms; assert door progress changes and player displacement exceeds `0.10` cell without entering a solid tile.
3. Hold `ArrowRight` for 300 ms; assert yaw changes by at least `0.05` radians. This keyboard-turn check is mandatory because Pointer Lock can be denied.
4. Press `Space`; assert one shell is consumed, `shots` increments once, and the page does not scroll.
5. Reset to `combat-smoke`, fire at the centered enemy, and assert its health decreases or `hits` increases. Continue at weapon cadence until `kills` increases once.
6. Reset to `wall-occlusion`, fire at the hidden enemy, and assert its health/hit count does not change.
7. Hold `Tab`; assert automap becomes visible, then disappears on release without changing mode.
8. Press `P`; assert `PAUSED`, `tick`/`simTime` remain unchanged for at least 400 ms, and held keys are cleared. Resume with `Enter` and require movement only after a new keydown.
9. Trigger restart twice through the real UI after a debug-arranged death or win; assert initial health/ammo/key, entity counts, doors, objective, and listener-sensitive single-shot counters reset identically.

Run a second page with `Element.prototype.requestPointerLock` overridden before load to reject/throw. Start, turn with `ArrowRight`, move, fire, and pause; the fallback must remain playable with no unhandled rejection.

### 5. Determinism check

With the manual clock enabled:

1. `reset({seed: 0xD00D, scenario: "combat-smoke"})`.
2. Step a fixed sequence, for example 60 forward frames, 20 right-turn frames, one fire frame, then 90 idle frames.
3. Save the final state after removing render-only counters.
4. Reset to the same seed/scenario and replay the exact sequence.
5. Deep-compare the resulting player, enemies, doors, pickups, objective, and statistics. They must match exactly.
6. Reset with a different seed and confirm at least seeded cosmetic/AI variation differs while the authored level remains completable.

This catches frame-rate coupling, hidden wall-clock reads, incomplete restart, and accidental nondeterministic RNG use.

### 6. Performance smoke

Use normal real-time RAF, not the manual clock. Test `1280x720` with the intended logical Canvas near `640x360` and then `844x390` mobile landscape.

1. Start gameplay, warm for 120 RAFs, then sample 300 consecutive RAF deltas while moving/turning/firing.
2. Repeat in the `stress` scenario or the final-arena state with the declared caps (`16` enemies, `10` enemy projectiles, `64` particles).
3. Record median, p95, worst delta, elapsed FPS, internal resolution, and peak entity counts.

Hard smoke gates after warm-up:

- measured average at least `30 FPS`;
- p95 RAF delta at most `50 ms`;
- no single delta above `250 ms`;
- entity/projectile/particle arrays never exceed declared caps and return toward baseline after effects expire;
- no page/console errors and no adaptive-resolution oscillation more than once in a 10-second window.

Quality target to report separately: average at least `55 FPS` and p95 at most `25 ms` on desktop. A hard-gate pass below the quality target is playable but should be reported as a performance caveat, not silently called near-60 FPS.

## Result format

Report each phase as pass/fail with exact observed values:

- syntax and standalone-resource checks;
- direct `file://` boot and browser error arrays;
- screenshot paths and pixel metrics;
- before/after state for movement, turning, firing, pause, combat, restart, and pointer-lock rejection;
- deterministic replay equality;
- desktop/mobile normal and stress FPS/median/p95/worst values.

## Confidence and caveats

- Confidence: **high** that this plan catches the important failure modes of a standalone Canvas FPS without changing repository architecture.
- `Confirmed`: Pointer Lock and audio behavior still need one headed/manual pass because headless browser permission behavior is not fully representative.
- `Confirmed`: Pixel statistics cannot identify incorrect perspective, bad sprite occlusion, or art defects; retain the visual screenshot review.
- `Hypothesis`: If the final renderer is WebGL rather than Canvas 2D, replace Canvas `getImageData()` assertions with browser-screenshot sampling and explicitly verify context creation; default WebGL drawing-buffer reads can appear empty.

## Think out of the box

- `Hypothesis`: Preserve the deterministic input sequence and final state hash as a tiny replay string embedded in the run output. Future versions can replay it in seconds and detect simulation drift without adopting a full test framework or storing large golden screenshots.
