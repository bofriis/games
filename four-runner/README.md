# Four Runner for Browser Games

Projektet er `bofriis/games` ifølge den lokale Git-remote. Leverancen består af standalone HTML-/CSS-/JavaScript-spil og simulationer. Den normale testvej er det berørte spil åbnet som lokal HTML i en browser, suppleret med projektets eksisterende fokuserede checks. Se [spiloversigten](../README.md) og [projektmemory](../memory/README.md).

**Status.** Begge niveauer er sat op til manuel brug. [Kør optimize3.md](../optimize3.md) for én samlet runde. Niveau 1 arbejder på spillenes leverance. Niveau 2 undersøger og afprøver afgrænsede forbedringer af arbejdsprocessen. Rollerne kan udføres sekventielt under [fælles kontrakt](CONTRACT.md). Faktisk uafhængig slutevaluering kræver adskilte inputs og en frisk evaluator. Se [setupkvitteringen](state/SETUP_RECEIPT.md).

| Ansvar | Autoritativ fil |
| --- | --- |
| Fælles start | [optimize3.md](../optimize3.md) |
| Fælles kontrakt | [CONTRACT.md](CONTRACT.md) |
| Niveau 1 run | [optimize2.md](../optimize2.md), den eksisterende startprompt |
| Niveau 1 A–D | [Explorer](../runner-a-explorer.md), [Disprover](../runner-b-disprover.md), [Builder](../runner-c-builder.md), [Judge](../runner-d-judge.md) |
| Niveau 2 run | [level2/run.md](level2/run.md) |
| Niveau 2 A–D | [Observer](level2/runner-a-observer.md), [Experiment Designer](level2/runner-b-experimenter.md), [Process Builder](level2/runner-c-builder.md), [Evidence Judge](level2/runner-d-judge.md) |
| Opgaver (`TASKS.md`) | [Den eksisterende kandidat-/opgavekø](../improvement/CANDIDATE_QUEUE.md) og de L1-evidenslinks den ejer |
| Proceshypoteser | [PROCESS_CANDIDATES.md](state/PROCESS_CANDIDATES.md) |
| Forsøg | [EXPERIMENT_TEMPLATE.md](state/EXPERIMENT_TEMPLATE.md) |
| Procesversioner | [VERSIONS.md](state/VERSIONS.md) |
| Setupkontrol | [SETUP_RECEIPT.md](state/SETUP_RECEIPT.md) |
| Hændelser | [EVENTS.jsonl](state/EVENTS.jsonl) og senere run-partitioner |
| Afledt dashboard | [DASHBOARD.md](state/DASHBOARD.md) |
| Deterministisk rapport | [progress.py](progress.py) |

Det eksisterende [L1-dashboard](../improvement/DASHBOARD.md), [scorekort](../improvement/SCORECARDS.jsonl) og [run-kvitteringer](../improvement/LOOP_RUNS.jsonl) beholder deres faglige historik. Fælles EVENTS peger på kvitteringer og registrerer statusændringer for en konkret bestilling. Koordinatoren gemmer én autoritativ kvittering per handling og linker den. GAMES-0001 er en tidligere L1-kandidat og forbliver i den eksisterende kø. Vælg først en scopeversion ved en bestilt kørsel.

## Se fremdrift

Åbn [DASHBOARD.md](state/DASHBOARD.md) i VS Code og vælg **Open Preview**. Fra projektroden køres følgende.

```sh
python3 four-runner/progress.py update
python3 four-runner/progress.py status
python3 four-runner/progress.py check
```

`status` genberegner og viser kildealder. `check` kontrollerer kildedata og sammenligner den afledte visning. `update` skriver visningen atomisk. Ved ugyldige kildedata viser kommandoen fejlen og fejler. En gammel visning kan genopbygges med `update`. Loggen bevares append-only.

`EVENTS.jsonl` er startpartitionen. Ved første bestilte kørsel opretter koordinatoren `state/runs/<RUN-ID>.jsonl` og kører `python3 four-runner/progress.py update --run <RUN-ID>`. Dashboardet gemmer denne kilde som standard. Brug `status --run <RUN-ID>` til en anden eller historisk kørsel. Hver visning angiver den ene partition og dens datoperiode. For historisk sammenligning læses de relevante afsluttede partitioner og versionsrefs. Værktøjet scanner ikke alle løb. `--root` kan pege på en lokal fixture-rod til tests.

En bestilling om at vise fremdrift kalder `status` og kontrollerer aktualiteten med `check`. Den rapporterer mål, begge niveauer, budget, blockers og næste handling ud fra de seneste registrerede kilder.

## Eksempler på bestillinger

- “Kør optimize3.md” giver én samlet runde.
- “run optimize3.md for 6h; focus on 6-worker agents” afgrænser hele kørslen til den agentarbejdsgang med samme deadline og globale budget.
- “run optimize3.md for 6h; focus on 6-worker agents; investigate only” begrænser begge niveauer til A/B-undersøgelse og eventuelt read-only evidensreview.
- “Vis fremdrift for begge niveauer med seneste verificerede resultater, kildeaktualitet, procesmåling, budget, blockers og næste handling.”
- “Kør niveau 1 fra optimize2.md for dette mål, højst tre Builder-handlinger. Gem proceshypoteser. Start ingen niveau 2-forsøg.”
- “Kør niveau 2 A/B-diagnose fra four-runner/level2/run.md af denne proceshypotese. Gem en protokol. Byg, benchmark eller aktivér intet.”
- “Kør begge niveauer for dette mål, højst tre niveau 1-handlinger og ét niveau 2-forsøg, højst 24 evalueringsopgavekørsler og 90 minutter samlet. Aktivér kun validerede ændringer af lokale procesprompts inden for det angivne scope i en senere kørsel. Hold evaluator, autorisation og adgang faste.”

Eksemplerne er projektkonventioner. Koordinatoren bruger den autorisation, det scope og de grænser, som følger af den faktiske bestilling og hosten.
