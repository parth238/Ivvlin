#!/usr/bin/env python3
"""
Shoot all 109+ project-specific SSP Meta templates from docs/whatsapp-templates-ssp-meta.md
to 6265447844 via Interakt and report exact status and errors per project track.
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


def parse_templates_from_md(md_text: str) -> list[dict]:
    sec_regex = re.compile(r"##\s+(?:\d+\.\s+)?`([a-zA-Z0-9_-]+)`([\s\S]*?)(?=(?:\n##\s+)|\Z)")
    templates = []
    seen = set()

    for m in sec_regex.finditer(md_text):
        name = m.group(1).strip()
        body = m.group(2)
        if name in seen:
            continue
        seen.add(name)

        # Extract sample values if available
        sample_match = re.search(r"### COPY → Meta sample values([\s\S]*?)(?=(?:\n###)|\Z)", body)
        sample_text = sample_match.group(1) if sample_match else ""

        vars_dict = {}
        var_regex = re.compile(r"\*\*\{\{(\d+)\}\}\*\*\s+`([^`]+)`")
        for vm in var_regex.finditer(sample_text):
            idx = int(vm.group(1)) - 1
            vars_dict[idx] = vm.group(2).strip()

        # Count variables in body {{1}}, {{2}}
        curly_matches = re.findall(r"\{\{(\d+)\}\}", body)
        max_var = max([int(x) for x in curly_matches], default=0)

        # Fallback values if missing
        vars_list = []
        for i in range(max_var):
            if i in vars_dict:
                vars_list.append(vars_dict[i])
            else:
                if i == 0:
                    vars_list.append("Harshit")
                elif i == 1:
                    vars_list.append("Singapore Miracle")
                elif i == 2:
                    vars_list.append("2 BHK / 3 BHK")
                elif i == 3:
                    vars_list.append("https://maps.google.com/?q=Singapore+Marina+Indore")
                else:
                    vars_list.append("Indore")

        # Determine track/project
        track = "General / Core"
        if "cold_miracle" in name:
            track = "Miracle — Cold"
        elif "miracle_commercial" in name:
            track = "Miracle — Hot Commercial"
        elif "miracle_residential" in name:
            track = "Miracle — Hot Residential"
        elif "onestreet" in name:
            track = "One Street — Hot Commercial"
        elif "oracle" in name:
            track = "Oracle City — Hot Plots"
        elif "virasat" in name:
            track = "The Grand Virasat — Hot Plots"
        elif "maharaja" in name:
            track = "Maharaja — Hot Plots"
        elif "luxuria" in name:
            track = "Luxuria — Hot Plots"
        elif "marina_commercial" in name:
            track = "Marina — Hot Commercial"
        elif "marina_residential" in name:
            track = "Marina — Hot Residential"
        elif "visit_confirmed" in name or "site_visit" in name:
            track = "Site Visit Confirmation & Reminders"
        elif "sales" in name:
            track = "Sales Team Alerts"

        templates.append({
            "name": name,
            "track": track,
            "var_count": max_var,
            "sample_values": vars_list
        })

    return templates


def send_interakt_template(api_key: str, phone: str, template_name: str, body_values: list[str]) -> dict:
    url = "https://api.interakt.ai/v1/public/message/"
    payload = {
        "countryCode": "+91",
        "phoneNumber": phone,
        "type": "Template",
        "template": {
            "name": template_name,
            "languageCode": "en",
            "bodyValues": body_values,
        }
    }
    headers = {
        "Authorization": f"Basic {api_key}",
        "Content-Type": "application/json",
    }
    req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"), headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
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


def main() -> None:
    env = load_env()
    api_key = env.get("INTERAKT_API_KEY", "")
    target_phone = "6265447844"

    if not api_key:
        print("ERROR: INTERAKT_API_KEY missing")
        return

    md_text = DOC_PATH.read_text(encoding="utf-8")
    templates = parse_templates_from_md(md_text)

    print(f"Loaded {len(templates)} unique templates from {DOC_PATH.name}")
    print(f"Shooting all to: +91 {target_phone}\n")

    results = []
    
    for i, t in enumerate(templates, start=1):
        name = t["name"]
        track = t["track"]
        vals = t["sample_values"]

        # Sanitize single-line values for Interakt rules (no tabs/newlines)
        clean_vals = [re.sub(r"[\r\n\t]+", " ", str(v)).strip() for v in vals]

        res = send_interakt_template(api_key, target_phone, name, clean_vals)
        ok = res["ok"]
        status = res["status"]
        err_data = res.get("error") or {}
        err_msg = ""
        if not ok:
            err_msg = err_data.get("message") or err_data.get("result") or str(err_data)

        results.append({
            "name": name,
            "track": track,
            "ok": ok,
            "status": status,
            "error_msg": err_msg,
            "response_id": (res.get("data") or {}).get("id")
        })

        mark = "✅ PASS" if ok else f"❌ FAIL ({status})"
        print(f"[{i:03d}/{len(templates):03d}] {mark} | {track:<35} | {name:<30} {f'— {err_msg}' if err_msg else ''}")
        
        # Brief pause between calls
        time.sleep(0.35)

    print("\n" + "=" * 80)
    print("SUMMARY BY PROJECT / TRACK:")
    print("=" * 80)

    tracks = {}
    for r in results:
        tracks.setdefault(r["track"], []).append(r)

    for tr_name, items in sorted(tracks.items()):
        passed = [x for x in items if x["ok"]]
        failed = [x for x in items if not x["ok"]]
        print(f"\n📁 {tr_name} ({len(passed)}/{len(items)} passed):")
        for p in passed:
            print(f"   ✅ {p['name']:<32} [ID: {p['response_id']}]")
        for f in failed:
            print(f"   ❌ {f['name']:<32} -> {f['error_msg']}")

    total_pass = sum(1 for r in results if r["ok"])
    total_fail = len(results) - total_pass
    print("\n" + "=" * 80)
    print(f"TOTAL TESTED: {len(results)} | PASSED: {total_pass} | FAILED: {total_fail}")
    print("=" * 80)


if __name__ == "__main__":
    main()
