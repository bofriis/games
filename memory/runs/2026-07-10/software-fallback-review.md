# Software fallback review

## Scope

Read-only review of `aquarium-openai-5.6sol-ultra.html` software-rendered fallback. The HTML and consolidated memory were not edited.

## Verification

- `Confirmed`: Extracted application JavaScript parses with `new Function`.
- `Confirmed`: A mocked `webgl2 => null`, Canvas2D-success run selected `software-3d`, hid `#gl`, showed `#soft`, initialized 14 fish, drew one complete frame, queued the next frame, and threw no runtime error.
- `Confirmed`: The forced frame made about 1,855 mocked Canvas2D method calls at the baseline 14-fish/zero-food state.
- `Confirmed`: The startup fallback installed one Feed click handler and one software-canvas pointer-down handler; early returns prevent duplicate WebGL/software UI handlers on the current startup-failure paths.
- `Confirmed`: Far-to-near painter sorting at line 1221 is correct for the `project().depth` convention. No projection or draw-order blocker found.
- `Confirmed`: Current context-acquisition exceptions are caught at lines 571-580 and 1387-1414.

## Prioritized findings

### P1 / Medium — a successfully created WebGL context can still leave a blank aquarium

There is no `webglcontextlost` listener or first-frame failure handoff. Once lines 1386-1415 accept a WebGL2 context, failures in the render path at lines 2219-2233 never select `startSoftwareAquarium`. Add a one-shot renderer state/teardown function and switch to software on context loss (and optionally a guarded first WebGL frame). Teardown is required before switching so the two RAF loops and UI handlers cannot coexist.

### P1 / Medium — the software fallback is too expensive for its target failure mode

Lines 690-702 read layout and recompute backing-store sizing every frame; lines 1367-1376 redraw continuously at up to 1.8 DPR. The baseline mock observed about 1,855 Canvas2D calls per frame before food/particles, plus several full-canvas gradient fills. On machines where accelerated graphics failed, this is likely to stutter badly, especially on high-resolution displays. Cache size via a resize/dirty flag, cap software DPR by a total-pixel budget (typically 1.0-1.25), and consider a 30 FPS software render cadence.

### P2 / Medium — software errors after context acquisition are not contained

Line 569 hides the fatal fallback panel before feature/runtime validation. Initialization at lines 587-1382 and each frame at lines 1367-1376 are outside a guard. A missing/throwing Canvas2D method such as `ellipse` or `setTransform` terminates the RAF loop and leaves the software canvas/UI visible instead of showing `#fallback`. Feature-test the Canvas methods used, synchronously resize/draw one frame inside `try`, and route later fatal frame errors through a one-shot failure handler.

### P2 / Medium — tap-to-feed projection diverges after orbiting

Lines 1284-1288 map screen X directly to world X and screen Y directly to world Z, ignoring `cameraSoft.yaw` and `cameraSoft.pitch`. After dragging the camera, food appears at a different apparent location from the tap. Use the same camera-relative right/flat-forward mapping as the WebGL path, or unproject onto the feeding plane.

### P2 / Medium — claimed pellets are still chased by other fish

Lines 787-796 penalize, but do not exclude, food claimed by another fish. Lines 826-837 can repeatedly reselect that claimed pellet and then set `chasing` without verifying ownership. `consumeSoftFood` prevents double counting, but several fish can converge on one pellet while other pellets are available/claimed. Skip foreign-claimed food in `findSoftFood`, or make chase eligibility require an unclaimed/self-claimed target.

## Confidence and caveat

Confidence: high for branch selection, first-frame Canvas API execution, handler counts, and code-path findings. Visual browser QA and real-device frame timing were not performed in this review.
