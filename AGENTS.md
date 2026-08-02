# AGENTS.md

Dette repo bruger et lagdelt projekt-memory-system.

Læs dette først ved større arbejde, `/goal`, debugging, regressioner eller længerevarende forbedringsopgaver:
- [MEMORY.md](/Users/bofriis/Dropbox/workspace/games/MEMORY.md)
- [memory/README.md](/Users/bofriis/Dropbox/workspace/games/memory/README.md)

Arbejdsregler:
- Læs `MEMORY.md` før større ændringer.
- Læs `memory/README.md` for at finde relevant historik.
- Søg i `memory/` efter relevante nøgleord før du gentager debugging eller tidligere forsøg.
- Læs relevante dagsnoter eller summary-filer før du genbesøger kendte problemer eller tidligere ideer.
- Opdater dagens dagsnote i `memory/YYYY-MM-DD.md` med nye observationer, forsøg, regressioner og næste skridt.
- Opdater kun `MEMORY.md`, når viden er stabil, bekræftet og stadig relevant.

Single-writer memory:
- Mange agenter må læse memory.
- Kun én coordinator-agent må konsolidere `AGENTS.md`, `CLAUDE.md`, `MEMORY.md` og `memory/README.md`.
- Parallelle agenter skal skrive run-logs i `memory/runs/YYYY-MM-DD/agent-name.md`.

Status-tags:
- `Confirmed`
- `Hypothesis`
- `Superseded`
- `Deprecated`
- `Do not repeat`
- `Open question`
