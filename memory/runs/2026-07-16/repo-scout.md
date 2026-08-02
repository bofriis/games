# Repository scout: solar-system 3D HTML

## Scope

- `Confirmed`: Read-only inspection for existing solar-system, WebGL, Three.js, 3D interaction, naming, and verification patterns. No product HTML, consolidated memory, or memory index was edited.
- `Confirmed`: This run log is the only file added by this agent.

## Repository findings

- `Confirmed`: At scan time the repository had 50 root-level HTML files, no `package.json`, build config, shared test suite, or checked-in browser harness. The repository contract remains one root-level, direct-open HTML file with inline CSS/JavaScript and no required backend/build step.
- `Confirmed`: `space-openai-5.6-sol-ultra.html` did not yet exist at scan time.
- `Confirmed`: A repository-wide search found no solar-system model, planet/orbit dataset, moon-landing marker, asteroid-belt model, or satellite catalog to reuse. `galaxy.html`, the `asteroids*.html` files, and the Space Invaders variants are 2D/arcade games, not astronomical simulators.
- `Confirmed`: The most consistent requested filename is `/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html`, following `doom-openai-5.6-sol-ultra.html` and `waves-openai-5.6-sol-xhigh.html`. Do not copy the older inconsistent `aquarium-openai-5.6sol-ultra.html` missing the hyphen before `sol`.

## Strongest reusable references

1. `/Users/bofriis/Dropbox/workspace/games/waves-openai-5.6-sol-xhigh.html`
   - `Confirmed`: Best direct match for dependency-free interaction: raw WebGL 2 startup/error handling (lines 653–672), a labeled time-scale slider (630), camera/view/projection math and a pixel-budget DPR cap (1094–1140), clamped simulation time (1177–1186), and drag orbit, pinch/wheel zoom, reset, keyboard controls, and pointer-capture cleanup (1311–1386).
   - `Recommendation`: Reuse its camera/input/time/UI architecture, not its ocean-specific shaders or mesh.
2. `/Users/bofriis/Dropbox/workspace/games/aquarium-openai-5.6sol-ultra.html`
   - `Confirmed`: Strongest resilience pattern: separate WebGL and Canvas fallback canvases (393–394), reduced-motion handling (587, 1444), guarded WebGL 2 creation/retry (1415–1427), responsive DPR-capped rendering (2233–2259), and pointer/touch/wheel controls (2349–2430).
   - `Recommendation`: Keep the separate-canvas fallback/error pattern if time permits. Never request a 2D context from a canvas already locked to WebGL.
3. `/Users/bofriis/Dropbox/workspace/games/porsche-cayenne-codex-5.5-xhigh.html`
   - `Confirmed`: Best high-level model-viewer reference: pinned Three.js import map plus `OrbitControls` (316–325), PBR renderer/tone mapping (368–382), damped orbit controls (386–400), procedural geometry/material helpers, multi-light setup (751–783), and responsive camera fitting/reset/animation (1135–1203).
   - `Caveat`: It requires runtime CDN access. Project history records blank pages from stale CDN paths and unresolved bare `three` imports; an import map must cover both core Three.js and addons.
4. `/Users/bofriis/Dropbox/workspace/games/aquarium-openai-5.4xhigh.html`
   - `Confirmed`: Small, clear pinned-import-map + `OrbitControls` example (89–119) and tap-versus-drag intent handling (451–530). Use only if an external Three.js dependency is explicitly accepted.
5. `/Users/bofriis/Dropbox/workspace/games/lunarlander3d.html`
   - `Confirmed`: Minimal procedural Three.js space-scene reference with a pinned module import (72–73), capped DPR renderer (97–98), procedural lunar terrain, lighting/shadows, and responsive animation (675–716). It has no general orbit/zoom viewer controls.

## Implementation recommendation

- `Recommendation`: Under the current no-new-dependency rule, use a single dependency-free raw-WebGL2 file based on the `waves` camera/time/input shell and `aquarium` startup/fallback conventions. Generate UV spheres, rings, orbit lines, star points, asteroid instances, and labels procedurally; keep simulation data separate from render-scale transforms.
- `Recommendation`: Preserve physically correct relative radii for planets and moons, but explicitly separate `radiusScale` from `distanceScale`. Literal radii and literal interplanetary distances cannot remain simultaneously legible in one linear overview. A disclosed `True relative sizes` mode plus a default compressed-orbit/exaggerated-small-body mode is the most honest usable design.
- `Recommendation`: Attach moon-landing markers in Moon-local latitude/longitude coordinates so they rotate and move with the Moon. Use projected DOM labels or a small overlay canvas rather than baking text into 3D geometry.
- `Recommendation`: Use a bounded time slider that supports reverse, pause, real time, and accelerated presets; update orbital state from absolute simulation time rather than incrementally accumulating orbital angles, avoiding drift when scrubbing.
- `Recommendation`: Use shared low/medium/high sphere meshes, instanced asteroids/stars, capped DPR/pixel budget, no per-frame DOM writes unless values change, and aggressive label culling. Keep the Sun as the primary point light plus a small ambient floor for readability.
- `Alternative`: If external Three.js is approved, the `porsche` import-map/OrbitControls pattern is the fastest and most maintainable route: `SphereGeometry`, `RingGeometry`, `InstancedMesh`, `Sprite`/DOM labels, `Raycaster`, and built-in lights materially reduce implementation risk.
- `Think out of the box`: Add an optional logarithmic “Atlas view” that transitions continuously between true local scale near a selected body and compressed heliocentric scale far away. It can preserve scientific values while keeping the whole system explorable.

## Verification and serving patterns

- `Confirmed`: No repository-specific build or serve command exists. Direct `file://` loading is the canonical check; an HTTP-server run is optional and cannot replace it.
- `Confirmed`: Existing syntax practice is to extract executable inline/module JavaScript to `/tmp/<name>.mjs` and run `node --check /tmp/<name>.mjs`.
- `Confirmed`: Existing browser practice is cached Playwright Core against installed Brave at `/Applications/Brave Browser.app/Contents/MacOS/Brave Browser`, without adding a dependency. Test desktop and mobile viewports, page/console/request errors, orbit/zoom/picking, pause/time scrubbing, reset, resize/high-DPR, and a nonblank WebGL screenshot.
- `Confirmed`: For WebGL nonblank validation, use browser screenshots and pixel sampling. Project history warns that `readPixels` on the default non-preserved drawing buffer can return zeros.
- `Confirmed`: If a CDN/module implementation is chosen, verify both direct opening and an optional local HTTP run; a generic server command is `python3 -m http.server 8000 --directory /Users/bofriis/Dropbox/workspace/games`. Network-offline `file://` testing will necessarily fail for CDN imports and should be reported as an architectural limitation, not a renderer bug.

## Confidence and caveats

- Confidence: **high** for repository structure, absence of an existing solar-system implementation, naming, reusable interaction patterns, and verification conventions.
- `Open question`: Whether an external Three.js dependency is acceptable. The repository defaults say no unless explicitly approved; raw WebGL2 is compliant but substantially more implementation work.
