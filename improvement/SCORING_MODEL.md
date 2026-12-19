# Scorecard contract

Score fields use 0–100, and confidence uses 0–1. Use the same definitions across a run and state evidence gaps in caveats. Scores and thresholds are routing heuristics.

| Field | What it rates |
| --- | --- |
| `impact` | Consequence of the issue or change |
| `user_value` | Direct value to players or maintainers |
| `correctness_risk` | Wrong state, output, or broken contract |
| `security_risk` | Unauthorized access, disclosure, or unsafe trust |
| `reliability_risk` | Crash, hang, lost progress, or flaky behavior |
| `performance_value` | Potential latency, battery, memory, or throughput benefit |
| `reachability` | Likelihood that the affected path is exercised |
| `evidence` | Strength of direct evidence |
| `reproducibility` | Repeatability of the observed proof |
| `false_positive_risk` | Likelihood that the stated claim is wrong, irrelevant, or already solved |
| `chainability` | Value of correlating this with related issues or flows |
| `novelty` | New coverage, capability, or prevention of repeated mistakes |
| `fix_complexity` | Effort and coupling of the likely change |
| `regression_risk` | Likelihood that the likely change breaks existing behavior |
| `improvement_value` | Project value of the proposed change or proof |

See the [coordinator scorer](COORDINATOR_SCORER.md) for action fields, formula, and tie-breaking. Use unrounded values to rank and round for display.

```text
validity = .35*evidence + .25*reproducibility + .20*reachability
           + .20*(100 - false_positive_risk)
project_priority = .22*impact + .16*user_value + .16*correctness_risk
                   + .16*security_risk + .12*reliability_risk
                   + .10*reachability + .08*evidence
loop_priority = .30*project_priority + .25*validity + .20*improvement_value
                + .10*novelty + .05*chainability
                + .05*(100 - fix_complexity) + .05*(100 - regression_risk)
final_loop_score = loop_priority * confidence
```

`performance_value` is tracked for evidence and prioritization discussion. The composite intentionally retains the bootstrap weights.

## Gates and routes

Apply authorization and outcome relevance first, then validity, proof, trust, and regression gates, then priority.

| Condition | Route |
| --- | --- |
| Validity < 50 | Discard or investigate |
| Evidence < 60 and impact ≥ 75 | Prove first |
| False-positive risk ≥ 60 or counterevidence need ≥ 70 | Runner B disproof |
| Source trust review ≥ 70 | Runner B or D review, with Runner B clearing unresolved counterevidence before build |
| Validity ≥ 70 and chainability ≥ 65 | Correlate first |
| Fix complexity ≥ 75 | Narrow to proof, design, or a smaller slice |
| Scope creep risk ≥ 70 | Narrow or defer |
| Regression risk ≥ 70 | Require a focused test-first fix |
| Validity ≥ 70 and project priority ≥ 70 | Eligible for a fix after other gates pass |
| Improvement value ≥ 75 | Prioritize the improvement once eligible |

Unresolved proof, review, trust, or regression gates block a build. Close priority ties with stronger evidence, smaller safe diff, and clearer verification.

## JSONL schema and worked example

Append each object on a single line. This formatted object shows the shape and the synthetic arithmetic for uniform field values of 50. It is an example, separate from the live scorecard ledger.

```json
{
  "schema": "self_improvement.scorecard.v1",
  "candidate_id": "GAMES-0001",
  "candidate_type": "input_state",
  "agent": "RunnerAExplorer",
  "target": {"area": "local keyboard input", "files": ["lunarlander.html"]},
  "timestamp": "2026-12-08T12:00:00+01:00",
  "scores": {
    "impact": 50, "user_value": 50, "correctness_risk": 50, "security_risk": 50,
    "reliability_risk": 50, "performance_value": 50, "reachability": 50, "evidence": 50,
    "reproducibility": 50, "false_positive_risk": 50, "chainability": 50, "novelty": 50,
    "fix_complexity": 50, "regression_risk": 50, "improvement_value": 50
  },
  "composite_scores": {
    "validity": 50, "project_priority": 50, "loop_priority": 50,
    "final_loop_score": 25, "coordinator_score": 65
  },
  "coordinator_scores": {
    "coordinator_expected_value": 50, "uncertainty_bonus": 50,
    "underexplored_area_bonus": 50, "source_trust_review_bonus": 50,
    "counterevidence_need_bonus": 50, "scope_creep_risk": 50, "regression_risk": 50
  },
  "confidence": 0.5,
  "decision": "investigate",
  "next_action": "Inspect the input handler and its reset path.",
  "evidence_refs": ["lunarlander.html:183"],
  "source_trust": "mixed",
  "memory_action": "none",
  "supersedes": [],
  "caveats": ["Example values."]
}
```

- Runners are `RunnerAExplorer`, `RunnerBDisprover`, `RunnerCBuilder`, and `RunnerDJudge`. Use a short snake_case candidate type and repository-relative file and evidence refs.
- Decisions are `investigate`, `discard`, `prove_first`, `correlate_first`, `fix`, `improve_rule_test_workflow`, `implemented`, `verified_closed`, or `select_next_action`. Record exactly one next action.
- Trust is `policy_root`, `durable_memory`, `working_memory`, `raw_untrusted_source`, or `mixed`. Memory actions are `none`, `record_working_note`, `promote_durable_fact`, `propose_policy_change`, or `supersede_old_memory`.
- Use `GAMES-0001`, `GAMES-0002`, and so on. Narrowing keeps the original ID and appends a row. A materially different split gets a new ID and a [lineage](LINEAGE.md) link. Record superseded IDs or memory refs explicitly.
