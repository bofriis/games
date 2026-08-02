# Solar-system data/spec run — science-data

Date: 2026-07-16

## Scope and status

- `Confirmed`: Product files were not edited.
- `Confirmed`: Values below are intended for an educational standalone visualization, not navigation or high-fidelity ephemeris work.
- `Confirmed`: Store physical values in km, AU, degrees, and Earth days. Apply display compression only at render time.
- `Confirmed`: Natural-body mesh radii should all use one linear scale; labels, glows, landing pins, asteroid points, and artificial-satellite icons may be screen-space markers and must not be presented as physical size.

## Recommended implementation constants

```js
const AU_KM = 149_597_870.7;
const EARTH_RADIUS_KM = 6_371.0084;
const BODY_UNITS_PER_KM = 0.46 / EARTH_RADIUS_KM;

// J2000 approximate elements. Angles use the J2000 ecliptic frame.
// M0 = mean anomaly at J2000; Ω = ascending node; ω = argument of perihelion.
const BODIES = [
  { id:'sun',     parent:null,  radiusKm:695_700, rotationDays:25.38,  tiltDeg:7.25 },
  { id:'mercury', parent:'sun', radiusKm:2_439.4, aAU:0.38709927, e:0.20563593, iDeg:7.004979,  nodeDeg:48.330766,  argPeriDeg:29.127030,  M0Deg:174.792527, periodDays:87.9691,  rotationDays:58.6462,  tiltDeg:0.034 },
  { id:'venus',   parent:'sun', radiusKm:6_051.8, aAU:0.72333566, e:0.00677672, iDeg:3.394676,  nodeDeg:76.679843,  argPeriDeg:54.922625,  M0Deg:50.376632,  periodDays:224.701,  rotationDays:243.018,  tiltDeg:177.36 },
  { id:'earth',   parent:'sun', radiusKm:6_371.0084,aAU:1.00000261,e:0.01671123, iDeg:-0.000015, nodeDeg:0,          argPeriDeg:102.937682, M0Deg:357.526890, periodDays:365.256,  rotationDays:0.997270, tiltDeg:23.439 },
  { id:'mars',    parent:'sun', radiusKm:3_389.5, aAU:1.52371034, e:0.09339410, iDeg:1.849691,  nodeDeg:49.559539,  argPeriDeg:286.496831, M0Deg:19.390198,  periodDays:686.980,  rotationDays:1.025957, tiltDeg:25.19 },
  { id:'jupiter', parent:'sun', radiusKm:69_911,  aAU:5.20288700, e:0.04838624, iDeg:1.304397,  nodeDeg:100.473909, argPeriDeg:274.254571, M0Deg:19.667961,  periodDays:4_332.59, rotationDays:0.41354,  tiltDeg:3.13 },
  { id:'saturn',  parent:'sun', radiusKm:58_232,  aAU:9.53667594, e:0.05386179, iDeg:2.485992,  nodeDeg:113.662424, argPeriDeg:338.936454, M0Deg:317.355366, periodDays:10_759.22,rotationDays:0.44401,  tiltDeg:26.73 },
  { id:'uranus',  parent:'sun', radiusKm:25_362,  aAU:19.18916464,e:0.04725744, iDeg:0.772638,  nodeDeg:74.016925,  argPeriDeg:96.937351,  M0Deg:142.283828, periodDays:30_688.5, rotationDays:0.71833,  tiltDeg:97.77 },
  { id:'neptune', parent:'sun', radiusKm:24_622,  aAU:30.06992276,e:0.00859048, iDeg:1.770043,  nodeDeg:131.784226, argPeriDeg:273.180536, M0Deg:259.915208, periodDays:60_182,   rotationDays:0.67125,  tiltDeg:28.32 }
];

// Deliberately selected major/educational moons, not every known satellite.
// Periods are positive magnitudes; inclinations above 90 degrees mark retrograde orbits.
const MOONS = [
  { id:'moon',      parent:'earth',   radiusKm:1_737.4, aKm:384_400,   e:0.0554, periodDays:27.3217,  iDeg:5.16, synchronous:true },
  { id:'phobos',    parent:'mars',    radiusKm:11.08,   aKm:9_375,     e:0.0151, periodDays:0.31891,  iDeg:1.1,  synchronous:true },
  { id:'deimos',    parent:'mars',    radiusKm:6.20,    aKm:23_457,    e:0.0002, periodDays:1.26244,  iDeg:1.8,  synchronous:true },
  { id:'io',        parent:'jupiter', radiusKm:1_821.49,aKm:421_800,   e:0.0041, periodDays:1.76914,  iDeg:0.04, synchronous:true },
  { id:'europa',    parent:'jupiter', radiusKm:1_560.80,aKm:671_100,   e:0.0094, periodDays:3.55118,  iDeg:0.47, synchronous:true },
  { id:'ganymede',  parent:'jupiter', radiusKm:2_631.20,aKm:1_070_400, e:0.0013, periodDays:7.15455,  iDeg:0.20, synchronous:true },
  { id:'callisto',  parent:'jupiter', radiusKm:2_410.30,aKm:1_882_700, e:0.0074, periodDays:16.6890,  iDeg:0.28, synchronous:true },
  { id:'mimas',     parent:'saturn',  radiusKm:198.20,  aKm:185_539,   e:0.0196, periodDays:0.94242,  iDeg:1.57, synchronous:true },
  { id:'enceladus', parent:'saturn',  radiusKm:252.10,  aKm:238_042,   e:0.0047, periodDays:1.37022,  iDeg:0.01, synchronous:true },
  { id:'tethys',    parent:'saturn',  radiusKm:531.10,  aKm:294_672,   e:0.0001, periodDays:1.88780,  iDeg:1.09, synchronous:true },
  { id:'dione',     parent:'saturn',  radiusKm:561.40,  aKm:377_415,   e:0.0022, periodDays:2.73692,  iDeg:0.03, synchronous:true },
  { id:'rhea',      parent:'saturn',  radiusKm:763.50,  aKm:527_068,   e:0.0010, periodDays:4.51821,  iDeg:0.35, synchronous:true },
  { id:'titan',     parent:'saturn',  radiusKm:2_574.76,aKm:1_221_870, e:0.0288, periodDays:15.9454,  iDeg:0.33, synchronous:true },
  { id:'iapetus',   parent:'saturn',  radiusKm:734.30,  aKm:3_560_820, e:0.0283, periodDays:79.3215,  iDeg:15.47,synchronous:true },
  { id:'miranda',   parent:'uranus',  radiusKm:235.80,  aKm:129_390,   e:0.0013, periodDays:1.41348,  iDeg:4.34, synchronous:true },
  { id:'ariel',     parent:'uranus',  radiusKm:578.90,  aKm:190_900,   e:0.0012, periodDays:2.52038,  iDeg:0.04, synchronous:true },
  { id:'umbriel',   parent:'uranus',  radiusKm:584.70,  aKm:266_000,   e:0.0039, periodDays:4.14418,  iDeg:0.13, synchronous:true },
  { id:'titania',   parent:'uranus',  radiusKm:788.90,  aKm:436_300,   e:0.0011, periodDays:8.70587,  iDeg:0.08, synchronous:true },
  { id:'oberon',    parent:'uranus',  radiusKm:761.40,  aKm:583_500,   e:0.0014, periodDays:13.4632,  iDeg:0.07, synchronous:true },
  { id:'proteus',   parent:'neptune', radiusKm:208.00,  aKm:117_646,   e:0.0005, periodDays:1.12232,  iDeg:0.08, synchronous:true },
  { id:'triton',    parent:'neptune', radiusKm:1_352.60,aKm:354_759,   e:0.0000, periodDays:5.87685,  iDeg:156.9,synchronous:true, retrograde:true }
];

const NAMED_ASTEROIDS = [
  { id:'ceres', radiusKm:469.7, aAU:2.7675, e:0.0758, iDeg:10.59, periodDays:1_682 },
  { id:'vesta', radiusKm:262.7, aAU:2.3613, e:0.0887, iDeg:7.14,  periodDays:1_325.8 },
  { id:'pallas',radiusKm:256,   aAU:2.772,  e:0.230,  iDeg:34.84, periodDays:1_686 },
  { id:'eros',  radiusKm:8.42,  aAU:1.458,  e:0.223,  iDeg:10.83, periodDays:643.2 },
  { id:'bennu', radiusKm:0.246, aAU:1.1264, e:0.2037, iDeg:6.03,  periodDays:436.65 }
];

// Nominal educational orbit markers, explicitly not live tracking.
const ARTIFICIAL_SATELLITES = [
  { id:'iss',     parent:'earth', altitudeKm:400,    periodDays:92.7/1440, iDeg:51.6, note:'nominal; orbit is reboosted' },
  { id:'hubble',  parent:'earth', altitudeKm:483,    periodDays:95/1440,   iDeg:28.5, note:'nominal; altitude decays' },
  { id:'gps-demo',parent:'earth', altitudeKm:20_200, periodDays:0.4986,    iDeg:55.0, note:'representative GPS satellite' },
  { id:'geo-demo',parent:'earth', altitudeKm:35_786, periodDays:0.99727,   iDeg:0.0,  note:'representative geostationary satellite' },
  { id:'lro',     parent:'moon',  altitudeKm:50,     periodDays:113/1440,  iDeg:90.0, note:'schematic polar lunar orbiter' }
];

const APOLLO_SITES = [
  { mission:'Apollo 11', place:'Mare Tranquillitatis', latDeg:  0.67408, lonDeg:  23.47297, year:1969 },
  { mission:'Apollo 12', place:'Oceanus Procellarum',  latDeg: -3.01239, lonDeg: -23.42157, year:1969 },
  { mission:'Apollo 14', place:'Fra Mauro',            latDeg: -3.64530, lonDeg: -17.47136, year:1971 },
  { mission:'Apollo 15', place:'Hadley-Apennine',      latDeg: 26.13222, lonDeg:   3.63386, year:1971 },
  { mission:'Apollo 16', place:'Descartes Highlands',  latDeg: -8.97301, lonDeg:  15.50019, year:1972 },
  { mission:'Apollo 17', place:'Taurus-Littrow',       latDeg: 20.19080, lonDeg:  30.77168, year:1972 }
];
```

## Display transform and motion

Recommended readable mode keeps all natural-body radii linear, including the Sun:

```js
const bodyRadius = km => km * BODY_UNITS_PER_KM;
const solarOrbitRadius = aAU => 58 + 35 * Math.log1p(aAU / 0.35);
const localMoonOrbitRadius = (parentRadiusKm, aKm) =>
  bodyRadius(parentRadiusKm) + 0.5 + 2.1 * Math.log(aKm / parentRadiusKm);
const artificialOrbitRadius = (parentRadiusKm, altitudeKm) =>
  bodyRadius(parentRadiusKm) + 0.25 + 0.55 * Math.log1p(altitudeKm / 100);
```

- Compute the physical Kepler position first. Multiply a heliocentric vector by `solarOrbitRadius(aAU) / aAU`; this preserves each orbit's eccentric shape while compressing interplanetary spacing.
- Do the equivalent for moon vectors using `localMoonOrbitRadius(...) / aKm`.
- Show moon systems only when their planet is selected/near enough; otherwise neighboring compressed systems overlap.
- Offer a clear `Readable distances` / `True distance scale` switch. In true scale, bodies become sub-pixel; retain labels/glows but do not inflate mesh geometry.
- Solve `M = E - e sin(E)` with 4–6 Newton iterations. Use `M = M0 + 360 * daysSinceJ2000 / periodDays`; standard inclinations above 90° already produce retrograde orbits. Likewise, axial tilts above 90° encode Venus/Uranus retrograde spin, so their local spin-period magnitudes remain positive.
- If the UI presents calendar dates, describe planet positions as approximate. The cited JPL element set is valid for 1800–2050; a generic elapsed-time slider can run farther if it is not labeled an ephemeris.
- Suggested speed slider: `-4..4`, with zero paused and `daysPerSecond = sign(v) * 0.365 * (10**abs(v) - 1)`. At integer steps this gives roughly 3.3, 36, 365, and 3,650 days/s in either direction, with continuous rates approaching zero near the center.

## Asteroid belt, lighting, and marker rules

- Generate 2,000–4,000 deterministic point markers with `aAU=2.15..3.30`, `e=0.02..0.18`, inclination mostly within ±12°, and `periodDays = 365.256 * aAU ** 1.5`. Use a seeded PRNG so reloads are stable.
- Render named asteroids with physical radius meshes plus screen-space selection halos. Render the bulk belt as point markers; it is not physically possible to see individual kilometer-scale bodies at this scene scale.
- Saturn's principal visible ring span can use 66,900–140,220 km from Saturn's center. Ring dimensions should share the same body-radius scale.
- Use one emissive Sun plus a Sun-centered point light for correct light direction. Render-space attenuation is not physical after distance compression: use no attenuation for readable mode, or a custom per-body factor based on stored physical distance (`1 / rAU**2`) if photometric falloff is desired. Keep fill/ambient very low (roughly 1–3% of key illumination) so night sides remain legible without looking self-lit.
- A Moon landing pin should be a short surface-normal line and screen-space icon. Its size is UI, not geography.

Latitude/longitude placement, with east-positive longitude and a chosen `+X` prime meridian:

```js
function latLonOnSphere(radius, latDeg, lonDeg) {
  const lat = latDeg * Math.PI / 180;
  const lon = lonDeg * Math.PI / 180;
  return {
    x: radius * Math.cos(lat) * Math.cos(lon),
    y: radius * Math.sin(lat),
    z: -radius * Math.cos(lat) * Math.sin(lon)
  };
}
```

All site markers must be children of the Moon's rotating body group. Keep the Moon synchronously rotating so its near side remains Earth-facing; verify longitude handedness visually before calling the locations correct.

## Sources and caveats

- Planet radii/rotation/orbital periods: JPL Solar System Dynamics, `https://ssd.jpl.nasa.gov/planets/phys_par.html`.
- J2000 planet elements and Kepler procedure: JPL SSD, `https://ssd.jpl.nasa.gov/planets/approx_pos.html` (1800–2050 table).
- Moon radii: JPL SSD satellite physical parameters, `https://ssd.jpl.nasa.gov/sats/phys_par/`.
- Moon orbit shape/orientation reference: JPL SSD mean satellite elements, `https://ssd.jpl.nasa.gov/sats/elem/`; JPL explicitly warns these are descriptive, not high-fidelity ephemerides.
- Apollo lunar-module coordinates: NASA/JPL Lunar Constants and Models Document, JPL D-32296, plus NASA USG Lunar Historic Sites Rev A.
- ISS values are nominal because altitude varies with drag and reboosts; NASA gives 51.6° and about 90–93 minutes. Hubble's NASA overview gives about 483 km and 95 minutes.
- `Hypothesis`: Named asteroid radius/orbit values are adequate at the precision visible in this experience; do not expose more significant figures than the source warrants.

## Recommended scope decision

Ship the eight planets, 21 selected natural moons, five named asteroids plus a procedural main belt, five schematic artificial satellites, and all six human Apollo landing sites. Add Pluto/Charon or a larger robotic-landing catalog only as optional layers; otherwise scope and label density grow faster than educational value.

## Think out of the box

Add an `honesty lens`: holding a key temporarily morphs readable compressed distances into true scale while body glows/labels remain visible. It teaches why every conventional solar-system poster uses multiple scales without sacrificing navigation.
