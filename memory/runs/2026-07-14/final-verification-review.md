# Final independent verification review: `doom-openai-5.6-sol-ultra.html`

## Verdict

- **PASS on the current SHA-256 `258795f927729c0af34cee9c46db3383420f2e8618d606ae7392ed0af52399f6` (95,434 bytes).** No blocking failure remains in the checks run.
- **PASS for standalone boot, offline integrity, nonblank rendering, core input, pause, combat hit/occlusion, deterministic replay, objective reachability, mobile bounds, and desktop performance smoke.**
- `Superseded`: The first reviewed build, SHA-256 `a6968bf6376691e25e4baa860de0fbbbd83cfaf4cf490741c360e3ad12d39360`, failed the intended key-gated mission flow. The finding and evidence are retained below because they explain the concurrent fix and guard against regression.
- `Confirmed`: This agent did not edit the game. This run log is the only repository file created by this agent.

## Current-build remediation recheck

- `Confirmed`: The central bypass was closed by making `(12,17)` and `(12,18)` solid after the overlapping carves (current lines 1320–1321).
- `Confirmed`: With only the ordinary entry door passable, current reachability results are: start → key `true`, start → Warden `false`, and start → exit `false`.
- `Confirmed`: With authored doors passable after progression, start → Warden and Warden → exit are both `true`; key → blue-gate approach is also `true`.
- `Confirmed`: A current-build dynamic branch check still acquired the key, opened/unlocked `blueGate` to `open=1`, defeated the Warden, and reached `mode=won`, with no page or failed-request errors.
- `Confirmed`: Mobile HUD spacing was changed to position the left status rack above the move pad. Move-pad intersection with HEALTH and ARMOR is now `0 px²` at both `844×390` and `390×844`; the new 46 px touch Pause button is also in bounds.
- `Confirmed`: Current-build static recheck passes: one executable script, no parse error, 44 IDs with no duplicates, 40 literal ID lookups with no missing target, and no external runtime URL.

## Superseded findings discovered and repaired

### Superseded P0 — blue key and gate could be bypassed

- `Confirmed`: A four-neighbor reachability check over `window.__DOOM_DEBUG__.getMap()` found a 30-cell route from the start tile `(3,4)` to the Warden tile `(16,21)` while treating **both** `blueGate` and the unrevealed `ambush` door as solid. Only the ordinary `entry` door was allowed to open.
- The bypass route is:

```text
(3,4) → (4,4) → (5,4) → (6,4) → entry (7,4)
→ (8,4) → (9,4) → (10,4) → (11,4) → (12,4)
→ straight down x=12 through y=5…17
→ (13,17) → (14,17) → (15,17) → (16,17)
→ straight down x=16 to Warden (16,21)
```

- Root cause: the central corridor carved at `x=11..12, y=9..18` overlaps the reactor carve starting at `x=12, y=17`; the blue gate is instead placed at `(19,5)/(19,6)`. See game lines 1304, 1311, and 1327.
- The runtime does not add another gate: extraction only tests `world.wardenDead` at lines 1511–1514. A player who takes the central route can skip the key, kill the Warden, and win.
- Why current evidence was a false positive: the debug-assisted sequence successfully proved that key pickup unlocks the blue gate and that Warden death unlocks extraction, but it did not prove those steps were mandatory. The victory screenshot also reports only `1 / 15` purged, consistent with the debug fast path rather than a normal objective-complete playthrough.
- The required fix was to make the blue gate an unavoidable cut between pre-key space and the reactor route, or close the central `x=12/y=17` connection behind an equivalent key-locked barrier. The current build chose the latter. The retest asserts all three conditions:
  1. start → key is reachable with blue gate closed;
  2. start → Warden and start → exit are unreachable with blue gate closed and ambush unrevealed;
  3. key → opened blue gate → Warden → exit is reachable.

### Superseded P2 — mobile movement control overlapped health/armor HUD

- `Confirmed`: At `844×390`, the `108×108` move pad overlaps both visible HEALTH and ARMOR values by about `807 px²` each. At `390×844`, the `132×132` move pad overlaps each value by about `736 px²`.
- This is also visible in `mobile-landscape.png`: the joystick ring sits over the bottom-left status rack. A thumb obscures the two survival values during movement.
- Cause: `#movePad` and the HUD both anchor to the bottom-left without reserved layout space (lines 535–546 and 592–616).
- The current build moved the mobile HUD values above the pad. The recheck found zero bounding-box intersection at both mobile viewports.

## Important validation gaps / false-positive traps

- `Open question`: No normal full playthrough proved ammo balance, all encounters, key acquisition, backtracking, boss combat, and exit completion. Debug teleport/defeat checks are useful branch tests but do not replace this.
- `Open question`: Genuine simultaneous multi-touch move/look/fire was not exercised. The mobile smoke used the visible controls sequentially; it proves their handlers and bounds, not independent concurrent pointer IDs.
- `Open question`: Successful Pointer Lock capture/loss remains unverified in a headed permission-realistic browser. Headless Brave returned no lock, while explicit rejection was handled correctly and keyboard fallback remained playable.
- `Open question`: Mobile performance on physical hardware was not measured. The desktop headless result is not evidence for a typical phone.
- `Confirmed`: Do not assert `ammoAfter === ammoBefore - 1` after a movement-plus-fire mobile sequence. The test route crossed the initial `+10` shell pickup, so the correct observed net was `18 → 27` while `shots` changed `0 → 1`. Isolate firing from pickups or assert the shot counter and known pickup delta.
- `Confirmed`: The automap screenshot is intentionally very dark (`p95-p05` luminance span `13.36`) and would fail a blanket `>40` screenshot threshold. Apply the strong luminance gate to title/gameplay frames, not every overlay; the automap is visibly nonblank and has 213 quantized color bins.

## Checks rerun

### Static

- Inline scripts: `1`; executable scripts: `1`; parsed successfully with Node `vm.Script` (equivalent syntax parse for the classic inline script).
- IDs on current build: `44`; duplicate IDs: `0`.
- Literal `getElementById` targets on current build: `40`; missing targets: `0`.
- External HTTP(S), external script, dynamic import, or `fetch` references: `0`.
- `Math.random()` calls: `0`; `eval()` calls: `0`.
- Merge/TODO/FIXME/placeholder markers: `0`.

### Direct offline browser boot

- Loaded the exact `file://` URL in installed Brave through cached Playwright Core with the context offline.
- Normal URL exposed no debug hook, reached `document.readyState=complete`, displayed the title, hid the HUD, kept the fallback hidden, and sized the Canvas to `640×360` over a `1280×720` viewport.
- Only one request was observed: the local HTML file. Page errors, console errors, and failed requests: `0 / 0 / 0`.
- The real `Start mission` button hid the title, showed the HUD, and focused `#game`.
- Canvas sample: alpha `100%`, non-dark `92.53%`, luminance range `172.94`, 35 four-bit RGB bins — nonblank pass.

### Actual keyboard and fallback input

- Forced `requestPointerLock()` rejection before page load; no unhandled page/console error resulted.
- Start mode: `playing`.
- Arrow-right 300 ms changed yaw by `0.744 rad`.
- W 500 ms moved `1.067 cells`.
- Space changed ammo `18 → 17` and shots `0 → 1`.
- P froze tick at `62` and simulation time at `1.033333` for 420 ms; Enter resumed `playing`.

### Deterministic scenarios and progression branches

- `combat-smoke`: one shot changed ammo `40 → 39`, registered 5 pellet hits, and killed the 46-HP target.
- `wall-occlusion`: one shot registered 0 hits/0 kills; hidden target stayed at 46 HP.
- Identical seeded manual-clock input sequences produced deeply identical state after excluding render-frame counters.
- Exit before boss remained `playing`.
- Blue gate before key remained `{open:0, locked:true}`.
- Key pickup set `player.key=true`; using the gate later produced `{open:1, locked:false}`.
- Debug Warden defeat plus exit use produced `mode=won`.
- These branch checks pass, but the P0 reachability result shows they are not mandatory in normal traversal.

### Desktop performance smoke

- Stress scenario at `640×360`, 16 living enemies, up to 8 projectiles, and 21 observed particles:
  - sampled frames: `300` after 60 warm-up frames;
  - average: `119.99 FPS` on the current 120 Hz headless environment;
  - median: `8.3 ms`;
  - p95: `9.9 ms`;
  - worst: `10.3 ms`;
  - render telemetry average: `8.36 ms`.
- Hard and quality desktop thresholds pass. The player died at simulation time `2.733333`; most of the sample still ran under active stress, but this is not a long-duration stability or mobile benchmark.

### Existing screenshot review

- Visually inspected title, gameplay, combat, automap, mobile landscape, and victory images. They are coherent and nonblank; walls, floor/ceiling perspective, weapon, enemies, HUD, overlays, and mobile controls render.
- Core PNG metrics:
  - title: non-dark `30.82%`, luminance span `94.64`, 234 bins;
  - gameplay: non-dark `77.75%`, luminance span `81.37`, 230 bins;
  - combat: non-dark `77.47%`, luminance span `79.30`, 227 bins;
  - mobile landscape: non-dark `75.44%`, luminance span `78.44`, 276 bins.
- Gameplay differs from title in `38.47%` of pixels by more than 20 in at least one channel.

### Mobile layout and basic control path

- Title panels fit wholly inside both `844×390` and `390×844`; no document scrolling or out-of-bounds touch buttons were observed.
- At `844×390`, a drag on the visible movement pad moved `1.005 cells`; the Fire handler incremented shots once. No page/console/request errors occurred.
- Portrait bounds fit, but no portrait screenshot or genuine touch interaction was captured in this independent pass.

## Test-harness note

- One initial audit command failed before browser launch because its local constant named `URL` shadowed Node's global `URL` during Playwright initialization. Renaming it to `FILE_URL` corrected the harness. This was not a game failure; the corrected run produced the results above.

## Confidence and next minimum step

- Confidence: **high** that the blocking route defect is fixed, because the same exported-grid test that reproduced the explicit bypass now reports Warden/exit unreachable before gate progression and reachable afterward.
- Next minimum step: do one normal non-debug key → gate → Warden → exit playthrough for combat/ammo pacing, plus a headed Pointer Lock pass and real simultaneous multi-touch check. Refresh `mobile-landscape.png`, because the existing image predates the HUD-overlap fix.
