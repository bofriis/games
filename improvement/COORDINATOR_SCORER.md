# Coordinator scorer

Compare plausible next actions after checking scope, relevance, proof, and review in the [scorecard contract](SCORING_MODEL.md). Action scores route work among runners. A high score can select a disproof or verification action while its product fix is still ineligible.

| Field | Action-level meaning |
| --- | --- |
| `coordinator_expected_value` | Expected project value of this action |
| `uncertainty_bonus` | Value of resolving an important unknown |
| `underexplored_area_bonus` | Value of sampling an understudied source, hypothesis, or verifier |
| `source_trust_review_bonus` | Value of examining a provenance or policy risk |
| `counterevidence_need_bonus` | Value of a serious attempt to disprove the claim |
| `scope_creep_risk` | Chance the action expands the authorized scope |
| `regression_risk` | Risk introduced by this action. The main score rates the likely fix. |

```text
raw = coordinator_expected_value
      + .35*uncertainty_bonus + .25*underexplored_area_bonus
      + .20*source_trust_review_bonus + .20*counterevidence_need_bonus
      - .35*scope_creep_risk - .35*regression_risk
coordinator_score = min(100, max(0, raw))
```

Keep the clamped field for consumers. For clamp ties use the unclamped sum, then evidence, smaller safe diff, and clearer test path. Prioritize eligible open acceptance checks on the active user workflow. Use this model within Browser Games.

## Current routing

| Candidate | Runner and action | Score | Raw | Reason |
| --- | --- | ---: | ---: | --- |
| GAMES-0001 | B checks the missing-release sequence in a local browser | 100 | 116.75 | Component behavior is repeatable and browser delivery of the release is open. The only active candidate is still before the build gate. |

This is the bootstrap handoff from Explorer. Runner D confirms or reranks the next authorized action when a loop begins.
