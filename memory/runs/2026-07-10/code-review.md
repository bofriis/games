# Aquarium code review

- `Confirmed`: Inline JavaScript parses successfully with `node --check` after extracting the executable script.
- `Confirmed`: Perspective, look-at, matrix multiplication, basis construction, inverse-scale normal matrix, mesh index sizes, and shader interface/layout are internally consistent on static inspection.
- `Confirmed`: Reversed-edge GLSL `smoothstep` in depth fog was corrected to `1.0 - smoothstep(-4.8, -1.0, vWorld.z)` during review.
- `Confirmed`: Expired food now sets `eaten = true` before removal, invalidating retained fish targets on the following update.
- `Confirmed`: Global keyboard shortcuts now ignore interactive/editable targets, preserving Space activation of buttons.
- `Confirmed`: Bubble transparency sorting now uses camera-distance order rather than raw world Z.
- `Open question`: The remaining transparent classes (food halos, particles, ripples, rays, glass, water) still render in fixed class order rather than a unified back-to-front order, so intersections can composite incorrectly.
- `Confirmed`: The focusable canvas suppresses its native focus outline without a replacement.
- `Confirmed`: `updateStats()` is still called every animation update and writes three DOM values (plus allocates a filtered food array) even when counts do not change; baseline rendering also issues roughly 330 draw calls per frame before food/particles.
- `Confirmed`: Food admission checks `foods.length > 44` before adding a batch, so a batch can push the list above the apparent 44-item capacity.
- Browser runtime automation was unavailable in this agent session; review was static plus JavaScript syntax validation.
