# Implementation review — `space-openai-5.6-sol-ultra.html`

## Scope and final status

- `Confirmed`: Reviewed runtime initialization, WebGL 2 / GLSL, render ordering, camera and orbital math, pointer and keyboard interaction, accessibility state, responsive layouts, and steady-state performance.
- `Confirmed`: This review agent did not edit the product HTML. Findings were sent to the coordinator, which applied the product fixes.
- `Confirmed`: Final reviewed artifact is 2,685 lines / 118,923 bytes, SHA-256 `3453a387c3c1dd44868aee261be2a6f3d294c07bc588526dfde28b9de812eb12`.
- `Confirmed`: No unresolved high- or medium-severity implementation defect remains in the reviewed scope.

## Findings, prioritized by original severity

### P1 — landing and spacecraft markers were overwritten by opaque bodies — resolved

Initial evidence:

- Landing/craft points used additive blending with `depthMask(false)` and were drawn before opaque bodies. The later sphere fragments therefore replaced marker colour even when a marker was physically in front of the surface.
- The pre-fix Moon screenshot showed pins only where their point sprites protruded past the lunar limb; no pins appeared over the visible lunar face.

Fix and retest:

- Background stars/asteroids and foreground annotations are now separate passes at [space-openai-5.6-sol-ultra.html:1931](/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html:1931) and [space-openai-5.6-sol-ultra.html:1950](/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html:1950).
- Opaque bodies now write depth before foreground pins at [space-openai-5.6-sol-ultra.html:2047](/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html:2047).
- Final screenshot visibly shows crewed and robotic pins on the Moon's face, while body depth still hides far-side pins.

### P1 — accelerated focused bodies outran the smoothed camera — resolved

Initial evidence:

- Camera smoothing was applied to the absolute world-space focus position. At the default 30 days/second, the Moon moves around its compressed local orbit about 1.1 times per real second.
- A 60 Hz low-pass simulation of the original `6.5 s⁻¹` target smoothing produced approximately `7.28` world units of steady-state Moon-target error, versus a Moon focus distance of only `0.72` units. The Moon could leave the close-focus view while technically selected.
- Landing focus also set yaw/pitch only once while leaving time running, so the chosen surface site immediately rotated away.

Fix and retest:

- The camera now locks translation to the live focus position and smooths only a decaying transition offset at [space-openai-5.6-sol-ultra.html:1756](/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html:1756).
- Landing-site focus pauses simulation and snaps the target before framing the site at [space-openai-5.6-sol-ultra.html:2260](/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html:2260).
- Final browser checks passed Earth focus, Moon focus, drag, wheel zoom, time scrub, and Apollo 11 focus.

### P2 — ring dimensions and lighting ignored each planet's model — resolved

Initial evidence:

- One fixed annulus spanned 1.00–2.42 body radii for both Saturn and Uranus even though the data declared Saturn `[1.15, 2.41]` and Uranus `[1.64, 2.00]`.
- Ring lighting used the global light-direction Y component instead of the transformed ring-plane normal, so axial tilt did not affect illumination.

Fix and retest:

- The ring vertex shader maps normalized annulus coordinates through per-body `uInnerRadius` / `uOuterRadius` at [space-openai-5.6-sol-ultra.html:1265](/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html:1265).
- The fragment shader uses the transformed ring normal for illumination at [space-openai-5.6-sol-ultra.html:1286](/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html:1286).
- WebGL shader compilation/linking and nonblank rendering passed in final Chromium WebGL 2 smoke tests.

### P2 — invisible far-side landing sites could win pointer picking — resolved

Initial evidence:

- Every filtered site was added to the hit candidates without a visibility/occlusion test. Site priority exceeded body priority, so a far-side site could be selected through the Moon.

Fix:

- Picking now rejects sites whose outward surface normal faces away from the camera at [space-openai-5.6-sol-ultra.html:2441](/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html:2441).

### P2 — mobile time-rate and drawer accessibility defects — resolved

Initial evidence:

- At widths up to 760 px, only the already-active speed button was visible, leaving no way to select another rate; at 430 px the group was hidden.
- A closed mobile detail drawer was translated off-screen but remained in the keyboard focus order.
- The range input exposed raw J2000 day offsets rather than a human-readable date.
- Projected object-label buttons were descendants of `aria-hidden="true"`.

Fix and retest:

- Mobile now uses a visible rate select at [space-openai-5.6-sol-ultra.html:515](/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html:515) and [space-openai-5.6-sol-ultra.html:817](/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html:817); desktop toggle states explicitly expose `aria-pressed`.
- Closed details now set both `inert` and `aria-hidden` at [space-openai-5.6-sol-ultra.html:2207](/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html:2207).
- The date slider updates `aria-valuetext` at [space-openai-5.6-sol-ultra.html:2385](/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html:2385).
- Interactive projected labels are no longer inside an ARIA-hidden container at [space-openai-5.6-sol-ultra.html:843](/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html:843).

### P2 — avoidable paused-state CPU / allocation work — resolved materially

Initial evidence:

- Every animation frame rebuilt and re-uploaded orbit arrays and reran up to 1,550 asteroid Kepler solves even while time was paused.

Fix:

- Static orbit buffers are cached by scale mode at [space-openai-5.6-sol-ultra.html:1803](/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html:1803).
- Simulation and asteroid updates are skipped when day/scale has not changed at [space-openai-5.6-sol-ultra.html:1867](/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html:1867) and [space-openai-5.6-sol-ultra.html:2040](/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html:2040).

### P2 — 390×844 Moon drawer overlapped the enlarged timeline by 8 px — resolved

Initial evidence:

- First revised smoke run: `panelTimelineOverlap: 8` after the mobile speed select increased timeline height to 128 px.

Fix and retest:

- The <=430 px drawer offset is now 142 px at [space-openai-5.6-sol-ultra.html:712](/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html:712).
- Final 390×844 run: `panelTimelineOverlap: 0`, `scrollWidth: 390`, all key controls inside the viewport.

### P3 — cancelled pointers could trigger selection — resolved

Initial evidence:

- `pointercancel` shared the click-producing release path, so an unmoved cancellation inside 450 ms could call `activatePick`.

Fix:

- Cancellation now uses cleanup-only mode at [space-openai-5.6-sol-ultra.html:2577](/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html:2577).

## Verification

- Embedded JavaScript syntax: `OK` via extraction plus `new Function(...)` parse.
- Final Playwright/Chromium WebGL smoke: **23/23 passed**.
  - Desktop: 1440×900, nonblank WebGL 2 frame, controls, labels, Earth/Moon focus, drag, wheel zoom, timeline, true/explore scale, all 10 landing sites, filters, Apollo 11 focus.
  - Mobile: 390×844, nonblank WebGL 2 frame, no horizontal overflow, Earth/Moon focus, landing drawer, timeline separation, all essential controls in viewport.
  - Runtime: zero page errors, console errors, and failed requests.
- Visual marker verification: [desktop Moon screenshot](/Users/bofriis/Dropbox/workspace/games/output/playwright/space-solar-smoke-desktop.png).
- Mobile layout verification: [mobile screenshot](/Users/bofriis/Dropbox/workspace/games/output/playwright/space-solar-smoke-mobile.png).
- Expected test-only warnings: Chromium software-WebGL fallback notice and `readPixels` stalls caused by the harness's framebuffer inspection.

## Remaining low-risk caveats

- `Confirmed`: The renderer still schedules continuous animation frames while paused. Expensive simulation, asteroid, and orbit recomputation is now cached/skipped, so this is an energy optimization rather than a functional blocker.
- `Confirmed`: WebGL context loss presents a reload instruction instead of rebuilding resources in place.
- `Open question`: Real hardware-GPU performance and physical-device pinch behaviour were not exercised; final browser verification used headless Chromium with SwiftShader.

## Confidence

High for current-source runtime, shader compilation, render ordering, desktop/mobile layout, documented controls, and the resolved findings above. Medium for device-specific GPU/gesture behaviour not represented by the headless test environment.
