# Procesversioner

| Version | Metric version | Status og kilder |
| --- | --- | --- |
| `S0` | `v1` | Konfigureret lokal baseline 2026-12-08. [Setupkvittering](SETUP_RECEIPT.md) |

## `S0` · aktive operator-, rolle- og evalueringsfiler

SHA-256 er beregnet på de faktiske working-tree-bytes efter setup-review. Løbende state og versionsregistret holdes uden for de uforanderlige ankre.

| Fil fra projektroden | SHA-256 |
| --- | --- |
| `AGENTS.md` | `02d7563856df2b742e878ada43153826a31db1b4f76b13e73bca691280852f34` |
| `CLAUDE.md` | `8b52f3b42c293c63824acf126c4d44cf965232bd80732fa099002d13ba5956a4` |
| `optimize3.md` | `490fc3aced36964f9f0c68f47ff6e512f2ea0502cdcdf3a5778028c819e61f85` |
| `optimize2.md` | `6805ae14469a51e7b339eea39cd0471b051fa6d0eb76e76c07cdbed88e268b82` |
| `four-runner/README.md` | `87f614a12ef8e28109e60bc1ae72321dd9437726f289c39d030e286c92b28ffd` |
| `four-runner/CONTRACT.md` | `7ed9cc02390102717b635855eb5a01084ca31252ef2a02b2b2d7a96e5d2f3b27` |
| `runner-a-explorer.md` | `786054ae23a98d4e28c15695822bacc9db36ab79711fef3df553e8195617e540` |
| `runner-b-disprover.md` | `cc9855972b7d0a28f03254242f12f619ed2246c844f83b737c04526a263bbfda` |
| `runner-c-builder.md` | `b79f158b9824499385268e1aba7497cedab67adb3a355347a5fbab65a7a0d597` |
| `runner-d-judge.md` | `9727b7eb11efa28b34daa4d73084a7704cbfef255562aad761a98711f4a4adad` |
| `four-runner/level2/run.md` | `1edbd7573a5114039335621c06be5bf6ae06db867cf27e4aaffc025b8a2732a5` |
| `four-runner/level2/runner-a-observer.md` | `c02d0a5d5c058b950e02179054c0243724a407ca545e8082d87fdcae790ce135` |
| `four-runner/level2/runner-b-experimenter.md` | `7d57c32fd7222ec1315c52915e3c291a647ebb3b893a4fa87eb8c0a262f91b4c` |
| `four-runner/level2/runner-c-builder.md` | `891a3dcb2090b48280575be9879c26c4142a6ad11c1ff971b8cbabcfcb2219a1` |
| `four-runner/level2/runner-d-judge.md` | `a39cba0cc205275679a0df65140ba20641155468f600b736fc0f5fc1de3a09ee` |
| `four-runner/state/EXPERIMENT_TEMPLATE.md` | `39dbb98fb59ec2fc534a8c6f7f628e540e525a90dd4bcd3d0383762e32f54c89` |
| `improvement/SCORING_MODEL.md` | `32ea99eae02cbfa68a83c5b198aca4af69e6de99b0687a08e3846113f61607e7` |
| `improvement/COORDINATOR_SCORER.md` | `37f159aa0a8c07b3ca5f2837346f2600d805984a7ffe97a7e3fea19af3d7772c` |
| `improvement/CONDITIONAL_CHECKS.md` | `39e9d664008d3b2288c81d355c2e28bd0a9c2855280d53f030d40113e4b8ca5a` |
| `improvement/MEMORY_PROMOTION.md` | `8d8084255a6b25d9095861785d57a8943ab90cfdd5ffd0789b16b40135081e78` |
| `four-runner/progress.py` | `428b5da2b6d5e2dfacd24982f762a6db589289a4d2d7fcefe54e7b2959498d79` |
| `four-runner/test_progress.py` | `b41122e4a40e8e38a7f8d496b5378f032476419da042fff5280c7a9707dd315c` |

## Senere versionsskift

| Kandidat/version | Forælder og eksakte hashrefs | Protokol, evidens og dom | Autorisation og scope | Aktiveringspunkt | Selektiv rollback |
| --- | --- | --- | --- | --- | --- |

Tilføj reviewede versionsrækker og egne artifacthashes uden at ændre tidligere ankre. Bevar tidligere bytes eller en reproducerbar diff før senere aktivering. Ved rollback oprettes en ny registreret beslutning. Hashes afslører drift og erstatter ikke adgangskontrol.
