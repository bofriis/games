# Repository scan: aquarium/WebGL

## Scope
- Read-only inspection for repository structure, standalone aquarium/3D examples, naming patterns, and relevant project memory.

## Confirmed findings
- The repository uses standalone root-level HTML files without a package manifest or build pipeline.
- There are 46 root-level HTML files, including 16 aquarium variants.
- `aquarium-openai-5.6sol-ultra.html` did not exist at scan time.
- `aquarium-openai-5.5-low.html`, `aquarium3d.html`, and `aquarium-openai-5.4-mini-low.html` are the strongest relevant Three.js references for swimming, feeding, eating, responsive rendering, and interaction.
- Standalone Three.js pages using `OrbitControls` should use a pinned import map; project history records an unresolved bare `three` specifier as the cause of a prior blank page.
- `aquarium-openai-5.4-mini-low-optimized.html` contains leaked transcript/placeholder content and is not a sound implementation reference.
- `aquarium.html` and `aquarium-spark-medium.html` are byte-identical.

## Files inspected
- `AGENTS.md`
- `MEMORY.md`
- `memory/README.md`
- `memory/2026-06-13.md`
- `memory/2026-06-17.md`
- `optimize.md`
- `aquarium-openai-5.5-low.html`
- `aquarium-openai-5.4-mini-low.html`
- `aquarium-openai-5.4-mini-low-optimized.html`
- `aquarium3d.html`
- Aquarium filename, size, line-count, hash, title, import, and behavior matches across root-level variants.

## Outcome
- No game/source files or consolidated memory files were changed during the scan.
- This run log is the only file added.
