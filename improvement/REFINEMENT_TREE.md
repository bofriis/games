# Refinement tree

Use for multiple attempts, competing strategies, or separate evidence packets for one parent task. Leave the table empty for ordinary single-pass work.

| Attempt / candidate | Parents | Runner / operator | Method family / hypothesis | Primary verifier / outcome | Score / delta to strongest valid parent | Error signature / cost | Evidence / downstream best | Layer ID / retained / rolled back | Branch status / next |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

- `draft` starts with zero parents from the task contract, baseline, fixtures, and budget.
- `improve` makes one measurable change from one valid parent while preserving its contract.
- `debug` repairs one failing or invalid parent with a reproducible error signature and logs.
- `crossover` combines strengths of exactly two independently valid, contract-compatible parents. Record conflicts, retained parts, and both refs.
- `evaluation-only` is for source checking, disproof, and Judge verification. Its rows can provide evidence for another attempt. Use candidate attempts as solution parents.

Judge uses correctness and safety gates and the primary verifier for acceptance. Parent-relative progress and novelty may allocate the next attempt. When repeated local fixes, regressions, plateau, or contrary feedback arise, record a strategy re-evaluation. Compare continuing, pivoting, rollback, narrowing, and stopping using attempted methods, remaining budget, and current evidence. Keep [scorecards](SCORECARDS.jsonl) and [run refs](LOOP_RUNS.jsonl) tied to each attempt.
