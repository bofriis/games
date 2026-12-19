# Fast pulsar / Earth contact failure: independent audit

Status: Confirmed numerical/model defect. Read-only production audit; coordinator owns implementation. No main HTML or shared source was modified.

## Root cause

`debrisResolveContact` suppresses rocky fragments when either body is compact, but its fallback still assigns `cbrt(Ra^3 + Rb^3)` to the surviving compact object. This keeps uncompressed rocky volume. A 10 km, 1.4-solar-mass pulsar therefore becomes a 6371.008408 km sphere when it consumes Earth. The existing formal uniform-sphere self-binding bookkeeping interprets this as almost completely unbinding the pulsar and charges an enormous positive placement cost. The energy guard correctly rejects that particular invalid construction.

Bounded focused two-body reproduction uses Earth mass 5.9722e24 kg and its catalog radius, a 1.4-solar-mass pulsar, nominal v-infinity 200 km/s and corresponding Newtonian contact speed 7633.897 km/s. Existing coalescence work is **3.0986243e46 J** versus **1.7401874e38 J** reduced-mass kinetic energy. The same defect reproduces for magnetar, white dwarf and stellar-black-hole contacts. This does not require a slow all-catalog scenario to demonstrate.

## Minimal defensible continuation

Treat the compact remnant as a deliberately unresolved absorber for this small mass addition, preserving its compact radius instead of adding uncompressed rocky volume. Earth/pulsar mass ratio is only **2.145296e-6**, so an unchanged catalog radius is a stated local approximation. Retain the existing exact pair mass sum, pair center of mass, linear momentum and unresolved angular-momentum ledger. Do not introduce rocky pieces or an Earth-sized compact remnant.

Precise narrow candidate: replace only the coalescence fallback's `radiusKm:combinedRadius` with the selected compact survivor's radius when `survivor.kind === 'compact'`. Noncompact volume handling is unchanged. Generalize only with an explicit policy: a Schwarzschild black-hole horizon scales with mass, while a neutron-star/white-dwarf radius needs a material equation of state. Comparable-mass compact collisions and accretion-induced collapse are outside this approximation. A universal fixed radius must not be presented as a physical compact-merger prediction.

The formal Newtonian self-binding update for fixed compact radius must use a cancellation-resistant difference when incoming mass is tiny. With compact mass Mc, radius Rc and other mass m/radius Rother:

`deltaSelfJ = -0.6 * G_KM * 1e6 * ((2*Mc*m + m*m)/Rc - m*m/Rother)`.

Then add the existing internal-pair and external-potential changes. Subtracting two total ~3e46 J binding values loses tiny accretion increments: a Halley-like 2.2e14 kg input can lose the entire increment under ordinary floating subtraction. For Earth mass, the straightforward subtraction is already within ~1e-8 relative of the stable formula in the prototype.

Do not suppress the energy guard or clamp a large negative dissipated-energy value. Do not reinterpret formal compact binding release as emitted light, temperature or real accretion efficiency. The current pulsar compactness 2GM/(Rc²) is about **0.413**, so Newtonian compact interior physics is outside validity even though Earth-surface contact speed is subrelativistic. Tide-driven planetary disruption before the nominal spherical contact, an accretion disk, magnetism, radiation, mass-energy losses and final EOS remain unresolved. Continuing far-field Newtonian gravity with a compact sink is a transparent approximation, not a relativistic hydrodynamic outcome.

## Bounded executable evidence

Added `output/playwright/space-astra-compact-contact-audit.js`, a diagnostic audit of the pre-fix source plus a VM-only one-line fixed-radius prototype. It does **not** modify production source. This file deliberately reproduces the existing defect; its old-defect assertion will need retirement/adaptation after the coordinator fixes production.

Executed `node output/playwright/space-astra-compact-contact-audit.js`: **40 assertions passed**. Covers pulsar/magnetar/white dwarf/black hole, reproduction of original energy failure, compact-radius retention, no rocky fragments, all mass retained, linear momentum and CM, finite positive formal unresolved energy, analytic local-energy comparison, and translation/velocity-boost invariance. Runtime was under one second; no browser or large integration ran.

VM prototype for pulsar/Earth leaves radius at 10 km and records ~1.3315861e41 J unresolved formal Newtonian energy. That number is a bookkeeping result under the chosen model, **not** a validated astrophysical emission prediction.

## Primary scientific context

- [NASA NICER, neutron-star interiors and equation of state](https://heasarc.gsfc.nasa.gov/docs/nicer/science_nuggets/20240829.html): physical mass-radius relationships depend on dense-matter EOS; motivates explicitly labeling retained radius as an approximation.
- [NASA NICER, matter in/matter out](https://heasarc.gsfc.nasa.gov/docs/nicer/science_nuggets/20231005.html): compact accretion couples matter, radiation, magnetic surfaces/event horizons and jets; a mechanical sink does not predict those phenomena.
- [NASA Imagine the Universe, black-hole radius](https://imagine.gsfc.nasa.gov/science/objects/black_holes2.html): Schwarzschild radius is 2GM/c² and scales linearly with mass; a black-hole horizon is not an ordinary material sphere.

Confidence in the identified root cause and bounded fix mechanism: 0.99. Confidence does not extend to physical compact collision outcomes, which the current simulator does not model.
