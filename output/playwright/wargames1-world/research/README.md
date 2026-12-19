# Global WOPR research pack — 2026-10-07

This pack expands the simulator to 197 country/economy actors, 52 territories or special-status areas, four polar environmental regions and 266 service anchors. The country roster is the 193 UN members, two UN observer states, and separately represented Taiwan and Kosovo economies. It is not a claim that all 197 have universally agreed sovereign status.

The geographic atlas covers all 249 ISO-style country/area entries plus Kosovo (`XKX`, World Bank code rather than an officially assigned ISO alpha-3 code). Antarctica is a peaceful environmental region, not an actor. The same national ledger funds linked territorial services as a simulation convention; territory GDP is never added to the parent GDP, and local self-government is not denied.

## Inputs and provenance

- `un-members.html`: official UN membership page; its 193 flag codes were used as the actual membership roster. A loose heading parser produced 192 because of inconsistent page markup; flag-code verification fixes this.
- `un-m49.html` and `m49-rows.json`: UN geographic regions and ISO codes.
- `country-geometry.json`: mledoze/countries CC0 atlas, used for regional-centre fallbacks and code geometry. Its `unMember` property incorrectly includes the Holy See; the simulator does not trust it for membership.
- `wb-countries.json`: World Bank country metadata and available approximate capital coordinates.
- `wb-{gdp,population,military-pct,military-usd,rd,renewable}.json`: six complete WDI source-2 API responses, 2,650 rows each, including aggregates. Only roster-matched country codes are used. All use observation window 2015–2024, API release 2026-07-13, retrieved 2026-10-07. Values keep their individual observation years, including old observations and unknowns.
- `natural-earth-places/`, zipped original and `arctic-places.json`: Natural Earth populated places 1:50m v5.1.2. The model uses rounded city-centre geometry, not those population estimates.
- `legacy-*.json` and `legacy-strategic-core.js`: input snapshots preserving the prior 27-country configuration.
- The three final `*-data.json` files mirror the data integrated into the simulator; source records include URLs, claim scope and model use.

Economic coverage over all 197 actors: GDP 194 known, population 196, military expenditure percentage 156, military dollars 159, R&D percentage 131, renewable electricity percentage 190. Unknown GDP is DPRK (pre-existing), Eritrea and Holy See. New missing GDP stays null; Eritrea and Holy See have explicit fictional scale inputs solely for game credits so the generic previous 50-billion-dollar fallback does not inflate their simulated economies.

NATO membership has 32 separate actors and EU membership has 27. Existing scenario-only Pacific partner group metadata is preserved separately. Costa Rica, Panama and Liechtenstein have primary-source no-standing-army restrictions; civil policing and external defense arrangements remain distinct. Iceland's previously sourced restriction is preserved. Holy See is a civil-only scenario policy.

Original 27 economic fields and space profile objects remain unchanged, apart from extra geographic metadata on country records. Four additional space programs have selected official contextual evidence: UAE Hope/KhalifaSat, Israeli Ofek/Shavit, Australian participation in NASA tracking, and Brazil–China CBERS. All numerical coefficients are still designer assumptions. The other 166 new profiles explicitly remain unassessed; empty opening orbital roles must not be interpreted as proof of absent real national space capabilities. EU Galileo access remains shared metadata and does not mint national spacecraft.

## Reproduction

Run from the repository root:

```sh
python3 output/playwright/wargames1-world/research/fetch-world-data.py
python3 output/playwright/wargames1-world/research/build-world-data.py
python3 output/playwright/wargames1-world/research/build-world-economies.py
python3 output/playwright/wargames1-world/research/finalize-world-context.py
python3 output/playwright/wargames1-world/research/refine-coordinate-provenance.py
python3 output/playwright/wargames1-world/research/verify-world-data.py
```

The scripts use `/private/tmp/wopr-world/` as the assembly data directory. The raw roster and geometry inputs must already be present. Live re-fetches may return revised historical observations; the archived input JSON is the reproducible tested evidence. Finalization is intended to run after the base builders.

Validation: `world-data-checks.json`, 32/32 checks, including exact WDI value/year matches, prior profile preservation, country/territory ledger separation, funding links, membership, coordinates, missing/zero semantics, no-army metadata, reviewed-versus-unassessed space roles and source-ID resolution. A separate set comparison also confirms the 250-entry atlas exactly matches the archived ISO-style geometry roster, with `UNK` mapped to `XKX`.
