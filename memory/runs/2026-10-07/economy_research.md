# 2026-10-07 — economy_research

## Confirmed: source-backed country baseline

- Parent task: assemble public macroeconomic and military-spending context for WOPR national-economy scenarios, without editing the application or assigning empirical capability rankings.
- Read the project memory and its README before research. Only this agent-owned run log is updated; coordinator owns consolidated memory.
- Dataset: `/private/tmp/wopr-economy-data.json`; durable copy at `output/playwright/wargames1-geopolitics/research/wopr-economy-data.json`.
- Assembled 26 unique country IDs, including Ukraine, all requested Nordic/Baltic countries, Netherlands, Taiwan and national Afghanistan data associated with the pre-existing `taliban` actor ID. NATO membership covers 17 included countries; EU membership covers 12. Europe/NATO are overlapping sets, not extra treasuries.
- Official World Bank WDI source 2 API supplies 2024 current-US-dollar GDP and population; latest available R&D ratios through 2024; 2024 SIPRI military spending in both current dollars and GDP share. API metadata says last updated 2026-07-13. Raw API responses and reproducible assembler are saved beside the durable dataset.
- Military current dollars come directly from `MS.MIL.XPND.CD`. They are not obtained by multiplying a separately revised WDI GDP by `MS.MIL.XPND.GD.ZS`; GDP denominators and release vintages differ, particularly for Iran.
- Taiwan: DGBAS Statistical Yearbook Table 39 reports 2024 GDP US$796,904 million; Interior Ministry registration data reports 23,400,220 people at end-2024, a different population convention from WDI mid-year estimates. DGBAS/NSTC Table 18 supplies the verified 2023 R&D/GDP ratio 3.97%. SIPRI's 2026 workbook supplies 2024 military current dollars and GDP share. Those observations exclude military pensions and paramilitary spending, include special procurement budgets, and use a newer SIPRI vintage than the WDI military series. These differences are retained in provenance and notes.
- Renewables `EG.ELC.RNEW.ZS`: 24 countries have 2021 values, Iceland's latest available value is 2016, Taiwan remains missing. This historical generation share includes hydropower and excludes nuclear; it is not current climate-policy, whole-energy-system or grid-resilience measurement.
- DPRK GDP/R&D/military are null. Afghan R&D/military are null; pre-2021 Afghan military observations were deliberately not reused. GDP and population for Afghanistan do not represent Taliban treasury receipts.
- Iceland has an observed military-dollar zero and no standing military, distinct from its missing military/GDP percentage. `noStandingMilitary=true`; `militaryYear=2024` follows the dollar observation; `militaryPctYear=null` preserves missing percentage provenance.
- Dataset includes aliases requested by engine (`rdPercentGDP`, `militaryExpenditureUsd`, `sourceIds`, `missing`) alongside root's fields, field-level source IDs, exact query URLs including Netherlands' separate queries, year fields, units and 14 source records.

## Confirmed: validation and limits

- Assembler assertions check 26 unique IDs, GDP/population baseline years, R&D alias identity, nonnegative dollar/person values, percentage bounds, unknown DPRK/Afghan military spending, observed Iceland zero, and source-ID referential integrity.
- Latest dataset SHA-256: `6329f30ab941678f50a1d7d1fa8af14c0443134499c5f176573794619742f785`.
- GDP is annual national production, not government revenue. R&D is economy-wide public/private expenditure, not a discretionary government fund or direct AI measure. Military expenditure is an input, not capability or intent. These caveats were sent to the coordinator and engine agent and are embedded in the dataset methodology.
- All campaign budgets, political allocations, AI-domain scores, growth multipliers and outcomes must remain explicit scenario assumptions. Do not present missing-data fallbacks as measured national dollars.

## Open question: independent engine review

- Coordinator requested a separate no-edit review of the evolving economic campaign engine after the enriched geopolitics input is available: portfolio appropriation conservation, null/zero preservation, policy feedback, alliance filtering, AI effects and replay stability. Findings and tests will be appended below.

## Confirmed: independent economic engine review

- Reviewed `nationalBaseline`, five appropriation pools, policy setters, service/supply coupling, AI weight, operation guards, membership filtering and export provenance without editing application engines.
- Found an API-boundary gap: `createOperation` relied on the autonomous caller to filter Iceland military domains and checked nonexistent targets too late. Reported it to the engine agent, who added domain/nonmilitary/target validation before debit and corresponding front-target validation. Independent regression verifies no money is charged for these rejected actions.
- Engine agent found a missing draft AI-defense mitigation term while running their own targeted test and restored it. Independent tests then separately verified attack efficiency/severity with defender AI held at zero, and defensive mitigation with attacker state/RNG held constant. Increasing AI weight for both opponents need not monotonically increase damage; tests avoid that incorrect expectation.
- Final independent run passed **20/20 checks**. Coverage: 26 national treasuries with no NATO/EU double count; exact GDP/military/R&D source preservation; unknown DPRK references; sourced Iceland zero; separation of measured shares from appropriations; initial/ongoing ledger closure; invalid and repeated allocation handling; domain/target/alliance rejection without debit; AI attack/defense/detection effects; delayed funded policy effects; supply-shock effects on services; identical replay across advance chunk sizes; bounded 30-day state; export separation of observations and assumptions.
- Thirty-day run (720 hours): 1,678 operations, 407 research milestones, 360 retained events, 267 retained incidents, 40 fronts and 71 satellites. All 26 national and 130 portfolio ledgers reconciled; maximum national residual was `5.7710849432623945e-09` credits. All service values stayed finite in [0,1]; national funds stayed nonnegative and within configured caps. Retained autonomous incidents did not target allied countries or assign Iceland military operations.
- Durable runner: `output/playwright/wargames1-geopolitics/verify-economy-independent.cjs`; results: `economy-independent-results.json`; exact tested input snapshots: `economy-independent-inputs/{data.json,base.js,campaign.js}`. The runner accepts `WOPR_DATA`, `WOPR_BASE`, and `WOPR_CAMPAIGN` paths. Hashes are taken from strings actually evaluated, not mutable files read after testing.
- Tested enriched data SHA-256: `b988510caad760e330bdf21db15ede20e6f18377ee0f79892fb971fc5c0590cf`.
- Tested base SHA-256: `5d5fae4ea92c22c5e49b9af87f9a67bac40a65bcd3b069e90d91dfa15c0ee697`.
- Tested campaign SHA-256: `c05304f3b4b9cd79af505c480f054865d8addad4797e3477f314298aeb6e6329`.
- Scope limitation: this run verifies the isolated engine inputs, not final HTML assembly, browser rendering, or the claim that campaign heuristics are calibrated real-world predictions. Coordinator owns final integration/browser checks.

## Confirmed: actual HTML repeat/comparison/export regression

- Coordinator subsequently assigned a focused actual-HTML browser check for the 26-country roster. No application or engine edits were made.
- Loaded `wargames1-openai-gpt6.1-xhigh.html` in offline headless Chromium at 1440×900 with the software renderer and reduced-motion preference. Captured the hash of the actual HTML response and used its embedded script texts for independent reference runs, so comparisons do not rely on potentially newer temporary engine files.
- **20/20 checks passed.** Repeat mode reached 167.75 hours through the actual seek control, then normal playback archived at exactly 168 hours and started a new campaign with changed seed and scenario and all 26 national factions. Archived service loss, availability and operation count matched an independent 168-hour run.
- The nine-run comparison completed in **3.063 seconds**. All three conditions used matching sets of three seeds. All nine exported results exactly matched independent 72-hour runs, including availability, equivalent lost-service hours, peak affected demand and theater availability. Exported metrics were separately checked finite.
- Comparison and export left the paused live engine export byte-identical, including random state, balances and model time. User actions and the completed-run archive were unchanged. Reopening the comparison reused cached results.
- The actual downloaded JSON contains 26 national credit/portfolio ledgers, the completed 168-hour archive, replay configuration, economic derivation, source URLs, observation years, assumptions, missing DPRK values and the distinct Iceland military zero.
- No browser JavaScript errors and no runtime HTTP requests occurred. Visually inspected `repeat-comparison-modal.png`; the three cards, table and explanatory text fit the dialog without clipping.
- Durable artifacts in `output/playwright/wargames1-geopolitics/`: `verify-repeat-comparison-ui.cjs`, `repeat-comparison-ui-checks.json`, `repeat-comparison-export.json`, `repeat-comparison-modal.png`.
- Tested actual HTML SHA-256: `312d4d8c70c0ebed9d01b922f4e5a05c96be94b8f2c43ca0dae9174d7b1df95f`; on-disk file hash remained identical through the test.
- Scope remains focused on repeat/comparison/export. Coordinator verifies policy controls, replay/configuration interactions and mobile rendering separately.
