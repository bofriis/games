# Aquarium implementation design options

- `Confirmed`: Scope was a read-only architecture comparison for a dependency-free, single-file HTML aquarium with swimming and eating fish in 3D.
- `Confirmed`: Four approaches were evaluated:
  1. CSS 3D DOM shapes: lowest effort and risk, but limited realism and scaling.
  2. Canvas 2D with projected 3D simulation: strong visual quality, performance, and maintainability, but only an illusion of rendered 3D geometry.
  3. Raw WebGL procedural meshes: literal 3D, high visual/performance potential, and strong flexibility, with moderate implementation and transparency/shader risk.
  4. WebGL SDF raymarching: potentially exceptional stylized visuals, but highest complexity, mobile performance risk, and lowest maintainability.
- `Confirmed`: Recommended approach 3: a compact WebGL2 renderer with procedural shared meshes, CPU steering/eating simulation, simple lighting and fog, capped pixel ratio/counts, and separate opaque/transparent passes.
- `Confirmed`: Recommended interaction and art direction: cinematic front-facing teal aquarium; click/tap or Space drops food; restrained pointer camera parallax; jewel-colored fish, sand, plants, bubbles, and subtle caustics; minimal accessible HUD.
- `Confirmed`: Key mitigations are stable food targeting, inset tank bounds, capped entities, glass rendered mainly as edges/highlights, reduced-motion support, and pausing on hidden tabs.
- `Confirmed`: No implementation or project source files were edited during the design task. This run log is the only created artifact.

