# MEMORY.md

## Project Snapshot
- `Confirmed`: Repoet består primært af standalone browser-spil som lokale `.html`-filer, der kan åbnes direkte uden build-pipeline.
- `Confirmed`: Spillene ser ud til at være organiseret som enkeltfiler pr. variant, ofte med flere versioner af samme spil eller prompt/model-afledte eksperimenter.
- `Confirmed`: Der var ved opsætningstidspunktet ingen eksisterende delt projekt-memory-struktur i repoet ud over [optimize.md](/Users/bofriis/Dropbox/workspace/games/optimize.md).

## Working Style
- `Confirmed`: Forbedringer bør som udgangspunkt holdes lokale og fokuserede i den spilfil, der ændres.
- `Confirmed`: Projektet bør bevare det lette HTML/CSS/JavaScript-format uden at kræve backend eller tung build-opsætning.
- `Confirmed`: Ved større opgaver skal agenten starte med `AGENTS.md` eller `CLAUDE.md`, derefter `MEMORY.md` og `memory/README.md`.

## Active Constraints
- `Confirmed`: Ændringer må ikke gøre spillene afhængige af ekstra setup for almindelig lokal afvikling.
- `Confirmed`: Stabil viden skal holdes kort i `MEMORY.md`; dagsspecifikke forsøg og observationer hører hjemme i `memory/YYYY-MM-DD.md`.

## Do Not Repeat
- `Confirmed`: Brug ikke `MEMORY.md` som rå logbog; historiske detaljer skal bevares i `memory/`.
- `Confirmed`: Opret ikke parallelle memory-spor for forskellige agenter; `AGENTS.md` og `CLAUDE.md` skal pege på samme fælles memory.

## Open Questions
- `Open question`: Der findes endnu ingen projekt-README eller samlet oversigt over hvilke spil der er primære, eksperimentelle eller forældede.
- `Open question`: Der er endnu ingen navngiven konvention for hvilke HTML-varianter der regnes som kanoniske versioner versus model-eksperimenter.
