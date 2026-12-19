"""Synthetic reporting checks. Each test uses a fresh temporary project."""

from copy import deepcopy
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

TOOL = Path(__file__).with_name("progress.py")
START = datetime(2026, 12, 8, 12, tzinfo=timezone.utc)
REF = "receipt.md#L1"


class ProgressTests(unittest.TestCase):
    def setUp(self):
        workspace = tempfile.TemporaryDirectory()
        self.addCleanup(workspace.cleanup)
        self.root = Path(workspace.name)
        self.state = self.root / "four-runner/state"
        self.state.mkdir(parents=True)
        self.log = self.state / "EVENTS.jsonl"
        self.log.touch()
        self.dashboard = self.state / "DASHBOARD.md"
        (self.state / "VERSIONS.md").write_text("| \x60S0\x60 | \x60v1\x60 | configured |\n"
                                                "| \x60S1\x60 | \x60v1\x60 | candidate |\n")
        receipt = self.root / "receipt.md"
        receipt.write_text("# Fixture evidence\n")
        self.digest = sha256(receipt.read_bytes()).hexdigest()
        self.counter = 0

    def cli(self, action, expected=0, *args):
        process = subprocess.run([sys.executable, str(TOOL), action, "--root", str(self.root), *args],
                                 capture_output=True, text=True)
        self.assertEqual(process.returncode, expected, process.stdout + process.stderr)
        return process.stdout + process.stderr

    def append(self, event):
        with self.log.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(event) + "\n")
        return event

    def event(self, kind, status, level="shared", role="coordinator", **extra):
        self.counter += 1
        values = {
            "schema": "four_runner.event.v1", "metric_version": "v1",
            "event_id": f"e-{self.counter}", "run_id": "run-1", "timestamp": START.isoformat(),
            "record_type": kind, "level": level, "role": role, "scope_version": 1,
            "process_version": "S0", "status": status, "evidence_refs": [],
        }
        if kind in ("item", "attempt"):
            values["round_id"] = "round-1"
        return dict(values, **extra)

    def start(self, tasks=None, **extra):
        fields = dict(goal="Verify two focused game tasks", focus="games", mode="work",
                      deadline=(START + timedelta(minutes=90)).isoformat(),
                      budget={"delivery": 3, "evaluation": 24, "tokens": 1000})
        fields.update(extra)
        self.append(self.event("run", "running", **fields))
        scope = {"A1": ["C1"], "A2": ["C2"]} if tasks is None else tasks
        run_refs = {k: fields[k] for k in ("run_id", "process_version") if k in fields}
        self.append(self.event("scope", "selected", tasks=scope, **run_refs))

    def item(self, item, state, role="C", **extra):
        return self.append(self.event("item", state, "l1", role, item_id=item, **extra))

    def implement(self, item):
        self.item(item, "in_progress", "A")
        self.item(item, "implemented")

    def verify(self, item, criterion, **extra):
        passed = {"status": "passed", "evidence_refs": [REF]}
        pending = {"status": "not_run", "evidence_refs": []}
        fields = dict(criteria={criterion: passed}, evidence_refs=[REF],
                      proof={"local": passed, "integration": pending, "environment": pending,
                             "user_goal": pending}, artifacts={"receipt.md": self.digest})
        fields.update(extra)
        return self.item(item, "verified", "D", **fields)

    def attempt(self, key, purpose="delivery", activity="overhead", **extra):
        fields = dict(level="l1" if purpose == "delivery" else "l2", purpose=purpose, activity=activity,
                      attempt_id=key, resources={"tokens": {"value": 20, "source": "fixture"}})
        fields.update(extra)
        return self.append(self.event("attempt", "unknown", **fields))

    def process(self, state, role, **extra):
        return self.append(self.event("item", state, "l2", role, item_id="P1", **extra))

    def comparison(self, **extra):
        fields = dict(split="final", test_version="frozen-fixture", wins=1, losses=0,
                      both_pass=1, both_fail=0, excluded=0, variation="single pair set")
        fields.update(extra)
        return fields

    def evaluate(self, plan=4):
        self.process("hypothesis", "A")
        self.process("planned", "B", planned=plan)
        self.process("building", "C", planned=plan)
        self.process("evaluating", "D", planned=plan, completed=plan)

    def test_empty_and_visibility(self):
        self.cli("update")
        original = self.dashboard.read_bytes()
        self.assertIn("not_started", self.cli("status"))
        self.assertIn("Procesvirkning ikke målt", original.decode())
        self.assertIn("ikke beregnelig", original.decode())
        self.cli("check")
        self.assertEqual(self.dashboard.read_bytes(), original)

    def test_verified_implemented_reopened_and_scope_change(self):
        self.start()
        self.implement("A1")
        self.verify("A1", "C1")
        self.implement("A2")
        self.cli("update")
        self.assertIn("Verificeret **1/2**", self.cli("status"))
        self.item("A1", "reopened", "D", evidence_refs=[REF])
        self.assertIn("stale", self.cli("check", 1))
        self.assertIn("Verificeret **0/2**", self.cli("status"))
        self.append(self.event("scope", "selected", scope_version=2,
                               tasks={"A1": ["C1"], "A2": ["C2"], "A3": ["C3"]},
                               reason="test scope change", authorization_ref=REF))
        report = self.cli("status")
        self.assertIn("Verificeret **0/3**", report)
        self.assertIn("Scope 1 ved skift (A1, A2): verificeret 0/2", report)
        self.cli("update")
        self.cli("check")

    def test_resource_snapshot_duplicate_and_conflict(self):
        self.start()
        latest = self.attempt("t1")
        self.cli("update")
        self.append(latest)
        self.cli("check")
        self.assertIn("Globalt tokens: forbrugt 20 (1/1", self.cli("status"))
        snapshot = deepcopy(latest)
        snapshot["event_id"] = "later"
        snapshot["resources"]["tokens"]["value"] = 35
        self.append(snapshot)
        self.attempt("t2", "setup", resources={"tokens": {"value": None, "source": None}})
        report = self.cli("status")
        self.assertIn("Globalt tokens: forbrugt 35 (1/2 forsøg målt), loft 1000, rest unknown", report)
        bad = deepcopy(latest)
        bad["resources"]["tokens"]["value"] = 99
        self.append(bad)
        self.assertIn("conflicting event_id", self.cli("check", 2))

    def test_process_percentage_points_rejection_and_final_counts(self):
        self.start({})
        self.evaluate()
        self.attempt("t1", "evaluation", split="final", task_runs=4)
        self.assertNotIn("procentpoint", self.cli("status"))
        pair = self.comparison(resources={"seconds": {"baseline": 0, "candidate": 15, "pairs": 2}})
        self.process("reviewed", "D", planned=4, completed=4, evidence_refs=[REF],
                     comparison=pair, verdict="rejected", activation="inactive")
        report = self.cli("status")
        for value in ("Baseline 1/2, kandidat 2/2. Forskel +50.0 procentpoint",
                      "Dom rejected. Aktivering/rollback inactive",
                      "reduktion ikke beregnelig", "Globalt evaluation: forbrugt 4",
                      "Verificeret **0/0** (ikke beregnelig)"):
            self.assertIn(value, report)

    def test_later_run_rollback_is_separate_from_comparison(self):
        self.start({}, process_version="S1")
        self.process("reviewed", "coordinator", process_version="S1",
                     planned=4, completed=4, evidence_refs=[REF],
                     comparison=self.comparison(), verdict="validated_for_scope",
                     activation="rolled_back", promotion={"trial_run_id": "older", "from_version": "S0",
                     "to_version": "S1", "authorization_ref": REF, "rollback_ref": REF})
        report = self.cli("status")
        self.assertIn("Aktivering/rollback rolled\\_back", report)
        self.assertIn("Senere L1-effekt kræver egne receipts", report)

    def test_log_invalid_is_visible_and_read_only_until_update(self):
        self.cli("update")
        original = self.dashboard.read_bytes()
        self.log.write_text("{bad json\n")
        raw = self.log.read_bytes()
        self.assertIn("invalid / stale", self.cli("status", 2))
        self.cli("check", 2)
        self.assertEqual(self.dashboard.read_bytes(), original)
        self.cli("update", 2)
        self.assertIn("invalid / stale", self.dashboard.read_text())
        self.assertEqual(self.log.read_bytes(), raw)

    def test_rejects_negative_nonfinite_and_noninteger_counters(self):
        for value in (-1, float("inf"), float("nan"), 1.5, True):
            with self.subTest(value=value):
                self.log.write_text("")
                self.start()
                self.attempt("bad", resources={"tokens": {"value": value, "source": "fixture"}})
                self.assertIn("invalid / stale", self.cli("status", 2))

    def test_rejects_verification_without_evidence_and_unscoped_refs(self):
        self.start()
        self.implement("A1")
        self.verify("A1", "C1", evidence_refs=[])
        self.assertIn("verified task requires Judge", self.cli("status", 2))
        self.log.write_text("")
        self.start()
        self.item("A1", "new", "A", evidence_refs=["../forbidden"])
        self.assertIn("repository-relative path", self.cli("status", 2))

    def test_shared_holdout_rejects_results_before_review(self):
        self.start({})
        self.process("hypothesis", "A")
        self.process("planned", "B", planned=4)
        self.process("building", "C", planned=4)
        self.process("evaluating", "D", planned=4, completed=2, comparison=self.comparison())
        self.assertIn("results stay private", self.cli("status", 2))

    def test_partition_scope_and_terminal_run(self):
        self.start()
        target = self.state / "runs/run-1.jsonl"
        target.parent.mkdir()
        self.log.rename(target)
        self.log.touch()
        self.cli("update", 0, "--run", "run-1")
        self.cli("check")
        self.assertIn("run-1", self.cli("status"))
        self.log = target
        self.append(self.event("run", "completed"))
        report = self.cli("status")
        self.assertIn("S0 / run-1 / scope 1. completed", report)
        self.assertIn("Trenddækning", report)
        self.item("A1", "new", "A")
        self.assertIn("terminal run is closed", self.cli("status", 2))

    def test_setup_and_eval_attempts_do_not_count_as_delivery(self):
        self.start({"A1": ["C1"]})
        self.attempt("setup-1", "setup")
        self.attempt("evaluation-1", "evaluation", "baseline", split="development")
        report = self.cli("status")
        self.assertIn("Verificeret **0/1**", report)
        self.assertIn("Globalt delivery: forbrugt 0", report)
        self.assertIn("Globalt evaluation: forbrugt 1", report)

    def test_investigation_only_cannot_dispatch_experiment(self):
        self.start({}, mode="investigate_only")
        self.process("hypothesis", "A")
        self.assertIn("P1: hypothesis", self.cli("status"))
        self.process("planned", "B", planned=4)
        self.assertIn("outside investigate_only", self.cli("status", 2))


if __name__ == "__main__":
    unittest.main()
