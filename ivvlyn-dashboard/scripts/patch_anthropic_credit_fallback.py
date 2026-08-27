#!/usr/bin/env python3
"""Keep Vaani responsive when Anthropic rejects a request for insufficient credit.

The downstream WhatsApp sender already supplies a short safe holding reply when
``reply_text`` is empty.  These nodes must therefore continue on their regular
output instead of aborting the workflow before it reaches that sender.
"""

from __future__ import annotations

from copy import deepcopy


ANTHROPIC_NODES = ("Claude API - Analyze Reply", "Claude API - Generate Message")


def patch_anthropic_credit_fallback(workflow: dict) -> dict:
    workflow = deepcopy(workflow)
    for node in workflow.get("nodes", []):
        if node.get("name") in ANTHROPIC_NODES:
            node["onError"] = "continueRegularOutput"
    return workflow

