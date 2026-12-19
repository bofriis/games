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

## Forbedringsloop og design

- Ved en manuel forbedringskørsel læses [optimize2.md](optimize2.md) og [forbedringsdashboardet](improvement/DASHBOARD.md).
- Ved en udtrykkeligt bestilt kørsel med begge niveauer bruges [optimize3.md](optimize3.md) og den [fælles Four Runner-oversigt](four-runner/README.md).
- Følg eksplicitte opgavekrav, projektets etablerede design og browser- eller platformkonventioner i den rækkefølge. Brug derefter [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/) som baseline for UI og UX.

Status-tags:
- `Confirmed`
- `Hypothesis`
- `Superseded`
- `Deprecated`
- `Do not repeat`
- `Open question`
