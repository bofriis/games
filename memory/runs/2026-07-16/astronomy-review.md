# Astronomy/data review — `space-openai-5.6-sol-ultra.html`

Date: 2026-07-16  
Scope: read-only review of astronomical/data correctness and visualization honesty. The product HTML was not edited.  
Reviewed snapshot: SHA-256 `3ffc6eb5c96f5ea7011fe4aabbc4e94edfbc66f2680d1783eb70c9f11aadabf5` (2,520 lines at review time).

## Outcome

`Confirmed`: The implementation gets the central scale architecture right: every natural body uses one linear `radiusKm -> renderRadius` conversion, true-scale natural and artificial orbit radii use that same kilometre conversion, child centres are translated from their parents, and lunar landing coordinates use the intended east-positive convention and follow the Moon model.

`Confirmed`: The current build should not yet be described as astronomically faithful in its orbit orientation. Natural-moon and spacecraft inclinations are applied in the wrong reference frame, Moon orbital angles are synthetic, ring bounds are ignored by the renderer, and the synchronous Moon transform only faces Earth in the XZ projection. There is also a handedness/spin-sign inconsistency in the shared orbit/body transforms.

## Actionable findings

### High — Natural-moon elements mix reference frames and use invented epoch angles

Evidence:

- The moon table supplies small inclinations such as Titan `0.33 deg` and the Uranian major moons `0.04–4.34 deg` at lines 902–923. Those values describe motion relative to a planet-equatorial or local Laplace plane, not one universal heliocentric ecliptic plane.
- Every moon is nevertheless passed straight through the global `rotateOrbit(...)` transform at lines 1518–1525 and then merely translated by the parent position at lines 1537–1542. The parent axial/equatorial orientation is never composed into the moon orbit.
- Lines 924–927 synthesize every moon's node, argument of periapsis, and mean anomaly from its array index. For the Moon this produces `node=13 deg`, `argPeri=0 deg`, `M0=18 deg`. JPL's J2000 mean-ecliptic entry is approximately `node=125.08 deg`, `argPeri=318.15 deg`, `M=135.27 deg`.
- Visually, Saturn's rings are tilted with Saturn's body by `26.73 deg`, while Titan is put only `0.33 deg` from the global ecliptic. NASA notes that Titan revolves in Saturn's ring plane. The Uranian mismatch approaches the planet's `97.77 deg` tilt.
- The visible status says only “Approximate Kepler positions” at line 722. That is not enough to communicate invented moon phase/orbit orientation on a calendar-date timeline.

Impact:

- Saturnian and Uranian moon systems are visibly in the wrong planes.
- The Moon phase and the configurations of other moon systems do not correspond to the displayed date, even approximately at the epoch.
- Calendar scrubbing looks ephemeris-like while a substantial portion of the scene is schematic.

Action:

- Add an explicit reference-frame field per satellite element set (`ecliptic`, `parent-equator`, or `Laplace` plus its pole) and transform the local orbit into that frame before adding the parent position.
- Replace index-derived angles with sourced epoch elements. If that scope is too large, visibly label natural-moon phases and orientations as schematic and avoid implying that the calendar date predicts them.

### High — Artificial-satellite inclinations are not relative to their parent equators

Evidence:

- ISS, Hubble, GPS, GEO, and LRO data are at lines 930–935.
- Lines 1556–1561 apply each inclination directly in the global ecliptic frame. The parent body tilt/model is not involved.
- In standard spacecraft usage, Earth-orbit inclination is measured from Earth's equator. NASA describes zero inclination as an equatorial orbit. The `geo-demo` marker at `iDeg:0` is therefore rendered in the ecliptic, about `23.4 deg` away from Earth's equator.
- Although its period matches Earth's sidereal rotation, the GEO marker cannot remain above a fixed Earth longitude because its plane is not Earth-equatorial. LRO's nominal polar orbit has the same parent-frame problem at the Moon.

Impact:

- The object called “GEO reference” / “representative geostationary orbit” is not geostationary in the displayed geometry.
- ISS/Hubble/GPS ground-track geometry is materially wrong.

Action:

- Build artificial orbits in the parent-equatorial basis. For the GEO reference, use a circular equatorial orbit and tie orbital phase to Earth's sidereal spin so its sub-satellite longitude remains fixed.
- Keep the existing nominal/schematic disclosures, which are otherwise good, but do not use them to excuse a contradictory orbit plane.

### High — Ring data is declared but ignored; both rendered annuli start at the planet surface

Evidence:

- Saturn declares ring bounds `[1.15, 2.41]` and Uranus `[1.64, 2.0]` in body radii at lines 891–892.
- `createRing()` hard-codes every annulus from `1.00` to `2.42` body radii at lines 1340–1349.
- `drawRings()` only tests whether `body.ring` exists; it never passes either bound to the shader/model at lines 1848–1862.

Impact:

- Saturn's ring fills the physically empty region from `1.00–1.15 R`; Uranus fills `1.00–1.64 R` and extends to `2.42 R` instead of the declared `2.0 R`.
- The true-scale claim is false for the rendered ring dimensions, even though the planet meshes are correctly scaled.

Action:

- Generate a normalized annulus and apply per-body inner/outer radius uniforms, or build distinct meshes from `body.ring`. Keep the annulus in the body model so the ring and planet continue sharing one radius scale.

### High — Orbit coordinates and body spin do not share one right-handed north convention

Evidence:

- At zero inclination/node/periapsis, increasing anomaly in `rotateOrbit()` moves a body from `+X` toward `+Z` (lines 1509–1525), so `r x v` points toward `-Y`.
- Body latitude and axial tilt treat `+Y` as north (lines 1016–1022 and 1567–1570). J2000 ecliptic elements are right-handed; mapping standard `[X,Y,Z]` into a Y-up scene requires a sign change on one horizontal axis.
- Line 1552 additionally negates spin for every body whose tilt exceeds `90 deg`. A `177.36 deg` Venus or `97.77 deg` Uranus tilt already encodes a retrograde spin axis when the stored period is a positive magnitude; applying another sign reverses it again.

Impact:

- J2000 orbit longitudes are mirrored in the scene frame.
- Low-tilt planets rotate opposite their nominal prograde orbital sense; the tilt-based extra spin sign makes the rotation model internally inconsistent rather than resolving the convention.

Action:

- Choose and document one right-handed Y-up ecliptic mapping, for example standard ecliptic `[X, Z, -Y]`, then use it for orbit elements, axial poles, and surface longitude.
- With obliquities above `90 deg`, keep positive spin-period magnitudes and remove the extra tilt-based sign. Add a unit check using the sign of `dot(orbitAngularMomentum, spinAxis)` for Earth and Venus/Uranus.

### Medium — The Moon's synchronous model only faces Earth after projecting away orbital latitude

Evidence:

- Lines 1546–1549 compute the parent direction but derive only one yaw angle from its X and Z components.
- `composeModel()` receives Moon tilt `0` and cannot rotate the local prime-meridian axis toward a nonzero Y component (lines 924–927, 1016–1022, 1554).
- A numerical sweep of the implemented Moon orbit found a maximum angle of `5.1599 deg` between the Moon's local `0 N, 0 E` direction and the Earth direction, matching the stored orbital inclination.

Impact:

- The same general hemisphere faces Earth, but the prime meridian is not actually Earth-pointing through the orbit. Landing pins inherit this several-degree orientation error.

Action:

- Build a full orthonormal Moon orientation: local `+X` toward Earth, local `+Y` toward the chosen lunar pole projected perpendicular to that direction, and the third axis from their cross product. State explicitly if libration and the physical pole model remain omitted.

### Medium — True-scale asteroid and landing markers remain exaggerated without a complete visible disclosure

Evidence:

- Natural-body meshes remain honest, but the procedural belt is always drawn as pixel-sized points in true scale at lines 1420–1438 and 1815–1818.
- Lunar landing pins are also fixed-size point glyphs at lines 1776–1791.
- The true-scale text says only that “Locator labels remain enhanced” at lines 2266–2269. It does not identify asteroid-belt points or landing pins as annotations.

Impact:

- A viewer can reasonably interpret visible belt particles as scaled objects under “True scale 1:1”, even though kilometre-scale asteroids would be invisible in that view.

Action:

- Rename the toggle to “True relative scale” and add a concise visible legend: orbit strokes, labels, asteroid-belt points, spacecraft icons, and landing pins are visibility-enhanced annotations, not physical-size geometry.

### Low — Timeline exceeds the stated validity of the underlying short-range planet element set

Evidence:

- The UI spans 1900–2100 at lines 806–809 and constants 874–875.
- Planet positions use fixed J2000 elements plus a constant period at lines 884–899 and 1518–1525; secular element rates are omitted.
- JPL's corresponding approximate-position table is documented for 1800–2050 and calls for applying element rates.

Impact:

- The `2050–2100` segment is an undisclosed extrapolation and all dates omit secular changes. The global “Approximate” badge mitigates, but does not fully explain, this boundary.

Action:

- Either clamp the slider to the validated interval, implement the published rates/long-range terms, or state the supported vs extrapolated interval in the time-control help.

## Confirmed passes

- `Confirmed`: One natural-body radius scale is applied at lines 871 and 956–961. Numerical ratios are preserved: Moon/Earth `0.272704`, Jupiter/Earth `10.973302`, Sun/Earth `109.197784`.
- `Confirmed`: True scale uses `BODY_UNITS_PER_KM` for heliocentric semimajor axes, moon centre distances, and artificial parent-radius-plus-altitude distances at lines 1482–1497. Explore scale changes distances, not mesh radii.
- `Confirmed`: Parent translation is correct for the implemented one-level natural-moon hierarchy at lines 1532–1543; LRO is correctly translated from the Moon at lines 1556–1562.
- `Confirmed`: Individual Kepler ellipses preserve eccentricity under their per-orbit display scaling at lines 1518–1525.
- `Confirmed`: The landing coordinate function at lines 1567–1570 matches an east-positive, `+X` prime-meridian convention. Apollo 12/14 negative-west longitudes are equivalent to JPL's `336.57843/342.52864 deg E`; Apollo 11 is on the near side and Chang'e 4 on the far side under the local mapping.
- `Confirmed`: Landing positions are recomputed through `moon.model` at lines 1572–1577, so they translate and rotate with the Moon rather than drifting in world space.
- `Confirmed`: Artificial objects are generally disclosed well: the selector calls them schematic (line 1994), facts call the marker visibility-enhanced and altitude nominal (lines 1998–2007), and per-object notes distinguish nominal/reference orbits from live tracking (lines 930–935).

## Checks performed

- Static inspection of data tables, matrix composition, Kepler solver, orbit construction, hierarchy updates, ring mesh/draw path, marker uploads, detail disclosures, and scale toggle.
- Numerical spot checks for natural-body radius ratios, Earth-orbit true-scale conversion, ring-bound differences, and Moon-to-Earth lock angle across one full orbit.
- Cross-checks against:
  - JPL Planetary Satellite Mean Elements: `https://ssd.jpl.nasa.gov/sats/elem/`
  - JPL Approximate Positions of the Planets: `https://ssd.jpl.nasa.gov/planets/approx_pos.html`
  - JPL Lunar Constants and Models Document: `https://ssd.jpl.nasa.gov/doc/lunar_cmd_2005_jpl_d32296.pdf`
  - NASA Basics of Space Flight, planetary orbits: `https://science.nasa.gov/learn/basics-of-space-flight/chapter5-1/`
  - NASA Moon orbit/rotation: `https://moon.nasa.gov/resources/429/the-moons-orbit-and-rotation/`
  - NASA Saturn ring-plane crossing: `https://science.nasa.gov/missions/hubble/hubble-views-saturn-ring-plane-crossing/`

No browser/render verification was performed in this run; this review is limited to data and transform logic.

Confidence: **high** for the scale, hierarchy, ring, reference-frame, synthetic-element, GEO, landing-coordinate, and synchronous-orientation conclusions; **medium-high** for the user-visible severity of the shared handedness issue because the scene has no external ecliptic grid, even though the math is internally inconsistent.

## Think out of the box

Add a small “reference-frame inspector” available in debug/info mode: show the selected body's north pole, orbit angular-momentum vector, prime meridian, parent-equator plane, and the source/epoch/frame of its elements. It would make future sign, frame, tidal-lock, and ring-plane regressions immediately visible without turning the normal experience into an engineering UI.

## Follow-up re-audit after fixes

Reviewed snapshot: SHA-256 `3453a387c3c1dd44868aee261be2a6f3d294c07bc588526dfde28b9de812eb12` (2,685 lines).

Resolution status:

- `Confirmed resolved`: Ring vertices are normalized, `uInnerRadius/uOuterRadius` receive each body's declared bounds, and lighting uses the transformed ring normal (lines 1265–1302, 1393–1420, 1987–2003).
- `Confirmed resolved`: The extra `tiltDeg > 90` spin reversal is gone; positive period magnitudes now leave Venus/Uranus retrograde sense encoded by their tilted axes (lines 1621–1625).
- `Confirmed resolved`: Artificial-satellite paths are transformed into the parent-equatorial basis, and GEO's period/phase now stays locked to the identically rotating Earth basis (lines 1576–1599, 1643–1650, 1789–1800).
- `Confirmed resolved`: `composeSynchronousModel()` maps local `+X` to the full 3D parent direction, eliminating the previous `5.16 deg` XZ-only facing error (lines 1046–1069, 1633–1641).
- `Confirmed resolved`: True-scale text explicitly discloses enhanced locator labels, belt points, spacecraft, and landing pins; Explore text calls markers/pins annotations (lines 2416–2428).
- `Partially resolved`: The Moon now stores JPL's J2000 `node=125.08 deg`, `argPeri=318.15 deg`, and `M=135.27 deg` (lines 943–948), but the element frame is applied incorrectly, as described below.

Remaining material defects:

1. `High`: The right-handed conversion negates the perifocal `z` before applying argument of periapsis and ascending node (line 1607). That reverses more than the final scene-axis mapping: it changes the meanings of `i`, `omega`, and `Omega`. Against the standard J2000 transform mapped to Y-up `[X, Z, -Y]`, numerical J2000 direction errors are approximately Mercury `153.7 deg`, Venus `96.8 deg`, Earth `154.1 deg`, and Mars `47.9 deg`. Keep the perifocal ordinate positive, apply the standard rotations, then negate only the final standard-ecliptic Y component when assigning world Z; make the same convention change for asteroid and spacecraft calls.

2. `High`: JPL's Moon values at lines 945–947 are explicitly ecliptic-frame elements, but line 1609 routes every `aKm` body through `orientToParentEquator()`. The displayed lunar orbit is therefore tilted by Earth's obliquity as well as its own inclination. A numerical plane-normal check gives about `19.43 deg` to the ecliptic instead of `5.16 deg`. Add an explicit per-body orbit-frame field: the Moon should bypass the Earth-equatorial transform, while the simplified close planetary moons can use `parent-equator`.

3. `Medium`: Exact near-side facing is fixed, but the Moon's local north axis is derived from Earth's spin axis at line 1640. That rolls lunar latitude/landing-site orientation toward Earth's `23.439 deg` pole rather than a lunar/ecliptic pole model. Use a lunar pole (or, for this educational simplification, ecliptic north projected perpendicular to the Earth direction) for the Moon; keep parent axes for close equatorial moons.

4. `Medium / honesty`: The other 20 moons still receive index-generated node/periapsis/epoch phase values at lines 945–947. Their parent-equatorial planes are now much more plausible, but their configurations do not correspond to the displayed date. Either source their epoch elements or change the visible status to distinguish approximate planet/Moon positions from schematic moon systems.

The original low-severity 2050–2100 extrapolation caveat also remains. Product HTML was not edited during this follow-up.

## Final numerical verification

Reviewed snapshot: SHA-256 `fed0cbd7a57695029c0eb715136f825e9e6044140e7eb5db96364922f99be7f0` (2,696 lines).

- `PASS`: All eight J2000 planet vectors match an independent standard-element transform mapped Y-up as `[Xstd, Zstd, -Ystd]`; maximum numerical angular difference was `0.00000121 deg`.
- `PASS`: The Moon's orbital plane is `5.160000000000033 deg` from ecliptic north (target `5.16 deg`).
- `PASS`: The Moon's local prime-meridian `+X` axis faces Earth through a 720-sample orbital sweep; maximum Float32 angular error was `0.00000242 deg`.
- `PASS`: Moon `orbitFrame:'ecliptic'`, positive perifocal sine inputs, final-axis handedness conversion, and orbit-normal synchronous north are all active in the current paths.

Final requested science-transform spot-check: **PASS**. Product HTML was not edited during verification.
