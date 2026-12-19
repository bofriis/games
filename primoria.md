make VIVA_PRIMORIA_CONCEPT.md and VIVA_PRIMORIA_REPTILIAN_ECOLOGY_EXPERIMENT.md and VIVA_PRIMORIA_REPTILIAN_VISUAL_PROMPT.md,  in 3D, in html, i want to rotate, zoom, move around, more life. save in PRIMORIA-REPITILIAN-openai-6.2sol-xhigh.html

## Reptilian follow-up

- Make swimming feel continuous. Organisms should glide through turns, bank as they steer, and pitch as they change depth.
- Make wolf-pack attacks more common. Give allies time to flank and latch onto the same prey.
- Give every species the ability to attack to kill and defend to survive. Let organisms choose between pursuit, escape, bracing, and counterattack according to their traits, reserves, and local threats.
- Show a successful attack as a fusion. Keep the prey visible as its membrane stretches toward the attacker and tissue passes into the winner.
- Allow a full 360° vertical orbit. Drag up or down in Orbit mode, or use `R` and `F`. Keep **Top** available for the overhead view.

**Verified.** In a matched 180-second run for seed 7, shared strikes rose from 8 to 99. All four species survived four 1,800-second runs. The HTML passed 63 offline Chromium checks, with mobile tested in emulation. Existing saves still load.

[Updated HTML](PRIMORIA-REPITILIAN-openai-6.2sol-xhigh.html) · [Fusion preview](output/playwright/primoria-reptilian-fusion.png) · [Regression checks](output/playwright/primoria-reptilian-check.cjs)

### Combat intensity

Make the ocean feel like a battlefield through more frequent pursuit, group latches, and flashes at actual collisions and strikes. Open **Inspect → Combat** to adjust the two sliders independently.

- **Aggression** starts at **78%**. Raise it for wider pursuit, faster pack recruitment, and more intense strikes. Hunters can target their own species when they detect no other species in range. Set it to 0% to stop new attacks and release existing latches.
- **Defence** starts at **55%**. Raise it for stronger evasion, bracing, and resistance to latches.

Both settings apply while the simulation runs and are saved with the world. In a matched 180-second test using seed 7, strikes rose from 2,289 in the previous version to 5,694 at the new defaults and 7,903 at maximum aggression. [Combat controls preview](output/playwright/primoria-reptilian-combat-controls.png)

### Species balance

New worlds start with roughly equal numbers of Glass runners, Indigo stalkers, Iron mantles, and Jade shelterers. Each habitat reserves the first 60% of its food capacity for its native species. Other species can graze above that reserve. Feeding efficiency, energy upkeep, and breeding requirements vary by species.

After 30 simulated minutes at 78% Aggression and 55% Defence, all four species survived in each test. The largest species finished at 27–36% of the population across the four seeds. The earlier ecology ended at 94–96% Glass runners. The updated runs recorded 13,265–19,803 strikes each.

| Seed | Glass runners | Indigo stalkers | Iron mantles | Jade shelterers |
| --- | ---: | ---: | ---: | ---: |
| 7 | 302 | 297 | 199 | 238 |
| 991 | 267 | 233 | 263 | 238 |
| 20260401 | 286 | 89 | 268 | 321 |
| 20261027 | 339 | 154 | 253 | 203 |

At 100% Aggression and 55% Defence, seed 20260401 also retained all four species after 30 minutes. Indigo stalkers fell to 24 and Iron mantles led with 182.

Saved worlds resume with their existing organisms and combat settings. Use **Inspect → Reset world** to restart the current seed with all four species.






make PRIMORIA,  in 3D, in html. i want to rotate, zoom, move around, more life, VIVA_PRIMORIA_CONCEPT.md
