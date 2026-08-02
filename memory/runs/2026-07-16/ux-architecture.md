# UX and architecture proposal: `space-openai-5.6-sol-ultra.html`

## Scope

- `Confirmed`: Design-only review for a single-file, interactive 3D Solar System experience with planets, moons, asteroids, artificial satellites/spacecraft, lunar landing sites, camera movement, zoom, rotation, lighting, and time control.
- `Confirmed`: No product/source file was edited. This run log is this agent's only repository change.
- `Confirmed`: The target filename should be `space-openai-5.6-sol-ultra.html`; the user's extensionless name is interpreted using the repository's root-level `.html` convention.
- `Confirmed`: The repository contract favors a root-level standalone HTML document with inline CSS/JavaScript that opens directly from `file://`, without a build step, backend, newly installed dependency, or required network access.
- `Confirmed`: The recent `waves-openai-5.6-sol-xhigh.html` provides a relevant raw-WebGL2 precedent: inline shaders, procedural geometry, capped device pixel ratio, pointer drag, wheel/pinch input, responsive controls, reduced-motion handling, guarded shader startup, and a visible failure state.

## Requirements interpretation

- `Assumption`: “lightning” means scene **lighting**, not electrical lightning effects.
- `Assumption`: “satellites” includes representative artificial satellites/spacecraft, because natural satellites are already covered by “moons.” Artificial satellites are too small to render visibly at planetary scale, so their glyphs and hit targets must be explicitly labeled as visibility-enhanced.
- `Assumption`: “sizes of planets and moons must be realistic” means every planet and moon geometry uses a single linear radius scale derived from its physical mean/equatorial radius. A body must not be secretly inflated to make it clickable.
- `Confirmed`: Literal body sizes and literal interplanetary distances cannot both be readable in one overview. At true scale, planets are sub-pixel when their orbits fit on screen. The UI must expose this tradeoff rather than silently falsify it.
- `Recommendation`: Keep planet/moon/Sun radii physically proportional in all modes. In the default **Explore scale**, compress orbital distances monotonically and show `Bodies 1× · distances compressed`. Provide a **True scale** toggle that applies one common kilometre-to-scene scale to both radii and distances; selection labels and non-geometric locator halos keep tiny bodies discoverable. Locator halos, landing pins, orbit paths, and spacecraft icons are UI annotations, not body geometry.
- `Recommendation`: Treat orbit positions as educational approximations unless the implementation includes a tested high-precision ephemeris. Show an unobtrusive `Approximate Keplerian positions` disclosure; do not imply live/current TLE accuracy for artificial satellites.

## Genuinely different implementation approaches

Ratings are relative to this repository and task. `High` is favorable except under effort/risk, where it means more costly/risky.

| Option | Direction | 3D / fidelity | Simplicity | Maintainability | Performance | Offline/security | Effort | Risk | Flexibility |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1. Canvas 2D projected planetarium — conservative | CPU orbital model projected into a 2D canvas, shaded radial-gradient discs, DOM labels | Low–medium; convincing depth cues but not genuine 3D geometry/lighting | High | High | High | High | Low | Low | Medium |
| 2. Three.js from a pinned CDN — rapid/practical | Three.js meshes, lights, raycasting, orbit camera, points, and procedural canvas textures | High | High | High | High | Medium–low; network/module availability and supply-chain surface | Medium | Medium–high in `file://`/offline use | High |
| 3. Raw WebGL2 with CPU ephemeris — scalable/offline | Inline GLSL, shared sphere/annulus meshes, CPU camera-relative orbital transforms, GPU-instanced asteroids/stars | High | Medium–low | Medium–high with strict subsystem boundaries | Very high | Very high | High | Medium | Very high |
| 4. Embedded Three.js source — offline framework | Vendor a minified framework and license header directly into the document | High | Medium | Medium; framework internals make the single file very large | High | High at runtime | Medium | Medium; dependency approval, payload, and difficult review | High |
| 5. WebGPU renderer with WebGL2 fallback — creative/high-end | WebGPU compute/instancing and modern material pipeline, duplicated fallback renderer | Very high on supported hardware | Low | Low–medium | Very high | High | Very high | Very high; two renderer paths and uneven mobile support | Very high |

### Decision

Choose **option 3: raw WebGL2 with a CPU ephemeris and semantic zoom**.

Decision criteria:

- It is the only high-fidelity option that also fully preserves the repository's offline, direct-open, one-file behavior without adding an external library.
- Shared meshes, instanced point fields, simple analytic lighting, and camera-relative transforms are sufficient for this scene and avoid framework overhead.
- Raw WebGL2 is established by the repository's newest 3D simulation, reducing architectural novelty.
- The main risk is implementation complexity. Control it by limiting the first complete scene to one shader family, two or three sphere LODs, one annulus mesh, one point/marker pipeline, and a small inline math layer.
- Do not select the CDN path unless the user explicitly accepts required network access. Do not select WebGPU for the first build; dual-renderer implementation would consume effort better spent on data correctness, interaction, and QA.

## Selected experience design

### First view and visual hierarchy

1. Open on an angled Solar System overview with the Sun, eight planets, restrained orbit paths, the asteroid belt, and only high-priority labels visible.
2. The scene occupies the full viewport. UI chrome stays sparse: title/status top-left, selected-object detail top/right on desktop, and a compact timeline along the bottom.
3. Selecting a body keeps the orbital context. Activating **Focus** moves the camera target to that body and changes semantic zoom from solar overview to its local moon system.
4. Focusing the Moon reveals lunar landing pins and a landing-site list. Choosing a site rotates the Moon to the coordinate and frames its pin without changing the Moon's geometry scale.
5. Mobile uses the same canvas with a bottom sheet for object details. It starts collapsed so the scene remains dominant; the timeline wraps above device safe-area insets.

### Primary controls

- Pointer drag: orbit the camera around the current target.
- Mouse wheel or two-finger pinch: zoom over a large logarithmic range.
- `Shift` + drag, right-drag, or two-finger translation: move/pan the focus target.
- Tap/click: select a visible body, major asteroid, spacecraft marker, or landing-site pin using an expanded *hit area*, never inflated body geometry.
- Double-click/double-tap, `Enter`, or a labeled **Focus** button: focus the selection.
- Native grouped object selector: Sun; planets; major moons; major asteroids; artificial satellites/spacecraft. It provides a keyboard and screen-reader equivalent to canvas picking.
- `Space`: play/pause time. Arrow keys: orbit camera. `+`/`-`: zoom. `F`: focus selection. `R`: return to Solar System overview.
- Keep controls discoverable in a single concise hint that disappears after interaction and remains available from a Help button.

### Time interaction

- A native date/time range slider is the requested primary time control. Display the selected UTC date immediately adjacent to it and expose the same value with `<output>`.
- Play/pause advances the same model time; a compact speed selector offers bounded, understandable rates such as `1 day/s`, `1 month/s`, and `1 year/s`. Avoid an unbounded exponential speed slider.
- Choose a documented supported date interval appropriate to the orbital data, for example 1900–2100 for low-precision secular planetary elements. Clamp outside values rather than extrapolating silently.
- Update orbital positions and axial rotations from simulation time, not wall-clock animation time. Clamp large animation deltas and do not “catch up” after a hidden tab.
- If `prefers-reduced-motion: reduce` is active, start paused and disable camera fly-to easing; user-driven scrubbing remains available.

### Scale communication

- Default badge: `EXPLORE SCALE — body sizes proportional · distances compressed`.
- True-scale badge: `TRUE SCALE — radii and distances 1:1`.
- All planet/moon/Sun meshes use `radiusKm × bodyScale`; neither LOD nor picking changes the world-space radius.
- Orbit compression applies only to a parent-relative position vector: preserve direction and map its radial magnitude through one documented monotonic function. Use separate disclosed solar-system and local moon-system distance domains so Moon systems remain navigable.
- Labels, selection rings, glows, orbit strokes, spacecraft icons, and landing pins have minimum screen-space sizes. Keep them visually distinct from the physical sphere surface so they cannot be mistaken for object size.

## Single-file architecture

### Document layers

1. Fullscreen WebGL2 `canvas` for bodies, rings, orbit lines, asteroid/star points, atmospheres, and lighting.
2. DOM overlay for semantic controls, selected-object facts, projected labels, landing-site buttons, live status, errors, and help. DOM text remains crisp at all DPRs and accessible without duplicating text inside WebGL.
3. Optional separate Canvas 2D fallback, hidden by default. If implementation time is constrained, ship a precise WebGL failure panel first; do not pretend an untested partial renderer is a reliable fallback.

### Data model

Use immutable declarative records and stable IDs:

```text
BODY = {
  id, name, kind, parentId,
  radiusKm, flattening, axialTiltDeg, rotationPeriodHours,
  orbit: { epochJD, aKm/AU, e, i, node, periapsis, meanAnomaly, optionalRates },
  renderStyle, ring, atmosphere, facts
}

LANDING_SITE = {
  id, name, program, dateUTC, latitudeDeg, longitudeDeg, kind
}

SPACECRAFT = {
  id, name, parentId, markerStyle,
  orbitOrPath, accuracyDisclosure
}
```

- Store physical values in explicit units; convert at subsystem boundaries. Do not mix scene units, kilometres, AU, radians, and degrees in unnamed fields.
- Separate natural bodies from visual-only belt particles. Include pickable records for major asteroids such as Ceres and Vesta; draw the remaining belt as a deterministic instanced distribution.
- Put lunar landing coordinates in one data table and use one tested latitude/longitude-to-unit-vector function. The Moon transform must preserve a consistent prime meridian and tidal-lock orientation so pins do not drift or appear on the wrong hemisphere.
- Suggested landing scope: the six Apollo crewed sites plus a representative international robotic set. Prefer a bounded, legible list over dozens of overlapping labels; all retained sites stay available in the panel even when canvas labels are culled.

### Simulation and coordinate precision

- Use JavaScript `Number` (double precision) for the ephemeris, parent-relative positions, rotation angles, and camera state.
- Solve Kepler's equation with a bounded Newton iteration and known convergence fallback. Planetary positions may use J2000 elements plus secular rates; moon and spacecraft paths can use explicitly labeled simplified elements.
- Compose parent/child transforms hierarchically: Sun → planet → moon / artificial satellite → surface marker.
- Before sending positions to WebGL float uniforms/buffers, subtract the current camera/focus origin in double precision. This camera-relative origin prevents visible jitter across AU-to-kilometre zoom ranges.
- Rebase near/far planes by semantic zoom level. Avoid one extreme fixed depth range. If needed, render opaque bodies and large orbit lines in separate depth ranges rather than introducing a fragile logarithmic-depth shader immediately.
- Precompute sampled orbit-line geometry when scale mode or relevant orbital data changes, not every frame.

### Rendering pipelines

- **Body pipeline:** one indexed UV sphere or icosphere family with low/medium/high shared LOD meshes. Select LOD by projected radius; the selected/focused body may use the highest LOD.
- **Material pipeline:** a small style ID and parameter block per body. Inline procedural shaders provide rocky noise, Earth-like land/ocean masks, gas-giant bands, cloud/atmosphere rim, Moon crater variation, and emissive Sun. Exact surface cartography is out of scope unless image assets are embedded and sourced.
- **Lighting:** compute a Sun direction per body in camera-relative coordinates; use stable ambient + Lambert diffuse + restrained specular/Fresnel. The Sun is emissive. Analytic terminators provide the requested lighting without costly shadow maps. Add atmosphere shells only for bodies that need them.
- **Rings:** one shared annulus mesh with radial opacity/banding for Saturn and optional faint systems. Render after opaque bodies with depth testing and correct back-to-front handling for the small transparent set.
- **Asteroids/stars:** deterministic seeded point/quad buffers in one or two instanced/point draw calls. Major asteroids use the body pipeline and remain pickable.
- **Orbit lines:** static line-strip buffers; fade low-priority lines and emphasize only the selected family. Never rely on a unique color for every object.
- **Picking:** CPU ray-to-sphere intersection against the small body set, followed by projected-distance hit testing for sub-pixel bodies and UI markers. Prioritize nearest visible hit; ignore occluded/behind-camera labels.
- **Labels:** project only the Sun, planets, current local system, selected item, and hovered item each frame. Resolve simple overlap and update DOM positions at a bounded cadence; do not create a DOM node per asteroid.

### Camera and application state

Keep renderer, simulation time, scale mode, selection, and camera separate:

```text
state = {
  selectedId, focusId,
  simulationJD, playing, timeRate,
  scaleMode,
  camera: { target, distance, yaw, pitch, pan },
  quality, reducedMotion
}
```

- Camera orientation uses quaternions or a pitch-clamped spherical orbit representation to avoid flips.
- Selection does not force focus; this prevents every exploratory click from causing motion sickness.
- Smooth camera transitions are critically damped, interruptible by input, and disabled under reduced motion.
- Use one `requestAnimationFrame` loop with a clamped delta. Pause expensive label and simulation updates while the document is hidden.

## Performance boundaries

- Target approximately 60 FPS on an ordinary laptop and at least 30 FPS on a typical modern mobile device.
- Cap effective device pixel ratio (for example 1.75 desktop and 1.25–1.5 mobile) and optionally adapt internal render scale after sustained slow frames; CSS/DOM UI stays native resolution.
- Initial content budget: Sun + 8 planets + roughly 15–25 major moons + 2–4 major asteroids + a few spacecraft markers; 2,500–8,000 belt particles depending on device class; 1,000–3,000 background stars.
- Keep sphere/ring/orbit buffers static and shared. Keep body draw calls bounded; instance point fields. Avoid full-scene shadow maps, bloom passes, high-frequency volumetrics, and per-asteroid physics.
- Use typed arrays and reusable scratch vectors/matrices in hot paths. Do not allocate objects, arrays, or formatted strings per body per frame.
- Update numerical readouts and DOM labels only when values change or at a limited cadence (for example 10–20 Hz); rendering may remain 60 Hz.
- Cull minor moons, landing markers, orbit lines, and labels by semantic zoom and projected size. Culling must not remove items from the accessible object selector.
- Listen for `webglcontextlost`; prevent the default loss handling, stop rendering safely, and either rebuild resources on restore or show the explicit failure/retry state.

## Accessibility and responsive behavior

- Give the canvas a concise accessible name and a non-canvas text description of the current selection. Treat the canvas as a visual exploration surface, not the only control surface.
- Use native `button`, `select`, `input type="range"`, and `output` elements with visible labels, keyboard focus, and at least 44×44 CSS-pixel touch targets.
- A polite `aria-live` region announces only meaningful changes: selected/focused object, scale mode, play/pause, and chosen landing site. Do not announce continuously changing dates while time is playing.
- Make every canvas-selectable object available through a grouped native selector. Make every landing pin available as a named button/list item when the Moon is selected.
- Keep focus rings visible. Pair color with text, icon shape, or line treatment. Ensure details, slider labels, and error text meet contrast requirements.
- Honor reduced motion as described above. Avoid bright full-screen flashes and rapid pulsation; Sun glow and selection animation remain restrained.
- Desktop: detail panel can occupy a bounded right column; timeline spans the lower center without covering the selected object unnecessarily.
- Mobile portrait: detail becomes a collapsed bottom sheet; timeline and core controls wrap above safe-area insets; nonessential help and facts collapse first. The canvas remains usable from 320×568.
- Mobile landscape: details collapse to a narrow side sheet, and the time row stays one or two lines. Use Pointer Events and `touch-action: none` only on the scene interaction region, not native controls.
- Support orientation changes, browser zoom to 200%, notched safe areas, coarse pointers, and mouse/keyboard without separate code paths where Pointer Events suffice.

## Browser and correctness QA checklist

### Static / offline checks

- [ ] File is named `space-openai-5.6-sol-ultra.html` and opens from `file://` with network disabled.
- [ ] No external scripts, stylesheets, modules, fonts, images, imports, `fetch`, XHR, WebSocket, `eval`, or dynamic script injection.
- [ ] Extracted inline JavaScript parses successfully; every literal DOM ID reference resolves; every range/select has a visible label.
- [ ] All shader programs report compile/link success, and failures show actionable visible text rather than a blank canvas.
- [ ] Radius and orbit data fields include units; angle conversions occur once and are tested.

### Astronomical/data checks

- [ ] Planet and moon render radii equal `radiusKm × one shared body scale`; Explore/True scale never changes relative body radii.
- [ ] Known radius ratios pass spot checks, especially Moon/Earth and Jupiter/Earth.
- [ ] Kepler solver handles low and high eccentricity records without NaN/infinite loops across the supported date range.
- [ ] Parent transforms keep moons attached to the correct planet as time scrubs forward and backward.
- [ ] Moon landing-site latitude/longitude conversion is checked against at least Apollo 11 and one far-side site; east/west and near/far hemispheres are not mirrored.
- [ ] Tidal-lock/Moon orientation stays consistent while orbiting Earth.
- [ ] Artificial-satellite positions carry a visible approximation/epoch disclosure if they are not propagated from current TLEs.

### Interaction checks

- [ ] Drag orbit, pan, wheel zoom, pinch zoom, click/tap selection, Focus, overview reset, and keyboard equivalents work without stuck pointer state.
- [ ] Pinch does not also trigger accidental body selection; controls do not leak pointer events into the scene.
- [ ] Tiny true-scale bodies remain selectable through labels/object selector/expanded hit areas while their rendered geometry remains physically sized.
- [ ] Slider scrubbing updates bodies immediately in both directions; play/pause and all speed options use the same simulation clock.
- [ ] Selection remains stable while time plays; focusing a moving moon keeps the camera origin rebased without jitter.
- [ ] Moon focus reveals landing sites, selecting a site frames the correct pin, and leaving Moon focus cleans up labels without orphan DOM nodes.
- [ ] Hidden-tab/blur resume does not jump the simulation or camera.

### Visual / responsive checks

- [ ] Chrome, Firefox, and Safari desktop smoke tests; Chromium Android and iOS Safari touch tests where available.
- [ ] Resize, high-DPR, 320×568 portrait, 844×390 landscape, 1366×768, and 4K layouts contain all essential UI without clipping or overlap.
- [ ] Planet night sides, Sun emission, rings, atmosphere shells, depth order, and orbit-line occlusion look correct from above/below the ecliptic.
- [ ] Labels hide behind the camera, do not cluster over one another excessively, and never imply asteroid particles are full-size bodies.
- [ ] Explore/True scale badges remain visible and truthful at every breakpoint.
- [ ] Reduced-motion mode starts paused and removes fly-to easing without disabling manual time scrubbing or camera control.

### Performance / resilience checks

- [ ] Sustained overview and Moon-detail frame time meets the 60 FPS desktop / 30 FPS mobile target on representative hardware.
- [ ] Asteroid count and render scale degrade predictably on slower devices; text/UI remain sharp.
- [ ] Performance timeline shows no unbounded per-frame allocations, DOM-node growth, orbit-buffer rebuilds, or label layout thrashing.
- [ ] Repeated focus/reset/scale-mode changes do not leak buffers, event listeners, timers, or animation loops.
- [ ] Forced WebGL2 failure and forced shader failure show the same coherent error path.
- [ ] WebGL context loss/restore does not leave duplicate RAF loops or stale GPU handles.

## Scope and delivery order

### P0 — complete requested experience

Sun, eight planets, representative major moons, radius-accurate body scale, Explore/True scale disclosure, Keplerian motion, play/pause + date slider, orbit/pan/zoom/focus camera, basic procedural materials, Sun lighting, orbit paths, asteroid belt, major asteroids, representative spacecraft markers, Moon landing sites, selection/details, responsive layout, keyboard/touch access, and guarded WebGL startup.

### P1 — “ultra” polish after P0 is verified

Multi-LOD body shaders, atmospheres/cloud layers, higher-quality gas giant bands, rings, adaptive resolution, label collision handling, context restoration, expanded landing-site set, camera transition polish, and restrained background star variation.

### Explicit cuts unless P0/P1 are stable

Live ephemeris/TLE downloads, photoreal texture packs, eclipse shadow volumes, all known moons/asteroids/satellites, relativistic/n-body integration, VR, post-process bloom, audio, and a second full renderer. These broaden data, network, licensing, or QA scope without improving the requested core interaction as much as correctness and responsiveness do.

## Think out of the box

- `Hypothesis`: Add an optional **scale lens** around the selection: the world remains in True scale, while a circular second-camera inset magnifies only the selected object's angular neighborhood. It would make physically tiny planets discoverable without inflating their geometry or losing orbital context. This is more honest than a hidden size exaggeration, but it requires a second render pass, careful input mapping, and accessibility explanation, so it belongs after the primary experience is stable.

## Verification performed

- Read `AGENTS.md`, `MEMORY.md`, `memory/README.md`, `optimize.md`, the recent raw-WebGL simulation memory, and the relevant visualization workflow instructions.
- Inspected repository file inventory and representative Canvas 2D, Three.js, and raw-WebGL2 implementations (`galaxy.html`, `lunarlander3d.html`, and `waves-openai-5.6-sol-xhigh.html`).
- Compared five architecture paths against correctness, simplicity, maintainability, performance, security/offline behavior, implementation effort, risk, and future flexibility.
- No runtime tests were applicable because this agent intentionally did not implement or edit the product file.

## Confidence and caveats

- Confidence: **high** that raw WebGL2, camera-relative transforms, hierarchical Keplerian data, and explicit scale modes are the best fit for the request and repository.
- `Open question`: The exact celestial-body/moon/site roster should be bounded by implementation and label density; a data-focused review should confirm values and coordinate conventions before they are frozen into the product file.
- `Open question`: If the user requires current real-time artificial-satellite positions rather than representative moving satellites, the offline/no-network contract conflicts with that requirement. Embedded epoch data becomes stale; live TLE retrieval would require explicit network and source decisions.
- `Open question`: Photoreal surface maps would materially improve geographic recognition but increase the single-file payload and introduce sourcing/licensing work. Procedural styling is the safer first implementation because only physical sizes, not photoreal cartography, were explicitly required.
