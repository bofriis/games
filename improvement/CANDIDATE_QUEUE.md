# Active candidate queue

| ID | Candidate | Status | Final loop score | Runner | Next action |
| --- | --- | --- | ---: | --- | --- |
| GAMES-0001 | Lunar Lander focus-loss input retention | New, prove first | 44.75 | B | Try to reproduce and disprove stuck thrust or rotation with a native focus switch and key release outside the game page. |

The [scorecard history](SCORECARDS.jsonl) preserves the raw values. See [finding and acceptance checks](FINDINGS.md) and [routing](COORDINATOR_SCORER.md).

This queue is also the [shared L1 task index](../four-runner/README.md). When a user selects work, link its existing task brief here with the request/source, authorized scope and version, owner, acceptance IDs, input/build refs, status and evidence. Record process hypotheses with the original attempt ref and route them through the [common handoff](../four-runner/CONTRACT.md#evidens-og-handoff). A queued hypothesis or candidate enters an invocation's verified-work denominator only after it is selected in that invocation's scope.
