# Final static code review: `doom-openai-5.6-sol-ultra.html`

## Actionable findings

### [P1] The blue-key objective and locked gate can be bypassed completely

The vertical corridor carved at lines 1303–1304 overlaps the reactor region carved at lines 1310–1312. With only the ordinary `entry` door open, the resulting walkable route is `(3,4) -> (12,4) -> (12,17) -> (16,17) -> (16,21)`, so the Warden and extraction area are reachable without collecting the key or opening `blueGate` at line 1327. The exit check at lines 1511–1514 requires only `wardenDead`, so this route can complete the mission while skipping its central key-door loop. It also exposes a secondary state regression: `setObjective` at lines 1489–1491 accepts a lower stage whenever its text differs, so collecting the optional key after killing the Warden replaces “Activate extraction” with the stale “Return to the blue reactor gate” objective. Move the locked gate onto the actual lower choke/seal the overlap (and add a reachability assertion that boss/exit are unreachable until `blueGate` opens), and make objective stages strictly monotonic.

### [P1] Global `Tab`/`Space` cancellation blocks keyboard access to overlay controls

`onKeyDown` unconditionally calls `preventDefault()` for `Tab` and `Space` at line 1770, regardless of `mode` or the focused element. Consequently keyboard users cannot tab among the title controls at lines 679–685, pause controls at lines 697–699, or result controls at lines 716–717; preventing Space also suppresses normal button activation. Intercept game keys only while `mode === "playing"` (and not when the event target is an interactive control), leaving native Tab/Space behavior intact on title, pause, and end overlays.

### [P1] Pause/end do not clear all transient touch and pointer input

The input state includes movement/turn axes and map hold at lines 1393–1394, plus dynamically assigned look-pointer state and `movePointer` at lines 1783–1799. `pauseGame` and `finishGame` clear only keys and fire flags at lines 1670–1674 and 1683–1684; `resumeGame` then resumes those remaining values unchanged at line 1687. If focus/visibility is lost while a joystick, look drag, or map button is held, a missing release/cancel event can resume with continuous movement/turning or a stuck automap. Introduce one `clearInputState()` that resets every axis/button, `mouseTurn`, `mapTouch`, look/move pointer IDs, pointer capture state, and the joystick transform, and call it from pause, finish, reset, blur/visibility loss, and pointer-lock loss.
