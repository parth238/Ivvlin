#!/usr/bin/env python3
"""All SSP CTWA prefills must match Vaani engagement gate routing."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CFG = json.loads((ROOT / "ctwa-prefill-config.json").read_text(encoding="utf-8"))
MATCH_JS = ROOT / "ctwa-prefill-match.js"


def _node(fn: str, *args) -> dict:
    payload = json.dumps({"fn": fn, "args": args})
    script = (
        f"const m = require({json.dumps(str(MATCH_JS))});\n"
        f"const p = {payload};\n"
        "const fn = m[p.fn];\n"
        "console.log(JSON.stringify(fn(...p.args)));\n"
    )
    out = subprocess.check_output(["node", "-e", script], text=True).strip()
    return json.loads(out)


def test_all_exact_prefills_match() -> None:
    for entry in CFG:
        prefill = entry["prefill"]
        hit = _node("matchCtwaPrefill", prefill, CFG)
        assert hit, f"no match for exact prefill: {prefill!r}"
        assert hit["slug"] == entry["slug"], (prefill, hit)
        assert hit["project"] == entry["project"], (prefill, hit)


def test_all_configured_projects_route_vaani() -> None:
    """Every active Zepto CTWA prefill must enter Vaani, then re-enter as a normal reply."""
    for entry in CFG:
        route = _node(
            "routeCtwaGate",
            entry["prefill"],
            CFG,
            {"hasLead": False, "vaaniManaged": False},
        )
        assert route["route"] == "lead_capture", route
        assert route["reason"] == "ctwa_allowlist", route
        assert route["match"]["slug"] == entry["slug"], route
        assert route["match"]["project"] == entry["project"], route

        reengage = _node(
            "routeCtwaGate",
            entry["prefill"],
            CFG,
            {"hasLead": True, "vaaniManaged": True},
        )
        assert reengage["route"] == "incoming_reply", reengage
        assert reengage["reason"] == "ctwa_reengagement_reply", reengage


def test_unknown_phone_not_ctwa() -> None:
    route = _node("routeCtwaGate", "Hi, random message", CFG, {"hasLead": False, "vaaniManaged": False})
    assert route["route"] == "silent"
    assert route["reason"] == "unknown_phone_not_ctwa"


def main() -> int:
    test_all_exact_prefills_match()
    test_all_configured_projects_route_vaani()
    test_unknown_phone_not_ctwa()
    print(f"OK ctwa-allowlist ({len(CFG)} prefills)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
