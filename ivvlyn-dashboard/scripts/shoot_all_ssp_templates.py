#!/usr/bin/env python3
"""
Shoot all Sarthak Singapore Group (SSP) WhatsApp templates to 6265447844 via Interakt
and report exact status/errors for each template.
"""
from __future__ import annotations

import json
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load_env() -> dict[str, str]:
    env: dict[str, str] = {}
    p = ROOT / ".env.local"
    if p.is_file():
        for line in p.read_text().splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"')
    return env


def send_interakt_template(api_key: str, phone: str, template_name: str, body_values: list[str], header_values: list[str] | None = None, button_values: dict | None = None) -> dict:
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
    if button_values:
        payload["template"]["buttonValues"] = button_values

    headers = {
        "Authorization": f"Basic {api_key}",
        "Content-Type": "application/json",
    }
    
    req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"), headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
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
        print("ERROR: INTERAKT_API_KEY not found in .env.local")
        return

    print(f"Target Phone: {target_phone}")
    print(f"Using Interakt API Key: {api_key[:8]}...")
    print("=" * 60)

    # All known SSP templates and their project variations
    templates_to_test = [
        # Intro 1 (Video)
        {
            "name": "ssp_lead_intro_1",
            "desc": "Intro 1 — Video Link (Miracle)",
            "body_values": ["https://youtu.be/-6t81PuwAYw"],
        },
        {
            "name": "ssp_lead_intro_1",
            "desc": "Intro 1 — Video Link (Marina)",
            "body_values": ["https://youtu.be/vuPRnuMkPfw"],
        },
        {
            "name": "ssp_lead_intro_1",
            "desc": "Intro 1 — Video Link (Virasat)",
            "body_values": ["https://youtu.be/SlyFH5_Ywa8"],
        },
        {
            "name": "ssp_lead_intro_1",
            "desc": "Intro 1 — Video Link (Riyasat Mahal)",
            "body_values": ["https://youtu.be/NQK_E1APFAI"],
        },
        {
            "name": "ssp_lead_intro_1",
            "desc": "Intro 1 — Video Link (One Street)",
            "body_values": ["https://youtu.be/NKRHTXwnvC0"],
        },
        {
            "name": "ssp_lead_intro_1",
            "desc": "Intro 1 — Video Link (Oracle City)",
            "body_values": ["https://youtu.be/HVzU7ZxuI4M"],
        },

        # Intro 2 (Pitch + Brochure + Question)
        {
            "name": "ssp_lead_intro_2",
            "desc": "Intro 2 — Miracle Pitch & Brochure",
            "body_values": [
                "Harshit",
                "Singapore Miracle premium mixed-use project hai near Navlakha Square, Indore.",
                "Yeh lo brochure — saari details isme hain: https://drive.google.com/file/d/194EzG_JfnEuXIE_kvYiuv3ZIwR5nc1Bh/view?usp=sharing Aapka approximate budget kya hai? Main 2/3 BHK ya showroom options shortlist kar dungi."
            ],
        },
        {
            "name": "ssp_lead_intro_2",
            "desc": "Intro 2 — Marina Pitch & Brochure",
            "body_values": [
                "Harshit",
                "Singapore Marina premium 14-storey residential tower hai near Bombay Hospital, Vijay Nagar, Indore.",
                "Yeh lo brochure — saari details isme hain: https://drive.google.com/file/d/1ktab6kgQSJqD2nFhlKThlQB6p-j7m5YN/view?usp=sharing Aapka approximate budget kya hai? Main 3 BHK / 4 BHK options shortlist kar dungi."
            ],
        },
        {
            "name": "ssp_lead_intro_2",
            "desc": "Intro 2 — The Grand Virasat Pitch & Brochure",
            "body_values": [
                "Harshit",
                "The Grand Virasat premium plotted estate hai on AB Bypass Road near Emerald Heights School, Indore.",
                "Yeh lo brochure — saari details isme hain: https://drive.google.com/file/d/121pY5WL62w4yphKQXbSDdYYi6Aib1m-U/view?usp=sharing Aapka approximate budget kya hai? Main 4000/8000 sq ft plot options shortlist kar dungi."
            ],
        },
        {
            "name": "ssp_lead_intro_2",
            "desc": "Intro 2 — Riyasat Mahal Pitch & Brochure",
            "body_values": [
                "Harshit",
                "The Grand Riyasat (Riyasat Mahal) near TCS, Super Corridor Indore par ready-possession 1800 sq ft plots offer karta hai.",
                "Yeh lo brochure: https://drive.google.com/file/d/10V0nb7mi9mnvGTpxEMPl3rkB1d-NQzUI/view Aapka approximate budget kya hai? Main suitable options shortlist kar dungi."
            ],
        },
        {
            "name": "ssp_lead_intro_2",
            "desc": "Intro 2 — Singapore One Street Pitch & Brochure",
            "body_values": [
                "Harshit",
                "Singapore One Street premium commercial destination hai at prime location Indore.",
                "Yeh lo brochure: https://drive.google.com/file/d/1Gz88lHK_hxLT-Jpguix61-j1F-0W5DYW/view?usp=sharing Aap kis size ka shop ya showroom dekh rahe hain?"
            ],
        },
        {
            "name": "ssp_lead_intro_2",
            "desc": "Intro 2 — Oracle City Pitch & Brochure",
            "body_values": [
                "Harshit",
                "Singapore Oracle City prime plotted township hai Rau Bypass, Indore par.",
                "Yeh lo brochure: https://drive.google.com/file/d/1BqGMkhemKuu92WTGIUao4Fbl4mOhjNvM/view?usp=sharing Aapka approximate budget kya hai? Main 800/1000/1200 sq ft plot options shortlist kar dungi."
            ],
        },
        {
            "name": "ssp_lead_intro_2",
            "desc": "Intro 2 — Maharaja (King Estate) Pitch & Brochure",
            "body_values": [
                "Harshit",
                "King Estate (Maharaja) luxury residential project hai Indore mein.",
                "Yeh lo brochure: https://drive.google.com/file/d/1SRzOvboNKWzffp4hXt4gwPgC8s3nYqRJ/view Aapka approximate budget kya hai? Main options shortlist kar dungi."
            ],
        },

        # Drip / Follow-up Templates
        {
            "name": "ssp_followup_properties",
            "desc": "Follow-up Step 1 — Properties Recommendation",
            "body_values": [
                "Harshit",
                "Hamare paas Singapore Marina (Vijay Nagar) aur Singapore Miracle (Navlakha) mein exclusive inventory available hai. Kya aap is weekend layout dekhna chahenge?"
            ],
        },
        {
            "name": "ssp_followup_urgent",
            "desc": "Follow-up Step 2 — Urgency / High Demand",
            "body_values": [
                "Harshit",
                "Singapore Miracle",
                "Limited inventory available hai aur special launch pricing jald hi revise ho rahi hai. Kya aap visit confirm karna chahenge?"
            ],
        },
        {
            "name": "ssp_followup_social",
            "desc": "Follow-up Step 3 — Social Proof",
            "body_values": [
                "Harshit",
                "Haal hi mein kai families ne Singapore Marina mein apna sapno ka ghar book kiya hai. Aap bhi hamari luxury amenities explore kar sakte hain."
            ],
        },
        {
            "name": "ssp_followup_comparison",
            "desc": "Follow-up Step 4 — Project Comparison",
            "body_values": [
                "Harshit",
                "*Singapore Marina* (Vijay Nagar — 3/4 BHK Luxury Apartments)\n*Singapore Miracle* (Navlakha — Mixed-Use Commercial & Residential)\n*The Grand Virasat* (Bypass — 4000+ sq ft Estate Plots)\n\nReply YES to book a site visit!"
            ],
        },
        {
            "name": "ssp_followup_breakup",
            "desc": "Follow-up Step 5 — Soft Breakup",
            "body_values": [
                "Harshit",
                "Hum samajhte hain ki aap abhi busy honge. Koi baat nahi, jab bhi aap ready hon hum yahan hain!",
                "Singapore Marina"
            ],
        },

        # Site Visit Lifecycle Templates
        {
            "name": "ssp_visit_reminder_24h",
            "desc": "Visit Reminder 24h Prior",
            "body_values": [
                "Harshit",
                "Singapore Marina",
                "Kal, 22 Aug, 5:00 PM IST"
            ],
        },
        {
            "name": "ssp_visit_reminder_2h",
            "desc": "Visit Reminder 2h Prior + Location Map",
            "body_values": [
                "Harshit",
                "Singapore Marina",
                "5:00 PM",
                "https://maps.google.com/?q=Singapore+Marina+Indore"
            ],
        },
        {
            "name": "ssp_visit_no_show",
            "desc": "Visit No-Show Re-engagement",
            "body_values": [
                "Harshit",
                "Singapore Marina"
            ],
        },
        {
            "name": "ssp_visit_post",
            "desc": "Post-Visit Feedback & Next Steps",
            "body_values": [
                "Harshit",
                "Singapore Marina",
                "Aapko hamara project layout kaisa laga? Koi bhi sawaal ho toh zaroor batayein!"
            ],
        },

        # Sales Team Handoff & Notification Templates
        {
            "name": "ssp_sales_new_lead_9a",
            "desc": "Sales Notification — New Lead Inbound",
            "body_values": [
                "Singapore Marina",
                "Harshit Divekar",
                "+916265447844",
                "L-313522",
                "whatsapp",
                "Customer enquired about 3 BHK luxury options."
            ],
        },
        {
            "name": "ssp_sales_lead_hot",
            "desc": "Sales Notification — Hot Lead / Fast Action",
            "body_values": [
                "Singapore Marina",
                "Harshit Divekar",
                "+916265447844",
                "90",
                "L-313522",
                "Callback requested for Kal sham 5 baje."
            ],
        },
        {
            "name": "_ssp_sales_site_visit_booked",
            "desc": "Sales Notification — Site Visit Booked",
            "body_values": [
                "Harshit Divekar",
                "+916265447844",
                "Singapore Marina",
                "Sat, 22 Aug, 5:00 PM IST",
                "90",
                "L-313522"
            ],
        },
        {
            "name": "ssp_sales_lead_handoff",
            "desc": "Sales Notification — Direct Customer Handoff",
            "body_values": [
                "Singapore Marina",
                "Harshit Divekar",
                "+916265447844",
                "L-313522",
                "Callback requested",
                "Kal sham 5 baje call back karo"
            ],
        },
        {
            "name": "ssp_sales_location_request",
            "desc": "Sales Notification — Location / Map Request",
            "body_values": [
                "Harshit Divekar",
                "916265447844",
                "Singapore Marina",
                "L-313522",
                "Pooja Joshi",
                "+917471170193",
                "Customer asked for live project location on map."
            ],
        },
    ]

    results = []

    for i, t in enumerate(templates_to_test, start=1):
        print(f"\n[{i}/{len(templates_to_test)}] Shooting template: '{t['name']}' ({t['desc']})")
        res = send_interakt_template(
            api_key=api_key,
            phone=target_phone,
            template_name=t["name"],
            body_values=t["body_values"],
            header_values=t.get("header_values"),
            button_values=t.get("button_values"),
        )
        
        status_str = "SUCCESS" if res["ok"] else f"FAILED (HTTP {res['status']})"
        print(f"  Result: {status_str}")
        if not res["ok"]:
            print(f"  Error details: {json.dumps(res['error'], indent=2)}")
        else:
            print(f"  Response: {json.dumps(res['data'])}")

        results.append({
            "name": t["name"],
            "desc": t["desc"],
            "ok": res["ok"],
            "status": res["status"],
            "error": res.get("error"),
            "data": res.get("data")
        })

        # Sleep briefly between shots to avoid rate limit
        time.sleep(2)

    print("\n" + "=" * 60)
    print("FINAL SUMMARY REPORT OF ALL SSP TEMPLATES TESTED:")
    print("=" * 60)
    
    success_count = sum(1 for r in results if r["ok"])
    failed_count = len(results) - success_count
    
    print(f"Total Templates Tested: {len(results)}")
    print(f"Passed: {success_count}")
    print(f"Failed: {failed_count}\n")

    for r in results:
        mark = "✅ PASS" if r["ok"] else "❌ FAIL"
        err_msg = ""
        if not r["ok"]:
            err_dict = r.get("error") or {}
            err_msg = f" — {err_dict.get('message') or err_dict.get('result') or str(err_dict)}"
        print(f"{mark} | {r['name']:<30} | {r['desc']}{err_msg}")


if __name__ == "__main__":
    main()
