# CLAUDE.md

Dette repo bruger samme fælles projekt-memory som `AGENTS.md`.

Læs dette først ved større arbejde, `/goal`, debugging, regressioner eller længerevarende forbedringsopgaver:
- [MEMORY.md](/Users/bofriis/Dropbox/workspace/games/MEMORY.md)
- [memory/README.md](/Users/bofriis/Dropbox/workspace/games/memory/README.md)

Arbejdsregler:
- Læs `MEMORY.md` før større ændringer.
- Brug `memory/README.md` som indeks til relevant historik.
- Søg i `memory/` efter relevante nøgleord før du gentager tidligere forsøg.
- Læs relevante dagsnoter eller summary-filer ved debugging, regressioner og historiske spørgsmål.
- Opdater dagens `memory/YYYY-MM-DD.md` med konkrete observationer, hvad der virkede, hvad der ikke virkede og næste skridt.
- Promovér kun stabil og stadig relevant viden til `MEMORY.md`.

Single-writer memory:
- Fælles memory læses af alle, men konsolideres af én coordinator-agent.
- Parallelle agenter må ikke skrive direkte i `MEMORY.md`, `memory/README.md`, `AGENTS.md` eller `CLAUDE.md`.
- Parallelle agenter skriver i stedet run-logs i `memory/runs/YYYY-MM-DD/agent-name.md`.

Læs den fælles vejledning om [forbedringsloop og design](AGENTS.md#forbedringsloop-og-design) ved manuelt forbedringsarbejde og ved UI/UX-opgaver.

Status-tags:
- `Confirmed`
- `Hypothesis`
- `Superseded`
- `Deprecated`
- `Do not repeat`
- `Open question`
