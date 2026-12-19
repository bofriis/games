# Primoria Reptilian 6.3 · økologi

- **Confirmed**. I [6.3](../../../PRIMORIA-REPITILIAN-openai-6.3astra-ultra.html) varer et døgn 180 simulerede sekunder. Dagslys og to vandrende planktonfronter ændrer lokal fødefornyelse. Fødesøgende dyr justerer dybde efter lys, størrelse og kost, og følger lokale artsfællers retning, når koordinering er aktiv. Døde dyr synker og driver med strømmen, mens de nedbrydes. Tilstanden kræver ingen nye snapshotfelter.
- **Confirmed**. 6.2-proben blev kørt fra en midlertidig kopi med filstien ændret til 6.3 (`node /private/tmp/primoria-tides-20261219/check.cjs 1800 <seed>`). Alle fire kørsler bestod inklusiv genoptagelse, føderegnskab, kontakt, kamp, fission og kameratjek. Efter 1.800 sekunder med standardindstillinger plus den eksisterende opvarmning på fire sekunder var tallene som følger. Artsrækkefølgen er Glass, Indigo, Iron og Jade.

| Seed | Bestande | Bid | Flokbid | Påbegyndte absorptioner |
|---|---|---:|---:|---:|
| 7 | 274, 249, 200, 209 | 18.364 | 469 | 2.085 |
| 991 | 375, 156, 274, 185 | 14.972 | 495 | 1.661 |
| 20260401 | 303, 99, 239, 283 | 14.642 | 504 | 1.591 |
| 20261027 | 384, 104, 273, 208 | 14.457 | 396 | 1.530 |

- **Confirmed**. Ingen kørsel ramte fissionsgrænsen. Største absolutte residual i slutregnskabet var under 0,000001182. Midlertidige Node-prober bekræftede 1.000 kombinationer af døgnperiodicitet og planktonfronternes kontinuitet over toruskanten samt styreeffekten fra artsfællers retning i midten og over kanten. Seed 7 gav gennemsnitsdybde 0,62 ved 199 sekunder og 0,36 ved 304 sekunder for dyr i drift eller under græsning.
- **Open question**. Langtidsbalance på andre seeds og ved ændrede kampindstillinger er ikke afklaret.
