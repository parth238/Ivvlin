#!/usr/bin/env python3
"""Regression check: a depleted Anthropic balance must not abort Vaani."""

from __future__ import annotations

import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WORKFLOW = Path(os.environ.get("VAANI_WORKFLOW_JSON", ROOT.parent.parent / "assets" / "Vaani.json"))


def main() -> None:
    workflow = json.loads(WORKFLOW.read_text())
    by_name = {node["name"]: node for node in workflow["nodes"]}
    for name in ("Claude API - Analyze Reply", "Claude API - Generate Message"):
        assert by_name[name].get("onError") == "continueRegularOutput", name
    print("OK Anthropic credit fallback: Vaani continues to the safe WhatsApp reply")


if __name__ == "__main__":
    main()
