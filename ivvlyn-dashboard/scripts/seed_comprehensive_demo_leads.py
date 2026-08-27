#!/usr/bin/env python3
"""
Seed realistic demo leads for Airen Group to thoroughly test all Dashboard UI sections,
Leads table, Pipeline, Site Visits, Inbox threads, Analytics, and Performance charts.
Includes a teardown CLI argument (--teardown) to delete all seeded leads after testing.
"""

from __future__ import annotations

import argparse
import json
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
AIREN_CLIENT_ID = "1fe4e5ee-beef-493c-8b2d-4e2b64561e47"
TAG_MARKER = "DEMO_FLOOD_TEST"


def load_env() -> dict[str, str]:
    env: dict[str, str] = {}
    p = ROOT / ".env.local"
    if p.is_file():
        for line in p.read_text().splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"')
    return env


def req(url: str, key: str, method: str = "GET", body: Any = None) -> Any:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
        "Prefer": "return=representation",
    }
    r = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(r, timeout=30) as resp:
        content = resp.read().decode("utf-8")
        return json.loads(content) if content else {}


def teardown(supabase_url: str, service_key: str):
    print("\n--- Cleaning up all demo leads tagged with DEMO_FLOOD_TEST ---")
    base = supabase_url.rstrip("/")
    leads = req(f"{base}/rest/v1/leads?client_id=eq.{AIREN_CLIENT_ID}&tags=cs.{{{TAG_MARKER}}}&select=id,ivvlin_lead_id,name", service_key)
    print(f"Found {len(leads)} demo leads to delete.")

    for l in leads:
        lead_uuid = l["id"]
        lid = l.get("ivvlin_lead_id", "")
        # Delete messages
        req(f"{base}/rest/v1/messages?lead_id=eq.{lead_uuid}", service_key, method="DELETE")
        # Delete visits
        req(f"{base}/rest/v1/site_visits?lead_id=eq.{lid}", service_key, method="DELETE")
        # Delete lead
        req(f"{base}/rest/v1/leads?id=eq.{lead_uuid}", service_key, method="DELETE")
        print(f"Deleted lead {lid} ({l.get('name')})")

    print("Cleanup complete!")


def seed_demo_leads(supabase_url: str, service_key: str):
    base = supabase_url.rstrip("/")
    now = datetime.now(timezone.utc)

    # First clean any previous flood leads
    teardown(supabase_url, service_key)

    print("\n--- Seeding rich demo leads for Airen Group ---")

    demo_data = [
        {
            "name": "Vikramaditya Sharma",
            "phone": "9826012345",
            "email": "vikram.sharma@example.com",
            "project": "Singapore Marina",
            "budget": "₹85 Lakh",
            "bhk": "3 BHK",
            "loc": "Super Corridor, Indore",
            "stage": "qualified",
            "status": "hot",
            "score": 85,
            "loan": "Yes",
            "messages": [
                ("inbound", "Hi, I am looking for 3 BHK flat in Singapore Marina near Super Corridor.", now - timedelta(hours=4)),
                ("outbound", "Namaste Vikramaditya ji! ✨ Singapore Marina mein 3 BHK luxury flats available hain with modern club amenities. Aapka approximate budget kitna hai?", now - timedelta(hours=3, minutes=58)),
                ("inbound", "Around 85 to 90 Lakhs with bank loan.", now - timedelta(hours=2, minutes=30)),
                ("outbound", "Bahut badhiya! 🎉 ₹85 Lakh mein garden facing aur top floor options available hain. Kya aap site visit par actual layout dekhna chahenge? 🏡", now - timedelta(hours=2, minutes=28)),
            ],
            "visit": None,
        },
        {
            "name": "Ananya Verma",
            "phone": "9893045678",
            "email": "ananya.v@example.com",
            "project": "Akashneem Palms",
            "budget": "₹75 Lakh",
            "bhk": "1200 sq ft Plot",
            "loc": "Nawda Panth, Indore",
            "stage": "site_visit_booked",
            "status": "hot",
            "score": 100,
            "loan": "No",
            "messages": [
                ("inbound", "1200 sq ft plot chahiye Akashneem Palms mein.", now - timedelta(hours=6)),
                ("outbound", "Bahut badhiya Ananya ji! 🏡 Akashneem Palms mein 1200 sq ft prime east facing plots available hain. Approximate budget?", now - timedelta(hours=5, minutes=59)),
                ("inbound", "75 lakh. Kal subah 11 baje site visit book kar do.", now - timedelta(hours=3)),
                ("outbound", "Perfect, Ananya! 🎉\n\nAapka site visit confirm ho gaya hai:\n\n🏡 *Project:* Akashneem Palms\n📅 *Slot:* Kal subah 11:00 am\n📍 *Location:* Nawdapanth, Indore\n📞 *Sales Head:* Adarsh (+91 62008 00300)\n\nHamari team site par aapka swagat karegi. Aapka intezaar rahega! 😊", now - timedelta(hours=2, minutes=58)),
            ],
            "visit": {
                "status": "confirmed",
                "scheduled_at": (now + timedelta(days=1, hours=2)).isoformat(),
                "assigned_to": "Adarsh",
                "assigned_phone": "916200800300",
                "maps_link": "https://maps.app.goo.gl/W4ziuAqKdvZXGAzB9",
            },
        },
        {
            "name": "Rajesh Patel",
            "phone": "9425067890",
            "email": "rajesh.patel.indore@example.com",
            "project": "Singapore One Street",
            "budget": "₹1.5 Cr",
            "bhk": "Commercial Showroom",
            "loc": "AB Road / Vijay Nagar, Indore",
            "stage": "interested",
            "status": "hot",
            "score": 78,
            "loan": "Yes",
            "messages": [
                ("inbound", "Showroom space chahiye retail brand ke liye around 1500 sq ft.", now - timedelta(days=1, hours=2)),
                ("outbound", "Namaste Rajesh ji! ✨ Singapore One Street prime high-street commercial destination hai with massive frontage. Best pricing aur floor plans hamare Sales Head guide karenge. 📞 +91 62008 00300", now - timedelta(days=1, hours=1, minutes=58)),
                ("inbound", "Budget around 1.5 Cr hai. Details bhej dijiye.", now - timedelta(hours=14)),
                ("outbound", "Yeh lijiye brochure aur retail floor plans: https://drive.google.com/file/d/1Gz88lHK_hxLT-Jpguix61-j1F-0W5DYW/view 📄✨ Aap site par live construction aur road facing dekhna chahenge? 🏢", now - timedelta(hours=13, minutes=55)),
            ],
            "visit": None,
        },
        {
            "name": "Dr. Sneha Kulkarni",
            "phone": "9755011223",
            "email": "dr.sneha.k@example.com",
            "project": "The Grand Virasat",
            "budget": "₹1.2 Cr",
            "bhk": "4 BHK Bungalow",
            "loc": "Bypass Road, Indore",
            "stage": "contacted",
            "status": "warm",
            "score": 60,
            "loan": "No",
            "messages": [
                ("inbound", "Hi, need info on luxury villas in The Grand Virasat.", now - timedelta(hours=18)),
                ("outbound", "Namaste Dr. Sneha! 🏡 The Grand Virasat offers ultra-luxury gated community villas with landscaped gardens and club life. Approximate budget range?", now - timedelta(hours=17, minutes=58)),
            ],
            "visit": None,
        },
        {
            "name": "Amitabh Mehta",
            "phone": "9111088990",
            "email": "amitabh.mehta@example.com",
            "project": "Singapore Miracle",
            "budget": "₹55 Lakh",
            "bhk": "2 BHK",
            "loc": "Navlakha, Indore",
            "stage": "follow_up",
            "status": "warm",
            "score": 65,
            "loan": "Yes",
            "messages": [
                ("inbound", "Singapore Miracle mein 2 BHK price kya hai?", now - timedelta(days=2)),
                ("outbound", "Namaste Amitabh ji! ✨ Miracle mein 2 BHK options ₹50-55 Lakh se start hote hain. Aap self-use ke liye plan kar rahe hain ya investment? 🏡", now - timedelta(days=2, hours=-1)),
                ("inbound", "Self use ke liye. Weekend par time milega.", now - timedelta(days=1, hours=5)),
            ],
            "visit": None,
        },
        {
            "name": "Pooja Agrawal",
            "phone": "9827033445",
            "email": "pooja.agrawal@example.com",
            "project": "Akashneem Palms",
            "budget": "₹65 Lakh",
            "bhk": "1000 sq ft Plot",
            "loc": "Nawda Panth, Indore",
            "stage": "site_visit_completed",
            "status": "hot",
            "score": 100,
            "loan": "Yes",
            "messages": [
                ("inbound", "Site visit Sunday ko complete ho gaya, layout pasand aaya.", now - timedelta(days=1)),
                ("outbound", "Wonderful Pooja ji! 🎉 Glad you liked the plot orientation at Akashneem Palms. Adarsh (+91 62008 00300) will assist you with the booking procedure and special developer discounts! 🏡✨", now - timedelta(days=1, hours=-1)),
            ],
            "visit": {
                "status": "completed",
                "scheduled_at": (now - timedelta(days=1, hours=4)).isoformat(),
                "completed_at": (now - timedelta(days=1, hours=2)).isoformat(),
                "assigned_to": "Adarsh",
                "assigned_phone": "916200800300",
                "maps_link": "https://maps.app.goo.gl/W4ziuAqKdvZXGAzB9",
            },
        },
        {
            "name": "Deepak Choudhary",
            "phone": "9630077889",
            "email": "deepak.c@example.com",
            "project": "Singapore Marina",
            "budget": "₹80 Lakh",
            "bhk": "3 BHK",
            "loc": "Super Corridor, Indore",
            "stage": "site_visit_no_show",
            "status": "warm",
            "score": 60,
            "loan": "Yes",
            "messages": [
                ("inbound", "Main kal nahi aa paya urgent work tha.", now - timedelta(hours=8)),
                ("outbound", "Namaste Deepak ji! 😊\n\nAap aaj *Singapore Marina* ke site visit par nahi aa paaye, koi baat nahi!\n\n🏡 Jab bhi aap free hon, hum aapke convenience ke hisaab se visit reschedule kar denge.\n\nAap kis din aana prefer karenge — kal, ya is weekend? 📅✨", now - timedelta(hours=7, minutes=58)),
            ],
            "visit": {
                "status": "no_show",
                "scheduled_at": (now - timedelta(days=1, hours=3)).isoformat(),
                "no_show_at": (now - timedelta(hours=8)).isoformat(),
                "no_show_message_sent": True,
                "assigned_to": "Adarsh",
                "assigned_phone": "916200800300",
                "maps_link": "https://maps.app.goo.gl/4NjiLyUgbNYUACey7",
            },
        },
        {
            "name": "Manish Jain",
            "phone": "9977055667",
            "email": "manish.jain@example.com",
            "project": "Singapore One Street",
            "budget": "₹2.2 Cr",
            "bhk": "Corner Commercial Anchor",
            "loc": "Vijay Nagar, Indore",
            "stage": "negotiation",
            "status": "hot",
            "score": 95,
            "loan": "No",
            "messages": [
                ("inbound", "Final discount structure kya banega 2500 sq ft anchor store ke liye?", now - timedelta(hours=10)),
                ("outbound", "Manish ji, Adarsh (Sales Head) aapke customized payment plan aur developer discount ke saath call kar rahe hain. 📞 +91 62008 00300 ✨", now - timedelta(hours=9, minutes=55)),
            ],
            "visit": None,
        },
        {
            "name": "Rameshwar Joshi",
            "phone": "9893099887",
            "email": "rameshwar.j@example.com",
            "project": "The Grand Virasat",
            "budget": "₹50 Lakh",
            "bhk": "Plots",
            "loc": "Bypass Road, Indore",
            "stage": "new",
            "status": "cold",
            "score": 30,
            "loan": "Unknown",
            "messages": [
                ("inbound", "Interested in The Grand Virasat plots. Send details.", now - timedelta(hours=1)),
                ("outbound", "Hi Rameshwar! Main Vaani hoon, Airen Group se. Yeh lijiye project brochure aur plot master plan. 🏡✨", now - timedelta(minutes=58)),
            ],
            "visit": None,
        },
    ]

    for item in demo_data:
        lead_uuid = str(uuid.uuid4())
        lid = f"L-{abs(hash(item['name'] + item['phone'])) % 900000 + 100000}"

        lead_row = {
            "id": lead_uuid,
            "ivvlin_lead_id": lid,
            "name": item["name"],
            "phone": item["phone"],
            "email": item["email"],
            "client_id": AIREN_CLIENT_ID,
            "primary_project_name": item["project"],
            "ad_project": item["project"],
            "budget": item["budget"],
            "bhk_preference": item["bhk"],
            "location_preference": item["loc"],
            "stage": item["stage"],
            "status": item["status"],
            "score": item["score"],
            "loan_required": item["loan"],
            "tags": [TAG_MARKER, "demo_lead"],
            "channel": "whatsapp",
            "preferred_channel": "whatsapp",
            "mode": "ai",
            "created_at": (now - timedelta(days=2)).isoformat(),
            "last_contact_at": now.isoformat(),
            "last_reply_at": (now - timedelta(hours=2)).isoformat(),
            "last_customer_message_at": (now - timedelta(hours=2)).isoformat(),
            "message": item["messages"][0][1] if item["messages"] else "Interested in project details",
        }

        req(f"{base}/rest/v1/leads", service_key, method="POST", body=lead_row)
        print(f"Created Lead {lid}: {item['name']} ({item['stage']}, Score {item['score']})")

        # Insert Messages
        for direction, msg_body, msg_time in item["messages"]:
            msg_row = {
                "lead_id": lead_uuid,
                "channel": "whatsapp",
                "sender_type": "lead" if direction == "inbound" else "vaani_ai",
                "message_body": msg_body,
                "direction": direction,
                "created_at": msg_time.isoformat(),
            }
            req(f"{base}/rest/v1/messages", service_key, method="POST", body=msg_row)

        # Insert Site Visit if any
        if item["visit"]:
            visit_row = {
                "id": str(uuid.uuid4()),
                "lead_id": lid,
                "client_id": AIREN_CLIENT_ID,
                "project_name": item["project"],
                "status": item["visit"]["status"],
                "scheduled_at": item["visit"]["scheduled_at"],
                "assigned_to": item["visit"]["assigned_to"],
                "assigned_phone": item["visit"]["assigned_phone"],
                "maps_link": item["visit"].get("maps_link", "https://maps.app.goo.gl/W4ziuAqKdvZXGAzB9"),
                "completed_at": item["visit"].get("completed_at"),
                "no_show_at": item["visit"].get("no_show_at"),
                "no_show_message_sent": item["visit"].get("no_show_message_sent", False),
                "created_at": (now - timedelta(days=1)).isoformat(),
            }
            req(f"{base}/rest/v1/site_visits", service_key, method="POST", body=visit_row)
            print(f"  -> Created Site Visit for {lid} ({item['visit']['status']})")

    print("\n✅ Successfully seeded all demo leads for Airen Group!")


def main():
    parser = argparse.ArgumentParser(description="Seed or teardown demo leads for Airen Group")
    parser.add_argument("--teardown", action="store_true", help="Delete all test leads tagged with DEMO_FLOOD_TEST")
    args = parser.parse_args()

    env = load_env()
    url = env.get("NEXT_PUBLIC_SUPABASE_URL", "")
    key = env.get("SUPABASE_SERVICE_ROLE_KEY", "")
    if not url or not key:
        raise SystemExit("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY")

    if args.teardown:
        teardown(url, key)
    else:
        seed_demo_leads(url, key)


if __name__ == "__main__":
    main()
