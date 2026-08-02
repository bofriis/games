# WebGL fallback diagnosis

## Scope
- Read-only diagnosis of why `aquarium-openai-5.6sol-ultra.html` displayed its WebGL 2 fallback when opened through `file://`.
- The HTML was not edited by this agent. The shared file changed concurrently while this review ran; final observations below refer to the updated 99,428-byte version seen at 08:24:59.

## Findings
- `Confirmed`: In the original version, the fallback overlay could only be shown when `canvas.getContext("webgl2", ...)` returned `null`, or when shader compilation/program linking threw. CSP, a later JavaScript exception, and `file://` resource loading cannot explain that specific overlay because the page has no external runtime dependencies and those paths do not show it.
- `Confirmed`: The inline JavaScript passed `node --check`. Static shader review found matching WebGL 2 / GLSL ES 3.00 interfaces and no clear syntax error: `#version 300 es`, layout-qualified vertex inputs, matching `out`/`in` varyings, explicit fragment output, and declared fragment float precision are internally consistent.
- `Hypothesis`: Most likely cause is browser/environment failure to create or retain a WebGL 2 drawing buffer: WebGL disabled or GPU-blocklisted, hardware acceleration unavailable, GPU process/context exhaustion, or a WebKit context-loss regression. The requested `antialias: true` drawing buffer is an additional compatibility/resource pressure point. `powerPreference: "high-performance"` is only a hint and is less likely to be the direct cause.
- `Hypothesis`: Shader/compiler failure is second-ranked. The shader is statically valid, so this would more likely be a browser/driver/compiler defect or an immediately lost context than an obvious source error.
- `Confirmed`: `file://` itself is not a likely cause. The implementation does not fetch modules, scripts, textures, fonts, or other origin-sensitive resources.
- `Confirmed`: The screenshot alone cannot distinguish context creation failure from shader/link failure because the same overlay covered both. In the original implementation, `#gl.style.display === "none"` identified the shader/link catch; an unchanged inline display identified a null context.

## Updated-file review
- `Confirmed`: The updated file now catches context-creation exceptions and starts a Canvas 2D software-rendered 3D aquarium when WebGL 2 creation or shader/program startup fails.
- `Confirmed`: The updated application JavaScript still passes `node --check`; static ID checks found 15 IDs, no duplicates, and no missing `getElementById` targets.
- `Medium`: There is still no `webglcontextlost` handling. A context lost after successful initialization can leave the WebGL canvas frozen/blank instead of switching to the software renderer. Adding this safely requires a one-shot renderer guard plus cancellation/teardown so WebGL and software animation loops and shared control handlers cannot both remain active.
- `Low`: The code does not listen for `webglcontextcreationerror`, so it cannot expose the browser-provided `statusMessage`; this limits root-cause diagnostics but does not block the new software fallback.

## Minimal remediation options
1. Current practical fix: retain the Canvas 2D software renderer for environments with no usable WebGL 2.
2. Conservative WebGL retry: before falling back, retry WebGL 2 with `antialias: false` and default power preference. This may help allocation/multisampling failures but cannot fix a browser where WebGL is disabled.
3. Scalable compatibility path: add a real WebGL 1 renderer using GLSL ES 1.00 plus explicit attribute bindings and either `OES_vertex_array_object` or per-draw buffer binding.
4. Diagnostic hardening: record `webglcontextcreationerror.statusMessage` and preserve distinct context-versus-shader failure details.

## Checks
- Application JavaScript extraction piped to `node --check`: pass.
- Duplicate IDs and `getElementById` targets: pass.
- Shader interface and fallback-branch static inspection: pass; no shader compiler executable was available locally.
- Browser verification was not completed: the in-app browser control surface was unavailable, and standalone browser processes did not yield a reliable result in this session.
