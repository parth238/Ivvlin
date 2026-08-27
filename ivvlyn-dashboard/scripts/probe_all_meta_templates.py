#!/usr/bin/env python3
"""
Probe all project-specific Meta templates from docs/whatsapp-templates-ssp-meta.md
with image header and exact variable count detection.
"""
from __future__ import annotations

import json
import re
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOC_PATH = ROOT / "docs" / "whatsapp-templates-ssp-meta.md"


def load_env() -> dict[str, str]:
    env: dict[str, str] = {}
    p = ROOT / ".env.local"
    if p.is_file():
        for line in p.read_text().splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"')
    return env


def send_interakt(api_key: str, phone: str, name: str, body_vals: list[str], header_url: str | None = None) -> dict:
    url = "https://api.interakt.ai/v1/public/message/"
    payload = {
        "countryCode": "+91",
        "phoneNumber": phone,
        "type": "Template",
        "template": {
            "name": name,
            "languageCode": "en",
            "bodyValues": body_vals,
        }
    }
    if header_url:
        payload["template"]["headerValues"] = [header_url]

    headers = {
        "Authorization": f"Basic {api_key}",
        "Content-Type": "application/json",
    }
    req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"), headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return {"ok": True, "status": resp.status, "data": data}
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(err_body)
        except Exception:
            parsed = {"raw": err_body}
        return {"ok": False, "status": e.code, "error": parsed}
    except Exception as e:
        return {"ok": False, "status": 0, "error": str(e)}


def test_template_smart(api_key: str, phone: str, name: str) -> dict:
    header_img = "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80"
    base_vals = ["Harshit", "Singapore Miracle", "Premium Option", "Indore", "Vijay Nagar", "Special Offer"]

    # First attempt: 4 vars + header
    res = send_interakt(api_key, phone, name, base_vals[:4], header_url=header_img)
    if res["ok"]:
        return {"ok": True, "status": 201, "expected_vars": 4, "has_header": True, "res_id": res["data"].get("id")}

    err_msg = str(res.get("error", {}).get("message", ""))
    
    # Case: Template not found at all
    if "No approved template found" in err_msg:
        return {"ok": False, "status": 404, "error_type": "not_approved_in_interakt", "message": err_msg}

    # Case: Expected different number of values
    m = re.search(r"expected number of values are (\d+)", err_msg)
    if m:
        needed = int(m.group(1))
        res2 = send_interakt(api_key, phone, name, base_vals[:needed], header_url=header_img)
        if res2["ok"]:
            return {"ok": True, "status": 201, "expected_vars": needed, "has_header": True, "res_id": res2["data"].get("id")}
        return {"ok": False, "status": res2["status"], "error_type": "var_count_error", "message": res2.get("error", {}).get("message")}

    # Case: Template doesn't take a header
    if "header" in err_msg.lower():
        res3 = send_interakt(api_key, phone, name, base_vals[:2], header_url=None)
        if res3["ok"]:
            return {"ok": True, "status": 201, "expected_vars": 2, "has_header": False, "res_id": res3["data"].get("id")}
        m2 = re.search(r"expected number of values are (\d+)", str(res3.get("error", {}).get("message", "")))
        if m2:
            needed = int(m2.group(1))
            res4 = send_interakt(api_key, phone, name, base_vals[:needed], header_url=None)
            if res4["ok"]:
                return {"ok": True, "status": 201, "expected_vars": needed, "has_header": False, "res_id": res4["data"].get("id")}

    return {"ok": False, "status": res["status"], "error_type": "other", "message": err_msg}


def main() -> None:
    env = load_env()
    api_key = env.get("INTERAKT_API_KEY", "")
    target_phone = "6265447844"

    md_text = DOC_PATH.read_text(encoding="utf-8")
    sec_regex = re.compile(r"##\s+(?:\d+\.\s+)?`([a-zA-Z0-9_-]+)`")
    names = []
    seen = set()
    for m in sec_regex.finditer(md_text):
        n = m.group(1).strip()
        if n not in seen:
            seen.add(n)
            names.append(n)

    print(f"Loaded {len(names)} unique templates from docs/whatsapp-templates-ssp-meta.md")
    print(f"Shooting and smart-probing against +91 {target_phone}...\n")

    results = []
    for i, name in enumerate(names, start=1):
        res = test_template_smart(api_key, target_phone, name)
        results.append({"name": name, **res})
        
        status_tag = "✅ APPROVED & SENT" if res["ok"] else "❌ NOT SYNCED / ERROR"
        details = f"[Vars: {res.get('expected_vars')}, Header: {res.get('has_header')}, ID: {res.get('res_id')}]" if res["ok"] else f"[{res.get('error_type')}: {res.get('message')}]"
        print(f"[{i:03d}/{len(names):03d}] {status_tag} | {name:<35} | {details}")
        time.sleep(0.3)

    print("\n" + "=" * 90)
    print("DETAILED BREAKDOWN BY PROJECT TRACK:")
    print("=" * 90)

    def get_track(n: str) -> str:
        if "cold_miracle" in n: return "1. Singapore Miracle (Cold Leads 1-10)"
        if "onestreet" in n: return "2. Singapore One Street (Commercial 1-10)"
        if "miracle_commercial" in n: return "3. Singapore Miracle (Commercial 1-10)"
        if "miracle_residential" in n: return "4. Singapore Miracle (Residential 1-10)"
        if "marina_commercial" in n: return "5. Singapore Marina (Commercial 1-10)"
        if "marina_residential" in n: return "6. Singapore Marina (Residential 1-10)"
        if "oracle" in n: return "7. Singapore Oracle City (Plots 1-10)"
        if "virasat" in n: return "8. The Grand Virasat (Plots 1-9)"
        if "maharaja" in n: return "9. King Estate Maharaja (Plots 1-10)"
        if "luxuria" in n: return "10. Singapore Luxuria (Plots 1-10)"
        if "visit_confirmed" in n or "site_visit" in n: return "11. Site Visit Booking & Lifecycle"
        if "sales" in n: return "12. Salesperson Team Alerts"
        return "13. Core Welcome / Other"

    grouped = {}
    for r in results:
        grouped.setdefault(get_track(r["name"]), []).append(r)

    for track_name in sorted(grouped.keys()):
        items = grouped[track_name]
        passed = [x for x in items if x["ok"]]
        failed = [x for x in items if not x["ok"]]
        print(f"\n📂 {track_name} — ({len(passed)}/{len(items)} Active on Interakt)")
        for p in passed:
            print(f"   ✅ {p['name']:<35} -> Active ({p['expected_vars']} vars, Header: {p['has_header']})")
        for f in failed:
            print(f"   ❌ {f['name']:<35} -> {f['message']}")

    total_active = sum(1 for r in results if r["ok"])
    total_missing = len(results) - total_active
    print("\n" + "=" * 90)
    print(f"FINAL RESULT: {total_active} Active & Approved on Interakt | {total_missing} Missing / Needs Sync in Interakt")
    print("=" * 90)


if __name__ == "__main__":
    main()
