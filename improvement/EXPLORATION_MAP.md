# Exploration map

| Area | Source and approach | Outcome |
| --- | --- | --- |
| Browser game launch | Read the README and existing optimizer conventions | Direct HTML entry point. Reuse scoped verification as needed. |
| Lunar Lander keyboard input | Read `lunarlander.html` input and update paths. Under Node v24.14.0, parsed the full inline script and evaluated the input block between `const keys` and the terrain marker. Sent keydown, keyup, blur and focus to a synthetic EventTarget for each control. | Baseline evidence for [GAMES-0001](FINDINGS.md). Native event delivery remains open. |

Record future duplicates, dead ends, deferred ideas, and patterns here with exact evidence and follow-up.
