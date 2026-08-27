#!/usr/bin/env python3
"""
Patch all n8n nodes interacting with Supabase `leads` table to use `ivvlin_lead_id`
instead of non-existent `lead_id` column.
"""

from __future__ import annotations
import json
import re
import sys
from copy import deepcopy
from pathlib import Path


def patch_workflow(wf: dict) -> dict:
    patched = deepcopy(wf)
    nodes = patched.get("nodes", [])

    for n in nodes:
        name = n.get("name")
        p = n.get("parameters", {})

        # 1. Prep Persist Lead Request
        if name == "Prep Persist Lead Request":
            code = p.get("jsCode", "")
            # replace body.lead_id with body.ivvlin_lead_id
            code = code.replace("body.lead_id = j.lead_id;", "body.ivvlin_lead_id = j.lead_id || j.ivvlin_lead_id || ('L-' + Math.floor(100000 + Math.random() * 900000));\n  delete body.lead_id;")
            code = code.replace("url = supabase + '/rest/v1/leads?lead_id=eq.'", "url = supabase + '/rest/v1/leads?ivvlin_lead_id=eq.'")
            p["jsCode"] = code

        # 2. Check Zoho Lead in Supabase
        if name == "Check Zoho Lead in Supabase":
            url = p.get("url", "")
            if "&select=id,lead_id," in url:
                p["url"] = url.replace("&select=id,lead_id,", "&select=id,lead_id:ivvlin_lead_id,")

        # 3. Check Zoho Push Lead in Supabase
        if name == "Check Zoho Push Lead in Supabase":
            url = p.get("url", "")
            if "&select=id,lead_id," in url:
                p["url"] = url.replace("&select=id,lead_id,", "&select=id,lead_id:ivvlin_lead_id,")

        # 4. Create Lead from Zoho
        if name == "Create Lead from Zoho":
            body = p.get("jsonBody", "")
            body = body.replace("return { lead_id: leadId,", "return { ivvlin_lead_id: leadId,")
            p["jsonBody"] = body

        # 5. Create Push Lead in Supabase
        if name == "Create Push Lead in Supabase":
            body = p.get("jsonBody", "")
            body = body.replace('"lead_id": "ZP-"', '"ivvlin_lead_id": "ZP-"')
            p["jsonBody"] = body

        # 6. Format Thread for Claude
        if name == "Format Thread for Claude":
            code = p.get("jsCode", "")
            code = code.replace("&select=id,lead_id&limit=3", "&select=id,lead_id:ivvlin_lead_id&limit=3")
            p["jsCode"] = code

        # 7. Log Interakt Webhook Message
        if name == "Log Interakt Webhook Message":
            code = p.get("jsCode", "")
            code = code.replace("&select=id,lead_id&limit=1", "&select=id,lead_id:ivvlin_lead_id&limit=1")
            p["jsCode"] = code

        # 8. Prep Zoho Backfill
        if name == "Prep Zoho Backfill":
            code = p.get("jsCode", "")
            code = code.replace("url: base + '/rest/v1/leads?lead_id=eq.'", "url: base + '/rest/v1/leads?' + (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(leadId) ? 'id=eq.' : 'ivvlin_lead_id=eq.')")
            p["jsCode"] = code

        # 9. Prep Zoho Interakt CRM
        if name == "Prep Zoho Interakt CRM":
            code = p.get("jsCode", "")
            code = code.replace("select=lead_id,primary_project_name", "select=lead_id:ivvlin_lead_id,primary_project_name")
            p["jsCode"] = code

        # 10. Patch Lead Zoho ID
        if name == "Patch Lead Zoho ID":
            code = p.get("jsCode", "")
            code = code.replace("url: base + '/rest/v1/leads?lead_id=eq.' + encodeURIComponent(leadId)", "url: base + '/rest/v1/leads?' + (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(leadId) ? 'id=eq.' : 'ivvlin_lead_id=eq.') + encodeURIComponent(leadId)")
            p["jsCode"] = code

        # 11. Process Visit Action
        if name == "Process Visit Action":
            code = p.get("jsCode", "")
            code = code.replace("url: `${supabaseUrl}/rest/v1/leads?lead_id=eq.${encodeURIComponent(lid)}&select=*&limit=1`", "url: `${supabaseUrl}/rest/v1/leads?ivvlin_lead_id=eq.${encodeURIComponent(lid)}&select=*&limit=1`")
            p["jsCode"] = code

    return patched


if __name__ == "__main__":
    src = Path("/tmp/wf-live-before-lead-id-fix.json")
    if not src.is_file():
        print(f"Error: {src} not found")
        sys.exit(1)

    wf = json.loads(src.read_text(encoding="utf-8"))
    patched = patch_workflow(wf)
    
    dst = Path("/tmp/wf-live-after-lead-id-fix.json")
    dst.write_text(json.dumps(patched, indent=2), encoding="utf-8")
    print(f"Saved patched workflow to {dst}")
