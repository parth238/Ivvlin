#!/usr/bin/env python3
"""
Test all project-specific hot templates with headerValues (image URL)
to verify which templates are active/approved in Interakt.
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


def send_interakt_template(api_key: str, phone: str, template_name: str, body_values: list[str], header_values: list[str] | None = None) -> dict:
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
    if header_values:
        payload["template"]["headerValues"] = header_values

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
    image_url = "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80"

    # Representative sample of each hot project track
    sample_hot_templates = [
        # One Street
        ("ssp_hot_onestreet_1", "One Street — Hot Commercial 1", ["Harshit", "Singapore One Street"]),
        ("ssp_hot_onestreet_2", "One Street — Hot Commercial 2", ["Harshit", "Singapore One Street"]),
        ("ssp_hot_onestreet_5", "One Street — Hot Commercial 5", ["Harshit", "Singapore One Street"]),
        ("ssp_hot_onestreet_10", "One Street — Hot Commercial 10", ["Harshit", "Singapore One Street"]),

        # Miracle Commercial & Residential
        ("ssp_hot_miracle_commercial_1", "Miracle — Commercial 1", ["Harshit", "Singapore Miracle"]),
        ("ssp_hot_miracle_commercial_5", "Miracle — Commercial 5", ["Harshit", "Singapore Miracle"]),
        ("ssp_hot_miracle_residential_2", "Miracle — Residential 2", ["Harshit", "Singapore Miracle"]),
        ("ssp_hot_miracle_residential_5", "Miracle — Residential 5", ["Harshit", "Singapore Miracle"]),

        # Marina Commercial & Residential
        ("ssp_hot_marina_commercial_1", "Marina — Commercial 1", ["Harshit", "Singapore Marina"]),
        ("ssp_hot_marina_commercial_5", "Marina — Commercial 5", ["Harshit", "Singapore Marina"]),
        ("ssp_hot_marina_residential_1", "Marina — Residential 1", ["Harshit", "Singapore Marina"]),
        ("ssp_hot_marina_residential_5", "Marina — Residential 5", ["Harshit", "Singapore Marina"]),

        # Plots: Virasat, Maharaja, Luxuria, Oracle
        ("ssp_hot_virasat_plot_1", "The Grand Virasat — Plot 1", ["Harshit", "The Grand Virasat"]),
        ("ssp_hot_virasat_plot_5", "The Grand Virasat — Plot 5", ["Harshit", "The Grand Virasat"]),
        ("ssp_hot_maharaja_plot_1", "Maharaja — Plot 1", ["Harshit", "King Estate Maharaja"]),
        ("ssp_hot_maharaja_plot_5", "Maharaja — Plot 5", ["Harshit", "King Estate Maharaja"]),
        ("ssp_hot_luxuria_plot_1", "Luxuria — Plot 1", ["Harshit", "Singapore Luxuria"]),
        ("ssp_hot_luxuria_plot_5", "Luxuria — Plot 5", ["Harshit", "Singapore Luxuria"]),
        ("ssp_hot_oracle_plot_1", "Oracle City — Plot 1", ["Harshit", "Singapore Oracle City"]),
        ("ssp_hot_oracle_plot_5", "Oracle City — Plot 5", ["Harshit", "Singapore Oracle City"]),
    ]

    print("=== TESTING HOT TEMPLATES WITH HEADER IMAGE ===")
    results = []
    for name, desc, vals in sample_hot_templates:
        res = send_interakt_template(api_key, target_phone, name, vals, header_values=[image_url])
        ok = res["ok"]
        status = res["status"]
        err_data = res.get("error") or {}
        err_msg = ""
        if not ok:
            err_msg = err_data.get("message") or str(err_data)
        
        mark = "✅ PASS" if ok else f"❌ FAIL ({status})"
        print(f"{mark} | {name:<32} | {desc} {f'-> {err_msg}' if err_msg else ''}")
        results.append({"name": name, "ok": ok, "error": err_msg})
        time.sleep(0.5)

    passed = sum(1 for r in results if r["ok"])
    print(f"\nResult: {passed}/{len(results)} passed with header image!")

if __name__ == "__main__":
    main()
