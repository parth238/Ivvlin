#!/usr/bin/env python3
"""Safely replay failed Zoho syncs directly through Zoho's upsert API.

The latest meaningful failed Zoho result per lead is retried once. Already-linked
leads are skipped, and Phone remains the Zoho duplicate key, making retries
idempotent. The replay also writes the approved universal source/project labels.
Run with --dry-run first; use --execute only after reviewing the count.
"""

from __future__ import annotations

import argparse
import json
import os
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load_env() -> None:
    for raw in (ROOT / ".env.local").read_text(encoding="utf-8").splitlines():
        raw = raw.strip()
        if raw and not raw.startswith("#") and "=" in raw:
            key, value = raw.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def request(method: str, url: str, *, headers: dict[str, str], body: object | None = None) -> object:
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    with urllib.request.urlopen(req, timeout=30) as response:
        raw = response.read().decode()
    return json.loads(raw) if raw else {}


def supabase_headers() -> dict[str, str]:
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    return {"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"}


def supabase_url(path: str, query: dict[str, str] | None = None) -> str:
    base = os.environ["NEXT_PUBLIC_SUPABASE_URL"].rstrip("/") + "/rest/v1/" + path
    return base if not query else base + "?" + urllib.parse.urlencode(query, safe="(),.*")


def zoho_token() -> str:
    form = urllib.parse.urlencode({
        "refresh_token": os.environ["ZOHO_REFRESH_TOKEN"],
        "client_id": os.environ["ZOHO_CLIENT_ID"],
        "client_secret": os.environ["ZOHO_CLIENT_SECRET"],
        "grant_type": "refresh_token",
    }).encode()
    req = urllib.request.Request(
        os.environ.get("ZOHO_ACCOUNTS_DOMAIN", "https://accounts.zoho.in").rstrip("/") + "/oauth/v2/token",
        data=form,
        method="POST",
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    with urllib.request.urlopen(req, timeout=30) as response:
        token = json.loads(response.read().decode()).get("access_token", "")
    if not token:
        raise RuntimeError("Zoho token refresh returned no access token")
    return str(token)


def failed_lead_ids() -> set[str]:
    rows = request("GET", supabase_url("sync_logs", {
        "select": "lead_id,status,error_message",
        "integration": "ilike.*zoho*",
        "order": "created_at.desc",
        "limit": "1000",
    }), headers=supabase_headers())
    # Results are newest first. Only the latest meaningful outcome decides if a
    # lead is unsynced; a historical failure followed by success is healthy.
    latest: dict[str, dict] = {}
    for row in rows if isinstance(rows, list) else []:
        lead_id = str(row.get("lead_id") or "").strip()
        if lead_id and lead_id not in latest:
            latest[lead_id] = row
    return {
        lead_id
        for lead_id, row in latest.items()
        if str(row.get("status") or "").strip().lower() in {"failed", "error"}
    }


PROJECTS = (
    ("brokers", "Brokers Form"),
    ("riyasat", "Riyasat Mahal"),
    ("maharaja", "Maharaja"),
    ("king estate", "Maharaja"),
    ("oracle", "Oracle City"),
    ("luxuria", "Luxuria"),
    ("virasat", "The Grand Virasat"),
    ("one street", "Singapore One Street"),
    ("onestreet", "Singapore One Street"),
    ("marina", "Singapore Marina"),
    ("miracle", "Singapore Miracle"),
)


def canonical_source(*values: object) -> str:
    raw = " ".join(str(v or "") for v in values).lower()
    if "ctwa" in raw or "click to whatsapp" in raw:
        return "WhatsApp CTWA"
    if any(x in raw for x in ("meta", "facebook", "instagram", "leadgen", "lead form")):
        return "Meta Lead Form"
    return "WhatsApp"


def canonical_project(*values: object) -> str:
    raw = " ".join(str(v or "") for v in values).lower()
    for pattern, label in PROJECTS:
        if pattern in raw:
            return label
    return ""


def fetch_leads(ids: set[str]) -> list[dict]:
    out: list[dict] = []
    ordered = sorted(ids)
    for start in range(0, len(ordered), 80):
        group = ordered[start:start + 80]
        rows = request("GET", supabase_url("leads", {
            "select": "lead_id,name,phone,email,primary_project_name,property_interest,primary_source,source,stage,status,zoho_lead_id,message",
            "lead_id": "in.(" + ",".join(group) + ")",
        }), headers=supabase_headers())
        out.extend(rows if isinstance(rows, list) else [])
    return out


def record_for(lead: dict) -> dict:
    name = str(lead.get("name") or "WhatsApp Lead").strip() or "WhatsApp Lead"
    words = name.split()
    last_name = words[-1] if words else "WhatsApp Lead"
    project = canonical_project(lead.get("primary_project_name"), lead.get("property_interest"), lead.get("message")) or str(lead.get("primary_project_name") or lead.get("property_interest") or "").strip()
    record = {
        "Last_Name": last_name,
        "Phone": str(lead.get("phone") or "").strip(),
        "Lead_Source": canonical_source(lead.get("primary_source"), lead.get("source")),
        "Description": "\n".join([
            "Vaani Zoho replay after authentication outage",
            f"Lead ID: {lead['lead_id']}",
            f"Project: {project or 'Not specified'}",
            f"Stage: {lead.get('stage') or 'new'}",
            f"Status: {lead.get('status') or 'new'}",
        ]),
    }
    if len(words) > 1:
        record["First_Name"] = " ".join(words[:-1])
    if lead.get("email"):
        record["Email"] = str(lead["email"]).strip()
    return record


def main() -> int:
    load_env()
    ap = argparse.ArgumentParser()
    ap.add_argument("--execute", action="store_true")
    args = ap.parse_args()
    candidates = failed_lead_ids()
    candidate_leads = fetch_leads(candidates)
    linked = [x for x in candidate_leads if str(x.get("zoho_lead_id") or "").strip()]
    no_phone = [x for x in candidate_leads if not str(x.get("zoho_lead_id") or "").strip() and not str(x.get("phone") or "").strip()]
    leads = [x for x in candidate_leads if not str(x.get("zoho_lead_id") or "").strip() and str(x.get("phone") or "").strip()]
    print(json.dumps({
        "currently_failed_lead_ids": len(candidates),
        "eligible_for_replay": len(leads),
        "already_linked": len(linked),
        "missing_phone": len(no_phone),
        "mode": "execute" if args.execute else "dry-run",
    }))
    if not args.execute:
        return 0

    token = zoho_token()
    crm = os.environ.get("ZOHO_CRM_API_DOMAIN", "https://www.zohoapis.in").rstrip("/") + "/crm/v2/Leads/upsert"
    zoho_headers = {"Authorization": f"Zoho-oauthtoken {token}", "Content-Type": "application/json"}
    ok = failed = 0
    for lead in leads:
        try:
            result = request("POST", crm, headers=zoho_headers, body={"data": [record_for(lead)], "duplicate_check_fields": ["Phone"], "trigger": ["workflow"]})
            row = (result.get("data") or [{}])[0] if isinstance(result, dict) else {}
            zoho_id = str((row.get("details") or {}).get("id") or row.get("id") or "").strip()
            if row.get("code") not in ("SUCCESS", "DUPLICATE_DATA") and row.get("status") != "success":
                raise RuntimeError(str(row))
            project = canonical_project(lead.get("primary_project_name"), lead.get("property_interest"), lead.get("message"))
            patch = {"zoho_lead_id": zoho_id, "primary_source": canonical_source(lead.get("primary_source"), lead.get("source"))}
            if project:
                patch.update({"primary_project_name": project, "property_interest": project})
            request("PATCH", supabase_url("leads", {"lead_id": "eq." + str(lead["lead_id"])}), headers={**supabase_headers(), "Prefer": "return=minimal"}, body=patch)
            request("POST", supabase_url("sync_logs"), headers={**supabase_headers(), "Prefer": "return=minimal"}, body={"lead_id": lead["lead_id"], "integration": "zoho", "action_type": "upsert", "event_type": "replay_upsert", "status": "success", "error_message": "", "zoho_lead_id": zoho_id, "payload": json.dumps({"zoho_via": "auth_outage_replay"})})
            ok += 1
            print(f"OK {lead['lead_id']} → {zoho_id}")
        except Exception as exc:
            failed += 1
            print(f"FAIL {lead['lead_id']}: {exc}")
        time.sleep(0.12)
    print(json.dumps({"success": ok, "failed": failed, "total": len(leads)}))
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
