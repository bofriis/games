# Software fallback design

## Scope

- `Confirmed`: Read-only inspection of `aquarium-openai-5.6sol-ultra.html`; no aquarium source, consolidated memory, or index file was changed.

## Diagnosis

- `Confirmed`: Missing WebGL 2 returns before simulation state, controls, and animation initialization, so the current fallback is only a blocking message.
- `Confirmed`: Shader compile/link failure also hides the canvas and returns.
- `Confirmed`: Fish steering, food pursuit/eating, stats, controls, and audio are CPU-side and can be shared with a Canvas 2D renderer.

## Compared approaches

- Canvas 2D perspective primitives over the existing 3D world: best balance of behavior parity, polish, compatibility, and implementation risk.
- WebGL 1 shader port: smaller visual change, but does not help when WebGL is disabled or unavailable.
- Canvas software triangle rasterizer using existing meshes: most literal geometry, but substantially more code and CPU cost.
- DOM/CSS 3D layers: workable, but weaker depth handling and more layout complexity.

## Recommendation

- `Confirmed`: Keep one shared simulation and select only the renderer at startup.
- Try WebGL 2 on a detached clone of the visible canvas. Initialize shaders, uniforms, GL state, and every mesh inside the guarded startup path; replace the visible canvas only after complete success.
- If any WebGL startup stage fails, retain the untouched original canvas and acquire its 2D context. This avoids the browser rule that prevents changing an already context-locked WebGL canvas to Canvas 2D.
- Project existing world positions through the current orbit camera, depth-sort grouped primitives back-to-front, and draw the tank, fish, plants, rocks, food, bubbles, ripples, particles, glass, and frame with Canvas 2D gradients and shapes.
- Preserve all existing simulation, interaction, telemetry, pause, audio, keyboard, and feeding code. Show the blocking fallback only if both WebGL 2 and Canvas 2D fail.

## Key pitfalls

- Do not request Canvas 2D on the same canvas after a WebGL context has succeeded.
- Include mesh/buffer creation in the guarded WebGL startup path, not only shader compilation.
- Restore Canvas transform and drawing state after backing-size changes; use `setTransform` to avoid cumulative DPR scaling.
- Sort transparent/grouped objects by camera depth and guard behind-camera or near-zero projections.
- Reuse the active canvas reference before binding pointer listeners; runtime context-loss switching would additionally require named/rebindable handlers.
- Keep the existing fallback overlay hidden in software-renderer mode because its higher z-index covers the scene and controls.

## Outcome

- `Confirmed`: No product source was edited and no runtime tests were performed during this design-only task.
