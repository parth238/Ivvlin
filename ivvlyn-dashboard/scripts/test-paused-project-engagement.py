#!/usr/bin/env python3
"""Regression checks for the Vaani project and Zepto CTWA engagement gates."""

from __future__ import annotations

import json
import os
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WORKFLOW = Path(os.environ.get("VAANI_WORKFLOW_JSON", ROOT.parent.parent / "assets" / "Vaani.json"))


def run_node(code: str) -> dict:
    out = subprocess.check_output(["node", "-e", code], text=True).strip()
    return json.loads(out)


def test_new_lead_gate() -> None:
    workflow = json.loads(WORKFLOW.read_text())
    node = next(n for n in workflow["nodes"] if n["name"] == "Check New Lead Project Engagement")
    js = node["parameters"]["jsCode"]
    for label, row, expected in [
        ("Normal CTWA Miracle", {"primary_project_name": "Singapore Miracle", "primary_source": "WhatsApp CTWA"}, True),
        ("Normal Meta One Street", {"primary_project_name": "Singapore One Street", "primary_source": "Meta Lead Form"}, True),
        ("Virasat without Zepto", {"primary_project_name": "The Grand Virasat"}, False),
        ("Marina without Zepto", {"primary_project_name": "Singapore Marina"}, False),
        ("Riyasat Mahal without Zepto", {"primary_project_name": "Riyasat Mahal"}, False),
        ("Oracle City", {"primary_project_name": "Singapore Oracle City", "source": "#zepto"}, False),
        ("Maharaja without Zepto", {"primary_project_name": "King Estate Maharaja"}, False),
        ("Marina Zepto", {"primary_project_name": "Singapore Marina", "source": "#zepto"}, True),
        ("Marina stored Zepto prefill", {"primary_project_name": "Marina", "primary_source": "WhatsApp", "message": "Interested in Marina #Zepto"}, True),
        ("One Street stored Zepto prefill", {"primary_project_name": "Singapore One Street", "primary_source": "WhatsApp", "message": "Interested in One Street #OneStreet #Zepto"}, True),
        ("Miracle stored Zepto prefill", {"primary_project_name": "Singapore Miracle", "primary_source": "WhatsApp", "message": "Interested in Miracle #Miracle #Zepto"}, True),
        ("Grand Virasat stored Zepto prefill", {"primary_project_name": "The Grand Virasat", "primary_source": "WhatsApp", "message": "Interested in Grand Virasat #GrandVirasat #Zepto"}, True),
        ("Riyasat Mahal stored Zepto prefill", {"primary_project_name": "Riyasat Mahal", "primary_source": "WhatsApp", "message": "Interested in Riyasat Mahal #RiyasatMahal #Zepto"}, True),
        ("Maharaja stored Zepto prefill", {"primary_project_name": "Maharaja", "primary_source": "WhatsApp", "message": "Interested in Maharaja #Maharaja #Zepto"}, True),
        ("Luxuria stored Zepto prefill", {"primary_project_name": "Luxuria", "primary_source": "WhatsApp", "message": "Interested in Luxuria #Luxuria #Zepto"}, True),
        ("Riyasat Mahal non-Zepto remains paused", {"primary_project_name": "Riyasat Mahal", "primary_source": "WhatsApp", "message": "Interested in Riyasat Mahal"}, False),
        ("Virasat Zepto", {"primary_project_name": "The Grand Virasat", "primary_source": "#zepto"}, True),
        ("Riyasat Mahal Zepto", {"primary_project_name": "Riyasat Mahal", "source": "#zepto"}, True),
        ("Maharaja Zepto", {"primary_project_name": "King Estate Maharaja", "source": "#zepto"}, True),
        ("Luxuria Zepto", {"primary_project_name": "Luxuria", "source": "#zepto"}, True),
        ("brokers", {"form_kind": "brokers", "project_slug": "brokers-form"}, False),
        ("Organic Miracle is not Vaani", {"primary_project_name": "Miracle", "primary_source": "WhatsApp"}, False),
    ]:
        harness = (
            f"const input={json.dumps(row)};"
            "global.$input={first:()=>({json:input})};"
            "global.$=(name)=>({first:()=>({json:input})});"
            f"const out=(()=>{{{js}}})()[0].json;console.log(JSON.stringify(out));"
        )
        got = run_node(harness)
        assert got["vaani_engagement_allowed"] is expected, (label, got)


def test_router_policy() -> None:
    workflow = json.loads(WORKFLOW.read_text())
    js = next(n for n in workflow["nodes"] if n["name"] == "Vaani Engagement Router")["parameters"]["jsCode"]
    cases = [
        ("normal One Street CTWA", "Interested in One Street, send me details #onestreet", "ctwa_whatsapp", "One Street", True),
        ("normal Marina CTWA", "Interested in Marina, send me details #marina", "ctwa_whatsapp", "Marina", False),
        ("Zepto Marina CTWA", "Interested in Marina, Share the brochure and location #Marina #Zepto", "#zepto", "Marina", True),
        ("Zepto Virasat CTWA", "Interested in Grand Virasat, Share the brochure and location #GrandVirasat #Zepto", "#zepto", "The Grand Virasat", True),
        ("Meta Miracle", "Meta Lead Form submission", "meta_lead_form", "Miracle", True),
        ("Meta Marina", "Meta Lead Form submission", "meta_lead_form", "Marina", False),
    ]
    for label, text, source, project, managed in cases:
        ev = {"text": text, "message_body": text, "source": source, "ad_project": project, "channel": "whatsapp", "sid": "919999999999", "messaging_provider": "interakt"}
        harness = (
            f"const input={{hasLead:false,leadRow:{{}}}}; const ev={json.dumps(ev)};"
            "global.$input={first:()=>({json:input})};"
            "global.$=(name)=>({first:()=>({json:ev})});"
            f"const out=(()=>{{{js}}})()[0].json;console.log(JSON.stringify(out));"
        )
        got = run_node(harness)
        assert got["vaani_route"] == "lead_capture", (label, got)
        assert got["vaani_managed"] is managed, (label, got)
        assert got["source"] == source, (label, got)


def test_followup_policy() -> None:
    workflow = json.loads(WORKFLOW.read_text())
    js = next(n for n in workflow["nodes"] if n["name"] == "Smart Action Calculator")["parameters"]["jsCode"]
    now = "2026-08-12T00:00:00.000Z"
    cases = [
        ("normal One Street", {"vaani_managed": True, "primary_source": "ctwa_whatsapp", "primary_project_name": "One Street"}, "whatsapp_properties"),
        ("Zepto Marina", {"vaani_managed": True, "primary_source": "#zepto", "primary_project_name": "Marina"}, "whatsapp_properties"),
        ("normal Marina", {"vaani_managed": True, "primary_source": "ctwa_whatsapp", "primary_project_name": "Marina"}, "none"),
        ("unmanaged Miracle", {"vaani_managed": False, "primary_source": "ctwa_whatsapp", "primary_project_name": "Miracle"}, "none"),
    ]
    for label, row, expected in cases:
        lead = {"follow_up_step": 1, "status": "new", "score": 25, "created_at": "2026-08-11T18:00:00.000Z", "mode": "ai", **row}
        harness = (
            f"const input=[{{json:{json.dumps(lead)}}}]; global.$input={{all:()=>input}};"
            f"const out=(()=>{{{js}}})();console.log(JSON.stringify(out[0].json));"
        )
        got = run_node(harness)
        assert got["action_needed"] == expected, (label, got)


def test_workflow_keeps_crm_paths() -> None:
    workflow = json.loads(WORKFLOW.read_text())
    con = workflow["connections"]
    assert any(x["node"] == "Prep Zoho New Lead" for x in con["Persist Lead - Supabase"]["main"][0])
    allowed = con["New Lead Project Engagement Allowed?"]["main"][0]
    assert {x["node"] for x in allowed} == {"Claude API - Generate Message", "New Lead for Notify?"}
    assert con["New Lead Project Engagement Allowed?"]["main"][1][0]["node"] == "Skip New Lead Engagement - Paused Project"
    assert "project_not_vaani_active" in next(
        n for n in workflow["nodes"] if n["name"] == "Check Vaani Managed WF3"
    )["parameters"]["jsCode"]


def main() -> None:
    test_new_lead_gate()
    test_router_policy()
    test_followup_policy()
    test_workflow_keeps_crm_paths()
    print("OK project allowlist: CRM/Zoho preserved; Vaani enabled for seven Zepto CTWAs")


if __name__ == "__main__":
    main()
