# Browser Games improvement ledgers

Start a manual run with [optimize2.md](../optimize2.md). Explorer finds candidates, Disprover challenges them, Builder makes one selected change, and Judge verifies the result and ranks the next action. One agent can perform the roles in sequence.

Work on the user-authorized local workflow. Preserve direct `file://` launch and existing game conventions. [Project instructions](../AGENTS.md) and the [run contract](../optimize2.md#run-contract) govern approvals, data, and side effects.

| Need | Record |
| --- | --- |
| Current state, next step and candidate states | [Dashboard](DASHBOARD.md), [queue](CANDIDATE_QUEUE.md), [progress](PROGRESS.md) |
| Scoring and routing | [Scoring model](SCORING_MODEL.md), [coordinator scorer](COORDINATOR_SCORER.md) |
| Append-only history | [Scorecards](SCORECARDS.jsonl), [runs](LOOP_RUNS.jsonl) |
| Discoveries and supporting history | [Findings](FINDINGS.md), [exploration map](EXPLORATION_MAP.md), [lineage](LINEAGE.md), [refinement tree](REFINEMENT_TREE.md) |
| Changes and decisions | [Fix log](FIX_LOG.md), [decisions](DECISIONS.md) |
| Durable knowledge and conditional reviews | [Loop memory](MEMORY.md), [memory promotion](MEMORY_PROMOTION.md), [conditional checks](CONDITIONAL_CHECKS.md) |

Use the dashboard as the current summary. Find exact results by candidate ID in the JSONL and referenced evidence. Keep one valid JSON object per line, add a new row when a score or outcome changes, and leave old rows intact. Use timezone-bearing ISO 8601 timestamps. Project-wide knowledge and dated observations belong in the [existing project memory](../memory/README.md).

Run rows record `run_id`, `timestamp`, `runner`, `candidate_ids`, `selected_action`, `files_changed`, `checks_run`, `evidence_refs`, `result`, and `next_runner`. Record terminal reason and acceptance statuses when relevant. Evidence paths in JSONL are repository-relative.
