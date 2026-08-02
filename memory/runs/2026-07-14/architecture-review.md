# Architecture review: `doom-openai-5.6-sol-ultra.html`

## Scope

- `Confirmed`: Read-only architecture analysis for a high-fidelity, Doom-style browser FPS saved as one root-level standalone HTML file. No game/source file was edited.
- `Confirmed`: The target must preserve the repository contract: open directly from `file://`, no build pipeline, no backend, and no newly installed dependency.
- `Confirmed`: This run log is the only artifact created by this agent.

## Repository evidence

- `Confirmed`: The repository currently has 48 root-level HTML games/variants. Markup, CSS, JavaScript, UI, and usually audio are kept in one file.
- `Confirmed`: 27 files use Canvas 2D, 22 use an external script or ES module, and `aquarium-openai-5.6sol-ultra.html` is the sole raw-WebGL2 example.
- `Confirmed`: The mature Canvas games use a small logical render surface, `requestAnimationFrame`, WebAudio synthesis, guarded `localStorage`, responsive scaling, explicit menu/play/pause/game-over state, and keyboard/touch input.
- `Confirmed`: The mature 3D pages generate geometry/materials at runtime. Several use pinned Three.js URLs; project memory records that stale CDN paths and unresolved module imports have caused blank standalone pages.
- `Confirmed`: `aquarium-openai-5.6sol-ultra.html` demonstrates the best dependency-free 3D pattern: inline GLSL, procedural shared meshes, CPU simulation, capped device-pixel ratio, WebAudio, reduced-motion handling, visibility pause, a second Canvas 2D renderer, and guarded WebGL2 startup.
- `Confirmed`: Project memory warns that Canvas 2D cannot be acquired from a canvas already locked to WebGL. A fallback must use a separate canvas or initialize on a detached canvas.
- `Confirmed`: No existing game uses Pointer Lock, so first-person capture, escape/re-entry behavior, focus, and touch fallback need dedicated implementation and browser testing.

## Design assumptions

- `Assumption`: “As realistic as possible” means a convincing, polished recreation of the *feel and rendering grammar* of a classic 1990s 2.5D shooter, not a bit-identical port.
- `Assumption`: No original Doom IWAD data, maps, sprites, sounds, logos, or copied engine source should be used. Geometry, textures, sprites, names, and audio should be original and generated in-file.
- `Assumption`: One polished level, a complete play loop, responsive controls, several enemy/weapon archetypes, and stable performance are more valuable than a broad but unfinished campaign.

## Architecture options

Ratings are relative to this repository and task: `High` is favorable except for effort and risk, where `High` means costly/risky.

| Option | Core design | Correctness / Doom fit | Simplicity | Maintainability | Performance | Security / offline integrity | Effort | Risk | Future flexibility |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1. Canvas 2D grid DDA raycaster — conservative | Cast one ray per screen column through a tile grid; textured walls, flat floor/ceiling, depth-buffered billboard sprites | Medium: convincing FPS, but structurally closer to Wolfenstein; weak height changes, stairs, windows, and non-axis-aligned spaces | High | High | High at 320–480 logical columns | High: fully local, tiny attack surface | Low–medium | Low | Medium–low |
| 2. Canvas 2D portal/sector renderer — faithful software path | Doom-like sectors with floor/ceiling heights; recursively clip wall portals and draw floor/ceiling spans and sprites in software | Very high for classic 2.5D behavior | Low | Medium–low | Medium: per-pixel/span JavaScript is CPU-heavy at modern resolutions | High | Very high | High: clipping cracks, ordering, recursion, and garbage pressure | High inside classic 2.5D limits |
| 3. Raw WebGL2 sector-mesh renderer — scalable/practical | CPU sector map and gameplay; triangulated floors/ceilings/walls in static buffers; procedural texture atlas; billboard enemies/items; shader lighting/fog | High: preserves sectors, heights, doors, sprites, and classic scale while allowing polish | Medium–low | Medium–high if renderer/simulation/data are separated | Very high; GPU handles depth, interpolation, particles, and post-processing | High: inline shaders/assets, no CDN or package | High | Medium: shader/context compatibility and geometry seams | Very high |
| 4. Three.js via pinned CDN — rapid feature path | Build the same level and billboards with Three.js meshes, materials, lights, and raycasters | High visually; behavior still depends on custom gameplay code | Medium–high | High for scene code | High, with some object/draw-call overhead | Medium–low: network/CDN availability and supply-chain surface violate robust offline use | Medium | Medium–high: prior repo CDN/module failures; dependency approval required | High |
| 5. Fullscreen GPU raycaster/raymarcher — creative | A fragment shader traces a grid/SDF world; optional second billboard pass and post effects | Medium: spectacular surfaces, but doors, actors, map collision, and classic sector behavior diverge | Low | Low | High on capable desktop GPUs; unpredictable on mobile/integrated GPUs | High when inline | Very high | High: shader limits, debugging, GPU variance, simulation/render mismatch | Medium |

## Recommendation

Choose **option 3: raw WebGL2 sector meshes**, with a shared CPU gameplay model and a deliberately simpler Canvas 2D DDA fallback.

Why:

- It best satisfies the two competing goals: classic Doom-like sector/height/sprite behavior and “ultra” visual/gameplay polish.
- It follows the repository's strongest dependency-free 3D precedent and avoids the already-observed CDN/import-map failure class.
- GPU depth testing makes multi-height rooms, stairs, doors, props, enemies, particles, fog, muzzle flashes, and dense combat much safer than hand-written portal clipping.
- A common map/simulation preserves gameplay in fallback mode without duplicating AI, collision, weapons, scoring, or progression. The fallback can simplify visuals rather than duplicate the primary renderer exactly.
- It keeps future options open: additional maps, materials, enemy sprites, dynamic lights, lifts, post-processing, and a map editor-like data format can be added without replacing the core.

Do not choose Three.js unless the user explicitly approves an external dependency/network requirement. Do not make the Canvas fallback a second full portal engine; that would roughly double the highest-risk code.

## Recommended structure inside the single HTML

1. **Presentation shell**
   - Fullscreen `#gl` WebGL canvas, separate hidden `#soft` fallback canvas, and a small transparent Canvas 2D or DOM HUD layer.
   - Start/controls overlay required before Pointer Lock and WebAudio; pause/death/victory overlays; visible keyboard focus treatment.
   - Responsive CSS with `touch-action: none`, mobile controls, safe-area padding, and an explicit reduced-motion path.

2. **Single source of truth**
   - `LEVEL`: sectors/tiles, wall material IDs, floor and ceiling heights, light level, portals, doors, triggers, spawn points, pickups, and exit.
   - Runtime arrays for player, enemies, projectiles, pickups, particles, and dynamic doors. Use stable numeric IDs and object pools/typed arrays where counts become hot.
   - Seeded PRNG for reproducible texture generation, encounter placement, visual variation, and debugging.

3. **Simulation**
   - Fixed 60 Hz accumulator with clamped elapsed time; render independently with optional interpolation.
   - Swept-circle player/enemy collision against map walls and doors; tile/sector broad phase; explicit step-height and clearance rules.
   - Enemy finite-state machines: dormant/alert/chase/attack/pain/death, line-of-sight DDA, melee/hitscan/projectile attacks, cooldowns, and deterministic damage.
   - Weapon state machines: raise/idle/fire/recoil/reload or recover; ray/segment hit tests use the same CPU world as AI and collision.
   - Complete states: title, playing, paused, dead, level-complete, restart; auto-pause on blur/hidden tab.

4. **Primary renderer**
   - Generate a single seeded texture atlas at startup on an offscreen Canvas 2D: metal, stone, tech panels, warning stripes, floor, ceiling, decals, pickups, muzzle frames, and original enemy frames.
   - Build static indexed geometry for sector floors, ceilings, and wall spans. Keep doors/lifts in small dynamic buffers; rebuild only affected geometry.
   - One opaque textured pass with depth test/culling, then alpha-tested billboards, particles/decals, and the first-person weapon/HUD. Prefer alpha test over broad transparency sorting.
   - Inline GLSL with texture atlas coordinates, sector light level, distance fog, subtle normal-like procedural detail, damage tint, muzzle illumination, and palette/color grading. Avoid expensive real-time shadows.
   - Render at a capped internal resolution/pixel budget and upscale. `antialias: false` is both cheaper and more authentic; provide quality scaling rather than blindly using full device DPR.

5. **Fallback renderer**
   - Activate only if WebGL2 context/shader/buffer startup fails or context loss occurs; use the separate `#soft` canvas.
   - Draw textured wall columns with DDA, flat/gradient floor and ceiling, z-buffered billboards, weapon, and HUD. Preserve movement, combat, doors, enemies, pickups, death, and victory even if multi-height visuals are simplified.
   - Use a lower logical resolution and 30–60 FPS adaptive cadence. Cache resize state and avoid per-column/per-frame allocations.

6. **Input and audio**
   - Click/tap start: focus canvas, resume WebAudio, and request Pointer Lock. WASD/arrow movement, mouse/keyboard turn, primary fire, Space/E use, Shift sprint, 1–3 weapons, P/Escape pause, M mute.
   - Handle pointer-lock denial and loss as normal states; never leave the game running uncontrollably. Provide drag-to-look and on-screen movement/fire/use controls for touch.
   - Synthesize original weapon, enemy, pickup, door, hurt, and ambient sounds with WebAudio oscillators/noise/envelopes only after user activation.

## Performance and reliability boundaries

- Cap delta time, internal pixel count, enemies, projectiles, decals, lights, and particles.
- Preallocate hot arrays, reuse vectors/temporary objects, batch by texture/material, keep level geometry static, and avoid per-frame DOM writes except changed HUD values.
- Cull by frustum/sector adjacency and distance. Prefer a small number of shader programs and texture-atlas state changes.
- Guard context creation and all startup stages, not only shader compilation. Register `webglcontextlost`; stop the WebGL RAF/listeners before switching renderer so two loops cannot coexist.
- Never call `getContext("2d")` on the WebGL canvas; use the dedicated fallback canvas.
- Test `file://` startup, first click/Pointer Lock, lock loss, keyboard focus, resize/high-DPR, reduced motion, muted audio, hidden-tab resume, death/restart, exit completion, and forced no-WebGL mode.

## Security and legal boundaries

- Keep all runtime code, shaders, generated textures, and audio local; no network fetches, dynamic script insertion, `eval`, or user-supplied WAD/map parsing.
- Treat stored settings/high score as untrusted: parse, bound, and wrap `localStorage` access in `try/catch`; write UI with `textContent`, not HTML strings.
- Pointer Lock and audio must only be requested from a user gesture. Release/pause safely on Escape, blur, or visibility loss.
- Use original visual/audio content and an original level. A Doom-inspired aesthetic is sufficient; copied Doom assets/data are unnecessary and introduce copyright/distribution risk.

## Scope control for a first complete build

- One 5–8 minute looping level with three height tiers, stairs, two keyed doors, one lift/secret, an exit, and multiple combat arenas.
- Three original enemy archetypes, three weapons, health/armor/ammo, pickups, one key, projectiles, explosive barrels, and a clear win/death/restart loop.
- Prioritize controls, collision, combat feedback, enemy readability, map flow, stable frame time, and reliable restart before adding more content or elaborate post effects.

## Think out of the box

- `Hypothesis`: Generate enemies as tiny low-poly procedural models, render 8 viewing angles and several animation poses into an offscreen atlas once at startup, then use those frames as billboards. This can produce original, coherent sprite art with classic multi-angle behavior while keeping all assets inside the HTML. It is optional polish after the core loop is stable because startup atlas rendering and pose design add risk.

## Verification performed

- Inspected `AGENTS.md`, `MEMORY.md`, `memory/README.md`, `optimize.md`, relevant dated/run memory, root HTML inventory, representative Canvas games, Three.js games, and the raw-WebGL2/fallback aquarium.
- Searched all root HTML files for Canvas/WebGL contexts, external scripts/modules, animation/audio/storage patterns, visibility/blur handling, and Pointer Lock usage.
- No runtime/game tests were applicable because this task intentionally made no game implementation changes.

## Confidence and caveats

- Confidence: **high** that raw WebGL2 plus a shared-simulation Canvas fallback is the best architectural fit for fidelity, offline robustness, performance, and repository conventions.
- `Open question`: Actual visual/performance quality depends on implementation scope and browser QA, especially Pointer Lock behavior and WebGL context-loss handoff, neither of which has an existing repository reference.
- `Open question`: “Realistic” could instead mean strict 1993 software-renderer authenticity. If exact rendering quirks matter more than smooth performance and visual polish, option 2 becomes the technically truest choice despite substantially higher implementation risk.
