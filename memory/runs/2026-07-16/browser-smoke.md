# Browser smoke test — Solar System atlas

Status: `Confirmed`

## Scope

- Target: `space-openai-5.6-sol-ultra.html`
- Tested revision SHA-256: `3ffc6eb5c96f5ea7011fe4aabbc4e94edfbc66f2680d1783eb70c9f11aadabf5`
- Browser tooling: locally cached Playwright `1.53.0`, Chromium build `1178`, headless SwiftShader WebGL
- Viewports: desktop `1440 × 900`; mobile `390 × 844`, touch/mobile emulation
- Runner: `output/playwright/space-solar-smoke.js`

## Result

`Confirmed`: 23/23 final checks passed. No product defect was reproduced.

- Startup completed (`#boot.done`) with no visible WebGL fallback/error screen.
- No JavaScript page errors, console errors, or failed requests occurred on desktop or mobile.
- WebGL 2 produced nonblank frames:
  - desktop: `45,435` pixels different from the clear background, `125` sampled colours, luminance range `228`;
  - mobile: `24,541` varied pixels, `75` sampled colours, luminance range `228`.
- The desktop page exposed 41 object options and 41 matching scene labels; 10 labels were visible in the overview and all visible buttons had an accessible name.
- The labels toggle hid all visible labels and restored 10.
- Earth focus set the Earth rail button current and exposed Earth, Moon, ISS, Hubble, GPS-reference, and GEO-reference labels.
- Dragging the canvas changed common label projections by up to `295.22 px`; wheel zoom changed them by up to `96.63 px` with simulation time paused.
- The time range accepted the `Home` interaction, moved to its minimum `-36524`, displayed `1 January 1900`, and paused simulation.
- The scale control changed from `Explore distances` to `True scale 1:1`, updated its explanatory key, and restored correctly.
- Moon focus exposed all 10 landing entries. Filters returned 6 crewed and 4 robotic entries. Selecting Apollo 11 set `aria-current=true` and announced the Mare Tranquillitatis focus.
- Mobile had `scrollWidth=390` at a `390 px` viewport. Earth/Moon focus worked, Moon opened the landing detail panel, all key controls stayed inside the viewport, and the open detail panel had `0 px` overlap with the timeline.
- Visual review of both screenshots confirmed a lit, nonblank Moon and star field on desktop plus readable, unclipped controls/details on mobile.

## Artifacts

- `output/playwright/space-solar-smoke-desktop.png` (`40234a464df3c1f65bad7c654ff716b12bd969a1841323c84265cee49f29b13b`)
- `output/playwright/space-solar-smoke-mobile.png` (`eb8e578e47f1f2bab760f1042b1714a4f6178a9afb32b5626d01f253f21fd7ea`)
- `output/playwright/space-solar-smoke.js`

## Caveats

- `Confirmed`: the run used software SwiftShader because sandboxed headless Chromium cannot use the normal macOS GPU path. Chromium emitted its expected software-WebGL deprecation warning.
- `Confirmed`: Chromium emitted `ReadPixels` performance warnings only when the harness synchronously sampled the WebGL framebuffer for nonblank evidence; these were test-induced, not application console errors.
- Real-device pinch gestures and a hardware-GPU browser were not exercised in this pass.

