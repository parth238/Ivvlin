import json
import time
import random
import urllib.request
import urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def load_env() -> dict[str, str]:
    env = {}
    p = ROOT / ".env.local"
    if p.is_file():
        for line in p.read_text().splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"')
    return env

def main():
    env = load_env()
    url = env["NEXT_PUBLIC_SUPABASE_URL"].rstrip("/")
    key = env["SUPABASE_SERVICE_ROLE_KEY"]
    cid = "1fe4e5ee-beef-493c-8b2d-4e2b64561e47"
    phone = "6265447844"
    norm_phone = "916265447844"

    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json"
    }

    # 1. Cleanly delete old lead from Airen Group only
    print("--- 1. Deleting old Airen lead for 6265447844 ---")
    req_find = urllib.request.Request(
        f"{url}/rest/v1/leads?client_id=eq.{cid}&phone=like.*{phone}*&select=id,lead_id",
        headers=headers
    )
    with urllib.request.urlopen(req_find) as r:
        existing = json.loads(r.read())
        for row in existing:
            lid = row["id"]
            lid_txt = row.get("lead_id")
            for k in [lid, lid_txt]:
                if not k:
                    continue
                for del_tbl in ["messages", "activities", "site_visits"]:
                    try:
                        req_del = urllib.request.Request(f"{url}/rest/v1/{del_tbl}?lead_id=eq.{k}", headers=headers, method="DELETE")
                        urllib.request.urlopen(req_del)
                    except Exception:
                        pass
            try:
                req_del_lead = urllib.request.Request(f"{url}/rest/v1/leads?id=eq.{lid}&client_id=eq.{cid}", headers=headers, method="DELETE")
                urllib.request.urlopen(req_del_lead)
                print(f"Deleted lead: {lid}")
            except Exception as e:
                print(f"Could not delete lead {lid}: {e}")

    # 2. Fetch Akashneem Palms details
    req_proj = urllib.request.Request(
        f"{url}/rest/v1/projects?client_id=eq.{cid}&name=eq.akashneem-palms&select=*",
        headers=headers
    )
    with urllib.request.urlopen(req_proj) as rp:
        projs = json.loads(rp.read())
        proj = projs[0]

    # 3. Create fresh Lead in Supabase
    lead_id_text = f"L-{random.randint(100000, 999999)}"
    new_lead = {
        "client_id": cid,
        "lead_id": lead_id_text,
        "name": "Harshit",
        "phone": norm_phone,
        "email": "harshit@test.com",
        "primary_source": "meta_lead_form",
        "channel": "whatsapp",
        "primary_project_name": proj["display_name"],
        "ad_project": proj["display_name"],
        "property_interest": proj["display_name"],
        "stage": "contacted",
        "status": "hot",
        "score": 85,
        "mode": "ai",
        "follow_up_step": 0,
        "brochure_sent": False
    }

    req_create = urllib.request.Request(
        f"{url}/rest/v1/leads",
        data=json.dumps(new_lead).encode("utf-8"),
        headers={**headers, "Prefer": "return=representation"}
    )
    with urllib.request.urlopen(req_create) as rc:
        created_lead = json.loads(rc.read())[0]
        print(f"Created fresh Airen lead in Supabase: {created_lead['id']} ({lead_id_text}) for {proj['display_name']}")

    # 4. Fire airen_intro_1 with video
    api_key_interakt = "OEZSRndPYjliS1A2QmdXWWFlMUVtUEs3TGZtWEE1bjJLV1NzRFRKMWRvMDo="
    interakt_url = "https://api.interakt.ai/v1/public/message/"

    video_link = proj["video_url"]
    p1 = {
        "countryCode": "+91",
        "phoneNumber": phone,
        "type": "Template",
        "template": {
            "name": "airen_intro_1",
            "languageCode": "en",
            "bodyValues": [video_link]
        }
    }

    print(f"\n[{time.strftime('%H:%M:%S')}] 1. Sending airen_intro_1 (YouTube video link: {video_link})...")
    req1 = urllib.request.Request(
        interakt_url,
        data=json.dumps(p1).encode("utf-8"),
        headers={"Authorization": f"Basic {api_key_interakt}", "Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req1) as r1:
        res1 = json.loads(r1.read())
        print(f"[{time.strftime('%H:%M:%S')}] Intro 1 Queued -> ID: {res1.get('id')}")

    # 5. Wait 8s buffer
    print(f"[{time.strftime('%H:%M:%S')}] Waiting 8 seconds delivery buffer...")
    time.sleep(8)

    # 6. Fire airen_intro_2
    p2 = {
        "countryCode": "+91",
        "phoneNumber": phone,
        "type": "Template",
        "template": {
            "name": "airen_intro_2",
            "languageCode": "en",
            "bodyValues": [
                "Harshit",
                proj["display_name"],
                proj["description"],
                proj["configurations"],
                proj["brochure_url"]
            ]
        }
    }

    print(f"[{time.strftime('%H:%M:%S')}] 2. Sending airen_intro_2...")
    req2 = urllib.request.Request(
        interakt_url,
        data=json.dumps(p2).encode("utf-8"),
        headers={"Authorization": f"Basic {api_key_interakt}", "Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req2) as r2:
        res2 = json.loads(r2.read())
        print(f"[{time.strftime('%H:%M:%S')}] Intro 2 Queued -> ID: {res2.get('id')}")

    print("\nFresh demo lead workflow setup complete! You can now start messaging from WhatsApp.")

if __name__ == "__main__":
    main()
