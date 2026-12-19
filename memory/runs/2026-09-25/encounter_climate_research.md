# Lightweight encounter climate estimator — research, 2026-09-25

## Scope and recommendation

- `Confirmed`: Read-only review of the current HTML and encounter/lighting memory. Current live state contains actual and visitor-free physical body positions, suitable for paired stellar-flux histories. Existing rendering assumes one solar luminosity only for the Sun-like visitor; compact visitor luminosity is unspecified. No production edits in this research task.
- `Recommendation`: Fulfil the eight-planet mean estimate request with an explicitly calibrated **mean-temperature proxy if current heating persisted**. Separately show instantaneous incident flux and radiative-equilibrium temperature. For Earth also integrate a lagged temperature estimate in physical time. These are educational energy-balance estimates, not a coupled atmosphere/ocean/chemistry climate model.
- `Recommendation`: For gas/ice giants label the calibrated mean **1-bar atmosphere proxy**, never surface temperature. Their observed 1-bar reference temperatures differ substantially from their effective radiating temperatures.

## Nominal parameter proposal

Albedos are Bond (total-energy) albedos, not the similarly named geometric values. Temperatures are rounded reference values, not exact measurements of the selected calendar date.

| Body | Bond albedo A | Reference K | Constant internal heat W/m² | Reference-temperature meaning |
|---|---:|---:|---:|---|
| Mercury | .068 |440|0 omitted|Nominal surface mean; very large day/night contrast|
| Venus | .77 |737|0 omitted|Surface mean under its present thick atmosphere|
| Earth | .294 |288, or288.15 to represent15°C|0 omitted|Nominal surface mean|
| Mars | .250 |214|0 omitted|Detailed NASA atmosphere-sheet mean|
| Jupiter | .503 |165|7.485|1-bar atmospheric temperature|
| Saturn | .410 |134|2.84|1-bar atmospheric temperature|
| Uranus | .349 |76|.09|1-bar atmospheric temperature|
| Neptune | .290 |72|.433|1-bar atmospheric temperature|

`Confirmed`: Rocky albedos and all reference temperatures are in the individual NASA sheets: [Mercury](https://nssdc.gsfc.nasa.gov/planetary/factsheet/mercuryfact.html), [Venus](https://nssdc.gsfc.nasa.gov/planetary/factsheet/venusfact.html), [Earth](https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html), [Mars](https://nssdc.gsfc.nasa.gov/planetary/factsheet/marsfact.html), [Jupiter](https://nssdc.gsfc.nasa.gov/planetary/factsheet/jupiterfact.html), [Saturn](https://nssdc.gsfc.nasa.gov/planetary/factsheet/saturnfact.html), [Uranus](https://nssdc.gsfc.nasa.gov/planetary/factsheet/uranusfact.html), [Neptune](https://nssdc.gsfc.nasa.gov/planetary/factsheet/neptunefact.html). The summary NASA table gives Mars−65°C whereas the detailed page gives approximately214K/−59°C; choose one disclosed reference, rather than claiming a precise universal mean.

`Confirmed`: More recent primary work supersedes some giant-planet albedos still shown in NASA's summary sheets:

- [Li et al.2018, Jupiter](https://www.nature.com/articles/s41467-018-06107-2): A=.503±.012, internal flux7.485±.160W/m²; older .343 came from Pioneer/Voyager analyses.
- [Wang et al.2024, Saturn](https://www.nature.com/articles/s41467-024-48969-9): A=.41±.02, internal flux2.84±.20W/m². Seasonal imbalances and ring effects matter; constant values here are approximations.
- [Irwin et al.2025, Uranus](https://academic.oup.com/mnras/article/540/2/1719/8133900), also [NASA record](https://ntrs.nasa.gov/citations/20250004339): orbital-mean A=.349±.016, absorbed flux.604±.027 and outgoing flux.693±.013W/m². **Derived** internal heat=.089W/m², rounded to.09. [Independent Wang et al.2025](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2025GL115660) estimates.078±.018W/m²; the small difference is within uncertainty. Do not represent Uranus's intrinsic heat as confidently zero.
- [Pearl and Conrath1991, Neptune](https://agupubs.onlinelibrary.wiley.com/doi/10.1029/91JA01087): A=.290±.067, equilibrium46.6±1.1K; internal flux.433W/m² is also tabulated in this [NASA-hosted giant-atmosphere chapter](https://ntrs.nasa.gov/api/citations/20190001263/downloads/20190001263.pdf).

## Equations and labels

For physical centre distances d in AU and specified luminosities L in solar units:

```
Fstar = 1361 * sum(L / d²)                 // W/m² on a normal-facing plane
Qstar = (1-A) * Fstar / 4                  // W/m² averaged over a sphere
TeqSolar = (Qstar / sigma)^.25             // stellar-only equilibrium K
TeffWithInternal = ((Qstar+Qint)/sigma)^.25 // effective radiating K
TmeanProxy = Tref * ((Qstar+Qint)/(Qref+Qint))^.25
```

`Confirmed`: The1361W/m² Earth reference is in the NASA Earth sheet. Inverse-square dilution, projected-disc versus whole-sphere area, and Stefan–Boltzmann equilibrium are explained by the [NASA-hosted habitable-zone tutorial](https://science.nasa.gov/wp-content/uploads/2023/09/Habitable_Zone.pdf). Use sigma=5.670374419e−8W/m²/K⁴. Qref comes from a fixed nominal reference distance/irradiance for each planet, not the visitor-perturbed first frame.

`Recommendation`: The mean proxy is defensible only as fixed-property greybody scaling calibrated to Tref. It holds albedo, greenhouse effect, atmospheric vertical structure and intrinsic heat constant. It does not estimate how fast Venus or giant atmospheres adjust. Do not call Teq or Teff a surface temperature; greenhouse warming is why Earth’s surface reference is much warmer than its radiating equilibrium. Very close luminous approaches, clouds/ice changes, atmosphere loss and disruption invalidate this extrapolation.

## Earth thermal inertia: practical selected model

Coordinator proposes the minimal nonlinear slab model, integrated independently for actual and reference branches:

```
C * dT/dt = Qstar - epsilon*sigma*T^4
epsilon = Qref/(sigma*Tref^4)
```

- `Assumption`: C=.71×50m×1025kg/m³×3990J/(kg·K)≈1.45e8J/(m²·K) approximates a50m ocean mixed layer over71% of Earth. This is a chosen effective heat reservoir, not a measured universal response time. Land, atmosphere and deep-ocean heat exchange are omitted.
- `Derived`: epsilon≈.615 for A=.294,1361W/m² and288.15K. This is a fitted effective outgoing-radiation coefficient, not the material emissivity of Earth's surface. Local linear damping is about3.33W/m²/K and slab relaxation time about1.38years.
- `Limitation`: Fixed epsilon includes present greenhouse warming through calibration but omits changing water vapour, clouds, ice, lapse rate and carbon feedback. It will generally respond differently from a feedback-calibrated Earth climate emulator. NASA’s Earth reference and [IPCC AR6 energy/feedback assessment](https://www.ipcc.ch/report/ar6/wg1/chapter/chapter-7/) support explicitly separating this assumption from a climate forecast.
- `Recommendation`: Start both branches at the same chosen nominal temperature atT−H; display actual minus reference as the encounter anomaly. State that climate history beforeT−H is omitted. Starting from the same T is essential, but absolute control temperature can undergo a small seasonal/initialization adjustment.
- `Recommendation`: Integrate at physical trajectory times and include thermal state in continuation and90-day checkpoints. Recompute from the checkpoint on a cold seek. Never integrate from wall-clock frames or integrate a second time when cached history is replayed. Resolve close-star flux variation using dense state samples; endpoint-only long intervals can miss a heating pulse.

`Alternative`: A two-box anomaly emulator can include surface/deep-ocean exchange for negligible arithmetic cost: Cs=7.3,Cd=106W·yr/m²/K, damping1.13 and exchange.73W/m²/K; dTs/dt=[ΔQ−1.13Ts−.73(Ts−Td)]/Cs and dTd/dt=.73(Ts−Td)/Cd. These CMIP5-fit parameters are reported in this [primary multibox-model paper](https://journals.ametsoc.org/view/journals/clim/30/18/jcli-d-16-0877.1.xml), tracing Geoffroy2013. It remains a near-modern-climate approximation, particularly for an artificial stellar spectrum or extreme irradiation. The simple slab is acceptable if its fixed-feedback limitation is visible.

## Risk interpretation and unavailable quantities

- `Recommendation`: Use **thermal stress indicator**, not a binary habitable/uninhabitable answer. Suggested display bands in absolute encounter anomaly: <1K near reference,1–3K substantial change,3–6K severe change,>6K extreme extrapolation. Cooling and warming get distinct wording. These boundaries are **product heuristics**, not validated biological thresholds or IPCC risk categories.
- `Confirmed`: [IPCC AR6](https://report.ipcc.ch/ar6syr/headline.html) finds risks grow with additional warming; it does not justify declaring all life impossible at a single global mean. Its warming levels refer to a preindustrial baseline and long-term climate, not this experiment's visitor-free branch or a short flash.
- `Recommendation`: Flag model extrapolation when |anomaly|>10K or |ΔQ|>20W/m²; these are conservative implementation guards, not physical habitability boundaries. Retain flux readings but avoid exact outcome claims. A subfreezing global average suggests extensive freezing risk; it does not prove every location is frozen. A temperature above0°C does not establish liquid-water availability on Mars.
- `Confirmed`: [NOAA/WMO ozone assessment](https://www.csl.noaa.gov/assessments/ozone/2022/twentyquestions/) treats ozone through wavelength-dependent photochemistry, transport and reactive compounds. Bolometric flux and global mean temperature cannot yield ozone-column loss, UV dose, UV Index or radiation survival. Display **ozone/UV not modelled**, especially for compact visitors.
- `Recommendation`: Maintain one solar luminosity and a Sun-like spectrum for the Sun-like visitor, explicitly assumed. Other visitor types currently have unspecified luminosity; zero contribution means omitted, not physically dark. [NASA stellar-remnant discussion](https://imagine.gsfc.nasa.gov/science/objects/dwarfs2.html) illustrates why white-dwarf cooling state matters. No tidal heating, accretion, X-ray/particle exposure, impact heating, ocean loss, greenhouse runaway or atmosphere stripping is calculated. Physical contact/disruption takes precedence over a reassuring thermal badge.

## Checks recommended for implementation

Zero visitor effect gives matching actual/reference thermal histories; inverse-square flux is4× at half distance; equilibrium temperature scales with the fourth root; all nominal reference inputs reproduce Tref; positive internal flux keeps giants' proxy finite after stellar removal; fixed-flux slab tends toward its fitted equilibrium without overshoot; temperature is continuous through short heating pulses; split continuation, pause, cold seek and replay agree; out-of-domain and unspecified-luminosity labels survive export.

`Status`: Research complete. Sources were actually browsed; no production model has been implemented or tested by this research task.
