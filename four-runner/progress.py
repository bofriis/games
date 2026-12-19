"""Validate one local Four Runner event partition and render its status."""

import argparse
from datetime import datetime
from hashlib import sha256
from html import escape
import json
from math import isfinite
from pathlib import Path, PurePosixPath
import re
import sys
from tempfile import NamedTemporaryFile
from urllib.parse import quote

SCHEMA = "four_runner.event.v1"
METRIC = "v1"
ROLE = ("coordinator", "A", "B", "C", "D")
ACCEPTANCE = ("local", "integration", "environment", "user_goal")
PROOF_STATUS = ("passed", "failed", "not_run", "blocked")
RESOURCE = ("seconds", "tokens", "calls", "cost_dkk")
BUDGET = ("delivery", "evaluation", "revision", "wall_seconds", *RESOURCE)
TERMINAL = ("completed", "stopped", "exhausted")
RUN_FLOW = {
    None: ("running",),
    "running": ("running", "checkpoint", "paused", "blocked", *TERMINAL),
    "checkpoint": ("checkpoint", "running", "paused", "blocked", *TERMINAL),
    "paused": ("paused", "running", "blocked", "stopped", "exhausted"),
    "blocked": ("blocked", "running", "paused", "stopped", "exhausted"),
}
TASK_FLOW = {
    None: ("new", "in_progress", "blocked", "disproved", "deferred"),
    "new": ("in_progress", "blocked", "disproved", "deferred"),
    "in_progress": ("implemented", "blocked", "disproved", "deferred"),
    "implemented": ("verified", "reopened", "blocked"),
    "verified": ("reopened",),
    "reopened": ("in_progress", "implemented", "blocked", "disproved", "deferred"),
    "blocked": ("in_progress", "implemented", "reopened", "disproved", "deferred"),
    "deferred": ("new", "in_progress", "disproved"),
    "disproved": ("reopened",),
}
PROCESS_FLOW = {
    None: ("hypothesis", "reviewed"),
    "hypothesis": ("planned", "reviewed"),
    "planned": ("building", "reviewed"),
    "building": ("evaluating", "reviewed"),
    "evaluating": ("reviewed",),
    "reviewed": ("reviewed",),
}
BASE = frozenset(("schema", "metric_version", "event_id", "run_id", "timestamp",
                  "record_type", "level", "role", "scope_version", "process_version",
                  "status", "evidence_refs"))


def require(condition, message):
    if not condition:
        raise ValueError(message)


def fields(obj, required=(), optional=()):
    require(isinstance(obj, dict), "expected an object")
    missing = set(required) - obj.keys()
    unexpected = obj.keys() - set(required) - set(optional)
    require(not missing and not unexpected,
            f"missing fields {sorted(missing)}, unexpected fields {sorted(unexpected)}")


def ident(value):
    require(isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,79}", value),
            f"invalid ID {value!r}")
    return value


def choice(value, options, label):
    require(isinstance(value, str) and value in options, f"invalid {label}: {value!r}")


def string(value, label):
    require(isinstance(value, str) and value.strip() and not re.search(r"[\x00-\x1f\x7f-\x9f]", value),
            f"{label} must be a nonempty single line without control characters")


def number(value, label, integer=False, nullable=False):
    if value is None and nullable:
        return
    valid = type(value) is int or (type(value) is float and not integer and isfinite(value))
    require(valid and value >= 0, f"{label} must be finite and nonnegative")


def timestamp(value):
    string(value, "timestamp")
    require("T" in value, "timestamp must include date and time")
    stamp = datetime.fromisoformat(value)
    require(stamp.utcoffset() is not None, "timestamp needs a timezone")
    return stamp


def scoped_path(root, filename):
    target = root / filename
    require(target.resolve().is_relative_to(root), f"path escapes repository: {filename}")
    return target


def evidence(root, refs):
    require(isinstance(refs, list), "evidence_refs must be a list")
    for ref in refs:
        string(ref, "evidence ref")
        name, sep, line = ref.partition("#")
        parts = PurePosixPath(name).parts
        require(parts and not any(part in (".", "..") for part in name.split("/")) and
                not name.startswith("/") and not re.search(r"[:\\\x00-\x1f]", name),
                f"evidence must be a repository-relative path: {ref}")
        target = scoped_path(root, name)
        require(target.is_file(), f"missing evidence: {ref}")
        if sep:
            require(re.fullmatch(r"L[1-9][0-9]*", line), f"invalid evidence line: {ref}")
            with target.open(encoding="utf-8") as handle:
                require(any(i == int(line[1:]) for i, _ in enumerate(handle, 1)),
                        f"missing evidence line: {ref}")


def unique_ids(values):
    require(isinstance(values, list), "expected an array of IDs")
    require(len(set(map(ident, values))) == len(values), "duplicate ID in array")


def object_pairs(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, f"duplicate JSON key {key}")
        result[key] = value
    return result


def nonfinite(value):
    raise ValueError(f"non-finite JSON value: {value}")


def canonical(event):
    return json.dumps(event, sort_keys=True, allow_nan=False, separators=(",", ":"))


def read_versions(path):
    versions = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        match = re.fullmatch(r"\| \x60([\w.-]+)\x60 \| \x60([\w.-]+)\x60 \| .+ \|", line)
        if match:
            name, metric = match.groups()
            require(name not in versions, f"duplicate process version {name}")
            versions[ident(name)] = ident(metric)
    require(versions, "missing process version registry")
    return versions


def validate_budget(budget):
    fields(budget, optional=BUDGET)
    for key, value in budget.items():
        number(value, key, integer=key in ("delivery", "evaluation", "revision", "tokens", "calls"),
               nullable=True)


def validate_next(step):
    fields(step, ("role", "item_id", "action", "blocker"), ("decision",))
    choice(step["role"], ROLE, "next role")
    if step["item_id"] is not None:
        ident(step["item_id"])
    for key in ("action", "blocker", "decision"):
        if step.get(key) is not None:
            string(step[key], key)


def validate_proof(root, proof):
    fields(proof, ("status", "evidence_refs"), ("owner", "resume"))
    choice(proof["status"], PROOF_STATUS, "proof status")
    evidence(root, proof["evidence_refs"])
    if proof["status"] in ("passed", "failed"):
        require(proof["evidence_refs"], "passed or failed proof needs evidence")
    if proof["status"] == "blocked":
        require({"owner", "resume"} <= proof.keys(), "blocked proof needs owner and resume")
    for key in ("owner", "resume"):
        if key in proof:
            string(proof[key], key)


def paired_counts(comparison):
    return sum(comparison[key] for key in ("wins", "losses", "both_pass", "both_fail"))


def validate_comparison(data, completed):
    fields(data, ("split", "test_version", "wins", "losses", "both_pass", "both_fail",
                  "excluded", "variation"), ("resources",))
    choice(data["split"], ("final", "shadow", "development"), "split")
    for key in ("test_version", "variation"):
        string(data[key], key)
    for key in ("wins", "losses", "both_pass", "both_fail", "excluded"):
        number(data[key], key, integer=True)
    total = paired_counts(data)
    require(2 * (total + data["excluded"]) <= completed, "comparison exceeds completed evaluations")
    resources = data.get("resources", {})
    fields(resources, optional=RESOURCE)
    for key, measurement in resources.items():
        fields(measurement, ("baseline", "candidate", "pairs"))
        number(measurement["pairs"], "covered pairs", integer=True)
        require(measurement["pairs"] <= total, "resource coverage exceeds valid pairs")
        for condition in ("baseline", "candidate"):
            number(measurement[condition], key, nullable=True, integer=key in ("tokens", "calls"))
            require(measurement["pairs"] or measurement[condition] is None,
                    "measured values require coverage")


class Ledger:
    def __init__(self, root, versions, expected_run):
        self.root = root
        self.versions = versions
        self.expected_run = expected_run
        self.events = {}
        self.start = self.last = self.run = self.scope = self.next = self.verified = None
        self.history = []
        self.items = {}
        self.attempts = {}

    def add(self, event):
        require(isinstance(event, dict) and BASE <= event.keys(), "missing common event fields")
        key = ident(event["event_id"])
        if key in self.events:
            require(canonical(self.events[key]) == canonical(event), f"conflicting event_id {key}")
            return
        canonical(event)
        require(event["schema"] == SCHEMA and event["metric_version"] == METRIC,
                "unsupported event schema or metric_version")
        for field in ("run_id", "process_version"):
            ident(event[field])
        require(self.versions.get(event["process_version"]) == METRIC, "unregistered process version")
        if self.expected_run is not None:
            require(event["run_id"] == self.expected_run, "event belongs to another partition")
        at = timestamp(event["timestamp"])
        choice(event["record_type"], ("run", "scope", "item", "attempt"), "record_type")
        choice(event["level"], ("shared", "l1", "l2"), "level")
        choice(event["role"], ROLE, "role")
        number(event["scope_version"], "scope_version", integer=True)
        require(event["scope_version"] > 0, "scope_version must start at 1")
        string(event["status"], "status")
        if "round_id" in event:
            ident(event["round_id"])
        if "note" in event:
            string(event["note"], "note")
        if "next" in event:
            validate_next(event["next"])
        evidence(self.root, event["evidence_refs"])
        if self.start:
            for field in ("run_id", "process_version"):
                require(event[field] == self.start[field], f"{field} changed mid-run")
            require(at >= timestamp(self.start["timestamp"]), "event predates run start")
            require(self.run["status"] not in TERMINAL, "terminal run is closed")
        else:
            require(event["record_type"] == "run", "first event must start the run")
        if event["record_type"] != "scope":
            expected = self.scope["scope_version"] if self.scope else 1
            require(event["scope_version"] == expected, "event uses an inactive scope version")
        if event["record_type"] in ("item", "attempt"):
            require(self.scope is not None, "record requires a selected scope")
            require("round_id" in event, "record requires a round_id")
        before = self.run["status"] if self.run else None
        if before in ("paused", "blocked"):
            require(event["record_type"] == "run", "resume run before recording work")
        if self.start and self.start["mode"] == "investigate_only":
            require(event["role"] != "C", "Builder is outside investigate_only")
            require(not (event["record_type"] == "attempt" and event.get("purpose") == "evaluation"),
                    "experiment is outside investigate_only")
            if event["record_type"] == "item":
                require(event["status"] not in ("implemented", "planned", "building", "evaluating", "verified") and
                        not event.get("comparison") and event.get("activation", "inactive") == "inactive",
                        "implementation or experiment is outside investigate_only")
        if event["record_type"] == "run":
            self.add_run(event)
        elif event["record_type"] == "scope":
            self.add_scope(event)
        elif event["record_type"] == "item":
            self.add_item(event)
        else:
            self.add_attempt(event)
        if "next" in event:
            self.next = event["next"]
        self.events[key] = self.last = event

    def add_run(self, event):
        require(event["level"] == "shared" and event["role"] == "coordinator",
                "run events belong to the shared coordinator")
        previous = self.run["status"] if self.run else None
        require(event["status"] in RUN_FLOW.get(previous, ()), "invalid run transition")
        optional = ("round_id", "note", "next")
        if self.start is None:
            fields(event, BASE | {"goal", "focus", "mode", "deadline", "budget"},
                   (*optional, "round_budget"))
            for key in ("goal", "focus"):
                string(event[key], key)
            choice(event["mode"], ("work", "investigate_only"), "mode")
            require(timestamp(event["deadline"]) > timestamp(event["timestamp"]),
                    "deadline must follow start")
            validate_budget(event["budget"])
            validate_budget(event.get("round_budget", {}))
            self.start = event
        else:
            fields(event, BASE, optional)
            if event["status"] in ("blocked", "stopped", "exhausted", "paused"):
                require(event.get("note"), "stop or pause requires a reason")
        self.run = event

    def add_scope(self, event):
        require((event["level"], event["role"], event["status"]) ==
                ("shared", "coordinator", "selected"), "invalid scope owner or status")
        fields(event, BASE | {"tasks"}, ("round_id", "reason", "authorization_ref"))
        require(isinstance(event["tasks"], dict), "scope tasks must be an object")
        criteria = []
        for key, ids in event["tasks"].items():
            ident(key)
            unique_ids(ids)
            criteria.extend(ids)
        unique_ids(criteria)
        old_version = self.scope["scope_version"] if self.scope else 0
        require(event["scope_version"] == old_version + 1, "scope versions must advance by one")
        if self.scope:
            string(event.get("reason"), "scope change reason")
            evidence(self.root, [event.get("authorization_ref")])
            self.history.append((self.scope, self.delivery_counts()))
        else:
            require(not ({"reason", "authorization_ref"} & event.keys()),
                    "scope change metadata requires a previous scope")
        self.scope = event

    def add_item(self, event):
        require(event["level"] in ("l1", "l2"), "items need a runner level")
        key = (event["level"], ident(event.get("item_id")))
        prior = self.items.get(key)
        optional = ("note", "next")
        required = BASE | {"round_id", "item_id"}
        if key[0] == "l1":
            fields(event, required, (*optional, "criteria", "proof", "artifacts",
                                     "regressions", "false_completions"))
            self.validate_task(event, prior)
        else:
            fields(event, required, (*optional, "planned", "completed", "verdict",
                                     "activation", "comparison", "promotion"))
            self.validate_process(event, prior)
        self.items[key] = event

    def validate_task(self, event, prior):
        state = event["status"]
        previous = prior["status"] if prior else None
        require(state == previous or state in TASK_FLOW.get(previous, ()), "invalid task transition")
        if state in ("implemented", "verified"):
            require(event["item_id"] in self.scope["tasks"], "task outcome is outside selected scope")
        for key in ("regressions", "false_completions"):
            evidence(self.root, event.get(key, []))
        proof = event.get("proof", {})
        fields(proof, optional=ACCEPTANCE)
        for value in proof.values():
            validate_proof(self.root, value)
        criteria = event.get("criteria", {})
        require(isinstance(criteria, dict), "criteria must be an object")
        for key, value in criteria.items():
            ident(key)
            validate_proof(self.root, value)
        artifacts = event.get("artifacts", {})
        require(isinstance(artifacts, dict), "artifacts must be an object")
        evidence(self.root, list(artifacts))
        for digest in artifacts.values():
            require(isinstance(digest, str) and re.fullmatch(r"[0-9a-f]{64}", digest),
                    "artifact SHA-256 must be lowercase hex")
        if state == "verified":
            require(event["role"] == "D" and event["evidence_refs"] and artifacts,
                    "verified task requires Judge, evidence and artifact hashes")
            require(set(proof) == set(ACCEPTANCE) and proof["local"]["status"] == "passed",
                    "verified task requires all proof levels and a local pass")
            selected = set(self.scope["tasks"][event["item_id"]])
            require(selected and set(criteria) == selected and all(
                value["status"] == "passed" for value in criteria.values()),
                "verified task requires a pass on every agreed criterion")
            self.verified = event

    def validate_process(self, event, prior):
        state = event["status"]
        previous = prior["status"] if prior else None
        require(state == previous or state in PROCESS_FLOW.get(previous, ()),
                "invalid process transition")
        for name in ("planned", "completed"):
            if name in event:
                number(event[name], name, integer=True)
        planned, completed = event.get("planned", 0), event.get("completed", 0)
        require(completed <= planned, "evaluation completions exceed plan")
        if prior:
            require(completed >= prior.get("completed", 0), "completed evaluations cannot decrease")
            if prior["status"] in ("building", "evaluating", "reviewed"):
                require(planned == prior.get("planned", 0), "frozen evaluation plan changed")
        if state != "reviewed":
            require(not ({"verdict", "activation", "comparison", "promotion"} & event.keys()),
                    "evaluation results stay private until review")
            phase_owner = {"hypothesis": "A", "planned": "B", "building": "C", "evaluating": "D"}
            require(event["role"] == phase_owner[state], "wrong role for process phase")
            if state == "evaluating":
                require(not event["evidence_refs"] and not ({"note", "next"} & event.keys()),
                        "shared evaluation phase carries neutral counts only")
            return
        choice(event.get("verdict"), ("rejected", "inconclusive", "validated_for_scope"), "verdict")
        choice(event.get("activation"), ("inactive", "active", "rolled_back"), "activation")
        require(event["evidence_refs"], "review needs evidence")
        if "comparison" in event:
            validate_comparison(event["comparison"], completed)
        trial = event.get("comparison", {})
        if event["verdict"] == "validated_for_scope":
            require(trial.get("split") == "final" and completed == planned and paired_counts(trial),
                    "validation requires completed final comparison with valid pairs")
        if event["activation"] == "inactive":
            require(event["role"] == "D" and "promotion" not in event,
                    "inactive review belongs to Judge")
            if event["verdict"] == "validated_for_scope":
                require(previous == "evaluating" or (
                    previous == "reviewed" and prior["verdict"] == "validated_for_scope"),
                    "validation requires the evaluation phase")
            if previous == "reviewed":
                require(all(event.get(key) == prior.get(key) for key in ("verdict", "comparison", "activation")),
                        "reviewed trial is immutable")
            return
        require(event["role"] == "coordinator" and event["verdict"] == "validated_for_scope",
                "activation or rollback requires coordinator and validated verdict")
        promotion = event.get("promotion")
        fields(promotion, ("trial_run_id", "from_version", "to_version", "authorization_ref",
                           "rollback_ref"))
        require(ident(promotion["trial_run_id"]) != event["run_id"] and
                not prior, "versions only change at a later run boundary")
        require(all(earlier["record_type"] in ("run", "scope") or
                    earlier.get("activation") in ("active", "rolled_back")
                    for earlier in self.events.values()),
                "activation or rollback must precede new work")
        old, new = ident(promotion["from_version"]), ident(promotion["to_version"])
        require(old != new and old in self.versions and new == event["process_version"],
                "promotion must link known old and currently pinned versions")
        evidence(self.root, [promotion["authorization_ref"], promotion["rollback_ref"]])

    def add_attempt(self, event):
        fields(event, BASE | {"round_id", "attempt_id", "purpose", "activity", "resources"},
               ("item_id", "split", "retry_of", "note", "task_runs"))
        require(event["level"] != "shared" or event["activity"] == "overhead",
                "shared attempts are overhead only")
        key = ident(event["attempt_id"])
        choice(event["purpose"], ("delivery", "evaluation", "setup"), "attempt purpose")
        choice(event["activity"], ("build", "baseline", "candidate", "revision", "overhead"), "activity")
        choice(event["status"], ("running", "passed", "failed", "unknown"), "attempt status")
        require(event["activity"] == "overhead" or
                event["purpose"] == ("delivery" if event["activity"] == "build" else "evaluation"),
                "activity does not match purpose")
        if event["activity"] in ("build", "revision"):
            require(event["role"] == "C", "build and revision attempts belong to Builder")
        if "item_id" in event:
            ident(event["item_id"])
            if event["activity"] == "build":
                require(event["item_id"] in self.scope["tasks"] and event["level"] == "l1",
                        "delivery attempt is outside selected scope")
        elif event["activity"] == "build":
            raise ValueError("delivery build needs a selected task ID")
        if "retry_of" in event:
            retry = ident(event["retry_of"])
            require(retry in self.attempts and retry != key, "retry must link a previous attempt")
        if "split" in event:
            choice(event["split"], ("development", "shadow", "final"), "split")
            require(event["purpose"] == "evaluation", "split is for evaluations")
            if event["split"] == "final":
                require("item_id" not in event and event["status"] in ("running", "unknown") and
                        event["activity"] == "overhead" and not event["evidence_refs"] and
                        "note" not in event and "retry_of" not in event,
                        "shared final attempts carry neutral data only")
        if "task_runs" in event:
            require(event.get("split") == "final", "neutral task count is only for the final split")
            number(event["task_runs"], "final task runs", integer=True)
        values = event["resources"]
        fields(values, optional=RESOURCE)
        for name, measurement in values.items():
            fields(measurement, ("value", "source"))
            number(measurement["value"], name, nullable=True, integer=name in ("tokens", "calls"))
            if measurement["value"] is not None or measurement["source"] is not None:
                string(measurement["source"], "measurement source")
        before = self.attempts.get(key)
        if before:
            fixed = ("purpose", "activity", "level", "role", "round_id", "scope_version",
                     "item_id", "split", "retry_of")
            require(all(event.get(name) == before.get(name) for name in fixed), "attempt identity changed")
            require(before["status"] in ("running", "unknown") or event["status"] == before["status"],
                    "attempt terminal outcome changed")
            require(event.get("task_runs", 0) >= before.get("task_runs", 0),
                    "neutral task count decreased")
            for name, earlier in before["resources"].items():
                later = values.get(name, {}).get("value")
                if earlier["value"] is not None:
                    require(later is not None and later >= earlier["value"], "attempt counter decreased")
        self.attempts[key] = event

    def delivery_counts(self):
        scope = self.scope
        tasks = scope["tasks"] if scope else {}
        applicable = {task: self.items.get(("l1", task), {}) for task in tasks}
        verified = [task for task, event in applicable.items() if event.get("status") == "verified"
                    and set(event["criteria"]) == set(tasks[task])]
        criteria = sum(len(ids) for ids in tasks.values())
        passed = sum(
            event.get("status") not in ("reopened", "disproved", "deferred") and
            event.get("criteria", {}).get(key, {}).get("status") == "passed"
            for task, ids in tasks.items() for key in ids for event in (applicable[task],)
        )
        return (scope["scope_version"] if scope else None, len(verified), len(tasks), passed, criteria)


def load_ledger(root, path, versions, expected_run):
    ledger = Ledger(root, versions, expected_run)
    with path.open(encoding="utf-8") as handle:
        for i, line in enumerate(handle, 1):
            try:
                event = json.loads(line, object_pairs_hook=object_pairs, parse_constant=nonfinite)
                ledger.add(event)
            except ValueError as exc:
                raise ValueError(f"{path.name}:{i}: {exc}") from exc
    return ledger


def text(value):
    if value is None:
        return "unknown"
    return re.sub(r"([\\\[\]_*|\x60])", r"\\\1", escape(str(value), quote=False))


def refs(event):
    return ", ".join(f"[{text(ref)}](../../{quote(ref, safe='/#')})"
                     for ref in event.get("evidence_refs", ())) or "ingen ref"


def percent(numerator, denominator):
    return f"{100 * (numerator / denominator):.1f} %" if denominator else "ikke beregnelig"


def resource_totals(attempts):
    totals = {}
    for key in RESOURCE:
        values = [event["resources"].get(key, {}).get("value") for event in attempts]
        known = [number for number in values if number is not None]
        total = sum(known) if known else None
        require(not isinstance(total, float) or isfinite(total), f"non-finite total for {key}")
        totals[key] = (total, len(known), len(values))
    return totals


def efforts(attempts, elapsed):
    totals = resource_totals(attempts)
    work = {
        "delivery": sum(event["activity"] == "build" for event in attempts),
        "evaluation": sum(event.get("task_runs", int(event["activity"] in ("baseline", "candidate")))
                          for event in attempts),
        "revision": sum(event["activity"] == "revision" for event in attempts),
        "wall_seconds": elapsed,
    }
    work.update({key: value for key, (value, _, _) in totals.items()})
    return work, totals


def display_comparison(event):
    c = event.get("comparison")
    if c is None:
        return ["- Procesvirkning ikke målt."]
    total = paired_counts(c)
    baseline = c["both_pass"] + c["losses"]
    candidate = c["both_pass"] + c["wins"]
    delta = f"{100 * ((candidate - baseline) / total):+.1f} procentpoint" if total else "ikke beregnelig"
    lines = [
        f"- Baseline {baseline}/{total}, kandidat {candidate}/{total}. Forskel {delta}.",
        f"- {c['wins']} gevinster, {c['losses']} tab, {c['excluded']} eksklusioner. "
        f"Split {text(c['split'])}, testversion {text(c['test_version'])}. Variation {text(c['variation'])}.",
    ]
    for key in RESOURCE:
        metric = c.get("resources", {}).get(key, {})
        base, cand = metric.get("baseline"), metric.get("candidate")
        if base is not None and base > 0 and cand is not None:
            delta = percent(base - cand, base)
        else:
            delta = "ikke beregnelig"
        lines.append(f"- {key}: baseline {text(base)}, kandidat {text(cand)}, "
                     f"reduktion {delta}. Dækning {metric.get('pairs', 0)}/{total} par.")
    lines.append("- Sammenligningen dokumenterer forsøgets udfald. Senere L1-effekt kræver egne receipts.")
    return lines


def render_dashboard(ledger, source_name, source_ref, generated):
    header = [
        f"<!-- four-runner-source {source_name} -->",
        f"<!-- generated {generated.isoformat()} -->",
        "",
        "# Four Runner · fremdrift",
        "",
        f"Kilde [{source_name}]({source_ref}). Genereret {generated.isoformat()}.",
        "",
    ]
    if ledger.events:
        fingerprint = sha256("\n".join(map(canonical, ledger.events.values())).encode()).hexdigest()
        header[5] += f" Eventdigest {fingerprint}."
    if ledger.start is None:
        versions = ", ".join(f"{key}/{value}" for key, value in ledger.versions.items())
        return "\n".join(header + [
            "**not_started · opsat — ingen kørsel startet**",
            "",
            f"- Registreret baseline {versions}. Faktisk run-version, mål, scope og seneste hændelse er ukendte.",
            "- Niveau 1. Ingen valgte opgaver. Leveranceprocent ikke beregnelig.",
            "- Niveau 2. Ingen registrerede kørselsdata. Procesvirkning ikke målt.",
            "- Ressourcer og budget er unknown.",
            "- Ingen aktive roller. Næste handling er en konkret bestilling.",
            "",
        ])
    start, last, run = ledger.start, ledger.last, ledger.run
    started, last_time = timestamp(start["timestamp"]), timestamp(last["timestamp"])
    status = "sidst rapporteret running" if run["status"] == "running" else run["status"]
    now = max(generated, started)
    asof = min(now, max(started, timestamp(run["timestamp"]))) if run["status"] in TERMINAL else now
    age = max(0, int((generated - last_time).total_seconds()))
    elapsed = int((asof - started).total_seconds())
    original = ledger.history[0][0] if ledger.history else (ledger.scope or {})
    scope, verified, selected, passed, criteria = ledger.delivery_counts()
    lines = [
        f"**Run {text(start['run_id'])} · {text(start['process_version'])}/{METRIC} · {status}**",
        "",
        f"- Mål {text(start['goal'])}. Fokus {text(start['focus'])}. Tilstand {text(start['mode'])}.",
        f"- Oprindelig scopeversion {text(original.get('scope_version'))}. Aktuel scopeversion {text(scope)}.",
        f"- Start {start['timestamp']}. Deadline {start['deadline']}. Sidste runstatus {run['timestamp']}.",
        f"- Seneste hændelse {text(last['event_id'])} ved {last['timestamp']}. "
        f"Kildealder ved generering {age} s. {refs(last)}.",
    ]
    if ledger.verified:
        check = ledger.verified
        current = ledger.items[("l1", check["item_id"])]
        applicable = (current["status"] == "verified" and
                      set(current["criteria"]) == set((ledger.scope or {}).get("tasks", {}).get(check["item_id"], ())))
        flag = "aktuel" if applicable else "historisk"
        lines.append(f"- Senest registrerede D-verifikation ({flag}) {text(check['item_id'])} "
                     f"ved {check['timestamp']}. {refs(check)}.")
    else:
        lines.append("- Senest registrerede D-verifikation er unknown.")
    if ledger.scope and ledger.scope.get("reason"):
        lines.append(f"- Aktuel scopeændring {text(ledger.scope['reason'])}. "
                     f"{refs({'evidence_refs': [ledger.scope['authorization_ref']]})}.")
    lines += ["", "## Niveau 1 · leverance", "",
              f"Verificeret **{verified}/{selected}** ({percent(verified, selected)}). "
              f"Beståede acceptkriterier **{passed}/{criteria}** ({percent(passed, criteria)})."]
    if ledger.history:
        for previous, (version, v, n, p, c) in ledger.history:
            ids = ", ".join(text(task) for task in previous["tasks"]) or "ingen opgaver"
            lines.append(f"- Scope {version} ved skift ({ids}): verificeret {v}/{n}, acceptkriterier {p}/{c}.")
    tasks = ledger.scope["tasks"] if ledger.scope else {}
    selected_states = []
    for key, criteria_ids in tasks.items():
        event = ledger.items.get(("l1", key), {})
        state = event.get("status", "new")
        if state == "verified" and set(event["criteria"]) != set(criteria_ids):
            state = "reopened"
        selected_states.append(state)
    lines.append("- Valgte: " + ", ".join(
        f"{state} {selected_states.count(state)}" for state in
        ("new", "in_progress", "implemented", "verified", "blocked", "reopened")))
    all_l1 = [item for (level, _), item in ledger.items.items() if level == "l1"]
    for state in ("disproved", "deferred"):
        found = [text(item["item_id"]) for item in all_l1 if item["status"] == state]
        lines.append(f"- {state}: {len(found)}" + (f" ({', '.join(found)})" if found else ""))
    for (task, ids), state in zip(tasks.items(), selected_states):
        item = ledger.items.get(("l1", task), {})
        proof = item.get("proof", {}) if state != "reopened" else {}
        proofs = ", ".join(f"{key} {proof.get(key, {}).get('status', 'not_run')}"
                           for key in ACCEPTANCE)
        checks = ", ".join(text(key) for key in ids) if ids else "ikke fastlagt"
        lines.append(f"- {text(task)} ({state}). Kriterier {checks}. "
                     f"Acceptniveauer {proofs}. {refs(item)}.")
        for key, result in proof.items():
            if result["status"] == "blocked":
                lines.append(f"  - {key}: ejer {text(result['owner'])}, genoptagelse {text(result['resume'])}.")
        for key in ("regressions", "false_completions"):
            recorded = item.get(key)
            outcome = refs({"evidence_refs": recorded}) if recorded else ("0 registreret" if recorded == [] else "unknown")
            lines.append(f"  - {key}: {outcome}.")
    lines += ["", "## Niveau 2 · proces", ""]
    processes = [item for (level, _), item in ledger.items.items() if level == "l2"]
    if not processes:
        lines += ["- Ingen registrerede L2-events i denne partition. Det afgrænser dækningen.",
                  "- Procesvirkning ikke målt."]
    for item in processes:
        lines.append(f"- {text(item['item_id'])}: {item['status']}. Evalueringskørsler "
                     f"{item.get('completed', 0)}/{item.get('planned', 'unknown')}.")
        if item["status"] == "reviewed":
            lines.append(f"- Dom {text(item['verdict'])}. Aktivering/rollback {text(item['activation'])}. {refs(item)}.")
            lines.extend(display_comparison(item))
        else:
            lines.append("- Slutevalueringens udfald er endnu ikke rapporteret.")
    all_attempts = list(ledger.attempts.values())
    work, totals = efforts(all_attempts, elapsed)
    evaluation_attempts = [at for at in all_attempts if at["purpose"] == "evaluation"]
    eval_totals = resource_totals(evaluation_attempts)
    lines += ["", "## Budget og næste handling", "",
              f"- {len(all_attempts)} forsøg, {sum('retry_of' in at for at in all_attempts)} retries. "
              f"Resttid ved opgørelse {max(0, int((timestamp(start['deadline']) - asof).total_seconds()))} s."]
    for key in BUDGET:
        used, limit = work[key], start["budget"].get(key)
        coverage = ""
        if key in RESOURCE:
            _, known, count = totals[key]
            coverage = f" ({known}/{count} forsøg målt)"
            if known < count:
                used = None
        remaining = limit - used if limit is not None and used is not None else "unknown"
        lines.append(f"- Globalt {key}: forbrugt {text(work[key])}{coverage}, loft {text(limit)}, rest {remaining}.")
    round_id = next((event["round_id"] for event in reversed(ledger.events.values())
                     if "round_id" in event), None)
    if start.get("round_budget"):
        round_attempts = [at for at in all_attempts if at["round_id"] == round_id]
        round_work, round_totals = efforts(round_attempts, None)
        for key, limit in start["round_budget"].items():
            used = round_work[key]
            if key in RESOURCE and round_totals[key][1] < round_totals[key][2]:
                used = None
            remaining = limit - used if limit is not None and used is not None else "unknown"
            lines.append(f"- Runde {text(round_id)} {key}: forbrugt {text(used)}, loft {text(limit)}, rest {remaining}.")
    for key, (total, known, count) in eval_totals.items():
        lines.append(f"- Forsøgsomkostning {key}: {text(total)} ({known}/{count} forsøg målt).")
    step = ledger.next or {}
    lines += [f"- Senest registreret rolle {text(last['role'])}, handling {text(last['record_type'])} "
              f"{text(last['status'])}. {text(last.get('note'))}.",
              f"- Næste ejer {text(step.get('role'))}, opgave {text(step.get('item_id'))}, "
              f"handling {text(step.get('action'))}.",
              f"- Blocker {text(step.get('blocker') or (run.get('note') if run['status'] == 'blocked' else None))}. "
              f"Brugerbeslutning {text(step.get('decision'))}."]
    lines += ["", "## Trenddækning", "",
              f"Denne partition dækker {start['timestamp']} til {last['timestamp']}."]
    if run["status"] in TERMINAL:
        lines += [f"- {text(start['process_version'])} / {text(start['run_id'])} / scope {text(scope)}. "
                  f"{run['status']}, {verified}/{selected} verificeret, {passed}/{criteria} kriterier, "
                  f"{elapsed} s registreret vægtid. {refs(run)}."]
    else:
        lines.append("- En afsluttet trendrække kræver en terminal runstatus.")
    return "\n".join(header + lines + [""])


def atomic_write(path, contents):
    temp_path = None
    try:
        with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as handle:
            temp_path = Path(handle.name)
            handle.write(contents)
        temp_path.replace(path)
    finally:
        if temp_path and temp_path.exists():
            temp_path.unlink()


def compatible(saved, ledger, source, relative):
    match = re.search(r"^<!-- generated (.+) -->$", saved, re.M)
    if not match:
        return False
    try:
        generated = timestamp(match[1])
    except ValueError:
        return False
    return saved == render_dashboard(ledger, source, relative, generated)


def main(argv=None):
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("action", choices=("status", "update", "check"))
    cli.add_argument("--run", help="select one run partition")
    cli.add_argument("--root", type=Path, default=Path(__file__).resolve().parent.parent,
                     help="local project or fixture root")
    args = cli.parse_args(argv)
    root = args.root.resolve()
    now = datetime.now().astimezone()
    dashboard = None
    source = None
    try:
        state = scoped_path(root, "four-runner/state")
        dashboard = scoped_path(root, state / "DASHBOARD.md")
        saved = dashboard.read_text(encoding="utf-8") if dashboard.exists() else ""
        source = args.run
        if source is None and saved:
            match = re.match(r"<!-- four-runner-source (.+) -->\n", saved)
            require(match, "dashboard source marker invalid; choose --run explicitly to recover")
            source = match[1]
        run = None if source in (None, "EVENTS.jsonl") else ident(source)
        require(not (args.run and run is None), "reserved run ID")
        source = run or "EVENTS.jsonl"
        relative = f"runs/{run}.jsonl" if run else "EVENTS.jsonl"
        path = scoped_path(root, state / relative)
        versions = read_versions(scoped_path(root, state / "VERSIONS.md"))
        ledger = load_ledger(root, path, versions, run)
        report = render_dashboard(ledger, source, relative, now)
        current = compatible(saved, ledger, source, relative)
        if args.action == "status":
            if not current:
                print("Published dashboard stale or showing a different partition; current source follows.",
                      file=sys.stderr)
            print(report, end="")
        elif args.action == "update":
            if not current:
                atomic_write(dashboard, report)
            print(f"Dashboard current for {source}")
        elif current:
            print(f"OK: event schema, transitions, references, arithmetic and dashboard for {source}")
        else:
            print(f"stale: dashboard differs for {source}; run update for this source", file=sys.stderr)
            return 1
        return 0
    except (ValueError, OSError, UnicodeError) as exc:
        print(f"invalid / stale: {exc}", file=sys.stderr)
        if args.action == "update" and dashboard is not None and source:
            try:
                safe_source = "EVENTS.jsonl" if source == "EVENTS.jsonl" else ident(source)
                atomic_write(dashboard, f"<!-- four-runner-source {safe_source} -->\n"
                             f"<!-- generated {now.isoformat()} -->\n\n"
                             f"# Four Runner · fremdrift\n\n**invalid / stale**\n\n{text(exc)}\n")
            except (OSError, ValueError) as write_error:
                print(f"stale marker could not be written: {write_error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
