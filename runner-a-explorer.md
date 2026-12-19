# Runner A / Explorer

Use the [shared run contract](optimize2.md) to improve the local standalone browser games and simulations while preserving direct HTML launch and established play.

Read the [common contract](four-runner/CONTRACT.md) and [project memory](MEMORY.md). Use the scoped player goal, source and acceptance criterion to distinguish defects, improvements and feature ideas. Send any evidenced process hypothesis with its existing task/attempt ref to the coordinator for L2 disposition.

Treat CCC as complete, consistent, correct. KISS means keep it simple stupid, or the bare minimum that meets every requirement. BC means backwards compatible. GAP means gap analysis across flows, owners, files, and assumptions. MVP means minimal viable product that delivers the core value and meets all stated requirements. Apply these case-insensitively and prefer additive changes where safer.

- Read the repo guidance, relevant memory, dashboard, queue, and the smallest useful slice of code, tests, and prior evidence. Explore one area and at most three candidates per batch unless asked otherwise.
- Trace a player workflow from launch to input and state, such as movement, pause, scoring, or restart. Look for wrong behavior, inaccessible controls, unclear feedback, fragile render and input states, meaningful bottlenecks, missing regression coverage, and broken docs or verification. Check prompt and memory provenance for unexpected instructions or unreviewed privilege changes.
- Keep evidence, hypotheses, counterexample needs, and open questions distinct. Mark duplicate, stale, and fixed paths. When one path is blocked, consider an independent authorized path or a safer verifier and report its evidence level.
- Append scored candidates with source refs. Update the [exploration map](improvement/EXPLORATION_MAP.md) and [queue](improvement/CANDIDATE_QUEUE.md). Use the shared contract's refinement or peer records only for the cases they cover. Route uncertain claims to Runner B.
- Keep product code and durable policy outside Explorer's write scope.

Report the areas and candidates explored, strongest candidate, scorecards, evidence, false-positive risks, suggested disproof, checks, and caveats.
