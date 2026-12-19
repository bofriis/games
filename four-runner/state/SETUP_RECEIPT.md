# Setupkvittering · Browser Games · 2026-12-08

## Resultat

Otte roller og begge run-prompts er installeret som manuelle arbejdsgange med [optimize3.md](../../optimize3.md) som fælles start. Eksisterende L1-prompts, kandidat-/opgavekø, scoremodel, kvitteringer og projektmemory er genbrugt. [Rollemapping](../README.md) viser den fysiske placering af alle 21 logiske artefakter.

Nye filer omfatter fælles kontrakt, startprompt, fem L2-prompts inklusive run, proceskø, forsøgsprotokol, versionsregister, hændelseslog, dashboard, rapportværktøj og rapporttests. De eksisterende L1-prompts og køen har fået scoped handoffs og navigation. [Versionsregistret](VERSIONS.md) peger på de fastlåste operator-, rolle- og evalueringsbytes.

## Kilde og bevaring

- Målroden er dette Git-repo med lokal remote `bofriis/games`. Kilden er brugerens *Bootstrap: Four Runner på to niveauer*, SHA-256 `b84ed981e7c4241d41bf980f0bac33bb677cf64bb9f9dfe3bf98d1b9b4538056`.
- Før redigering blev SHA-256 beregnet for 86 relevante eksisterende filer, inklusive aktuelle, dirty bytes. Eksempler er `optimize2.md` med `af19aacb459fb5547e263f076e6e9b0c73abe8afe01949d21d411b674e5bb4af` og `AGENTS.md` med `6a1598309dae906c64510e9070f50755cba21f84ee47455d41593be7e2dcf8b5`. Instruktionskopier i den midlertidige setupsammenligning havde `.source`-endelse.
- [Promotion-review](../../improvement/MEMORY_PROMOTION.md) dokumenterer brugerintent, afgrænsede ændringer, tillid og selektiv rollback. `S0` er en konfigureret lokal baseline. [Dashboardet](DASHBOARD.md) har status `not_started`; den virkelige [eventlog](EVENTS.jsonl) er tom.

## Udførte checks

| Kommando | Faktisk resultat |
| --- | --- |
| `git rev-parse --show-toplevel` og `git remote -v` | Identificerede den lokale projektrod og `bofriis/games`. |
| `python3 four-runner/test_progress.py -v` | 12 beståede tests i friske midlertidige mapper. Dækker bl.a. 1/2 → 0/2, scopeændring, dubletter, forbrug, +50 procentpoint, afvisning/rollback, invalid/stale, holdout og tom log. |
| `TZ=Europe/Copenhagen python3 four-runner/progress.py update`, `TZ=Europe/Copenhagen python3 four-runner/progress.py status` og `TZ=Europe/Copenhagen python3 four-runner/progress.py check` | Alle bestod mod installeret state. Dashboardet rapporterede `not_started`, ukendt budget og procesvirkning ikke målt. |
| `git diff --check -- AGENTS.md CLAUDE.md` | Bestod. Nye og andre ikke-indekserede filer indgår i det særskilte setupcheck. |
| `python3 -` med lokalt setupcheck på standardinput | Bestod for 21 logiske artefakter, otte roller, to run-prompts, ordret starttekst og fuld forsøgsprotokol, 22 SHA-256-ankre og 151 lokale links/ankere. Sammenlignede alle 86 oprindelige inputs og fandt kun de tilsigtede setupændringer. Alle 66 HTML-filer, tidligere scorekort og run-kvitteringer havde samme bytes. Whitespace, fences og Git-synlighed bestod for 25 setupstier. |

## Begrænsninger og næste trin

Opsætningen startede ingen agentsessioner, produktrettelser eller forsøg. Procesforbedring er hverken målt eller aktiveret. Automatisk liveness og hård evaluatoradskillelse følger af den senere værtsopsætning og kan ikke attesteres af promptfiler eller en syntetisk fixture. En konkret bestilling som “Kør optimize3.md” er næste trin. Brug “Vis fremdrift” til et read-only overblik.
