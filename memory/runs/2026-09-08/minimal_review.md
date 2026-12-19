# Gemma 4 E4B minimal startup review

- `Confirmed`: Read-only application review of `aquarium-gemma-4-e4b.html`; no application files changed by this agent.
- `Confirmed`: The page loads Three.js r128, then constructs `THREE.CapsuleGeometry` during `init()`. Upstream r128 geometry exports omit this constructor, while r139 and r142 export it.
- `Hypothesis`: The smallest startup repair is updating the existing CDN pin to an available classic Three.js build that includes CapsuleGeometry; coordinator must verify the chosen CDN artifact and browser startup.
- `Confirmed`: Unrelated existing issues include unused `velocity.x` deriving from undefined `fish.z`, initially offset positions, and no user feeding interaction; these do not justify expanding a minimal startup repair.
- `Confirmed`: Shell CDN download check failed because the sandbox could not resolve `cdnjs.cloudflare.com`; no CDN runtime verification was completed by this agent.
- Sources: https://raw.githubusercontent.com/mrdoob/three.js/r128/src/geometries/Geometries.js and https://raw.githubusercontent.com/mrdoob/three.js/r139/src/geometries/Geometries.js .
