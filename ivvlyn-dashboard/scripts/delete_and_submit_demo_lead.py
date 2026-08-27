import json
import time
import uuid
import urllib.request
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

def delete_airen_lead(phone: str):
    env = load_env()
    url = env["NEXT_PUBLIC_SUPABASE_URL"].rstrip("/")
    key = env["SUPABASE_SERVICE_ROLE_KEY"]
    cid = "1fe4e5ee-beef-493c-8b2d-4e2b64561e47"

    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json"
    }

    # 1. Find the lead under Airen client_id
    req = urllib.request.Request(
        f"{url}/rest/v1/leads?client_id=eq.{cid}&phone=like.*{phone}*&select=id,lead_id,name,phone",
        headers=headers
    )
    with urllib.request.urlopen(req) as r:
        leads = json.loads(r.read())

    if not leads:
        print(f"No existing Airen lead found for {phone}.")
        return

    for l in leads:
        lid_uuid = l["id"]
        lid_text = l.get("lead_id")
        print(f"Deleting Airen lead: {lid_uuid} ({lid_text}) for {phone} (Client: {cid})")

        # Delete messages
        for k in [lid_uuid, lid_text]:
            if k:
                try:
                    req_del_msg = urllib.request.Request(
                        f"{url}/rest/v1/messages?lead_id=eq.{k}",
                        headers=headers,
                        method="DELETE"
                    )
                    urllib.request.urlopen(req_del_msg)
                except Exception as e:
                    print(f"Del msg error for {k}: {e}")

        # Delete activities
        try:
            req_del_act = urllib.request.Request(
                f"{url}/rest/v1/activities?lead_id=eq.{lid_uuid}&client_id=eq.{cid}",
                headers=headers,
                method="DELETE"
            )
            urllib.request.urlopen(req_del_act)
        except Exception as e:
            print(f"Del act error: {e}")

        # Delete site visits
        try:
            req_del_vis = urllib.request.Request(
                f"{url}/rest/v1/site_visits?lead_id=eq.{lid_uuid}&client_id=eq.{cid}",
                headers=headers,
                method="DELETE"
            )
            urllib.request.urlopen(req_del_vis)
        except Exception as e:
            print(f"Del visit error: {e}")

        # Delete lead
        try:
            req_del_lead = urllib.request.Request(
                f"{url}/rest/v1/leads?id=eq.{lid_uuid}&client_id=eq.{cid}",
                headers=headers,
                method="DELETE"
            )
            urllib.request.urlopen(req_del_lead)
            print(f"Lead {lid_uuid} deleted successfully from Airen Group.")
        except Exception as e:
            print(f"Del lead error: {e}")

def submit_fresh_meta_lead(phone: str, project_name: str = "Akashneem Palms"):
    env = load_env()
    base = env["N8N_BASE_URL"].rstrip("/")
    key = env["N8N_API_KEY"]

    leadgen_id = f"demo_leadgen_{int(time.time())}"
    form_id = "1681127203135483"

    payload = {
        "object": "page",
        "entry": [
            {
                "id": "1009602485346155",
                "time": int(time.time()),
                "changes": [
                    {
                        "field": "leadgen",
                        "value": {
                            "ad_id": "120207000000000000",
                            "form_id": form_id,
                            "leadgen_id": leadgen_id,
                            "created_time": int(time.time()),
                            "page_id": "1009602485346155",
                            "adgroup_id": "120207000000000001",
                            "test_data": {
                                "id": leadgen_id,
                                "created_time": time.strftime("%Y-%m-%dT%H:%M:%S+0000"),
                                "field_data": [
                                    {"name": "full_name", "values": ["Harshit"]},
                                    {"name": "phone_number", "values": [f"+91{phone}"]},
                                    {"name": "email", "values": ["harshit@test.com"]},
                                    {"name": "project", "values": [project_name]},
                                    {"name": "what_type_of_property_are_you_looking_for?", "values": ["Residential Plot"]}
                                ]
                            }
                        }
                    }
                ]
            }
        ]
    }

    url = f"{base}/webhook/meta-webhook-v2"
    print(f"\nSubmitting fresh Meta Lead Form for project: '{project_name}' on phone: +91{phone}")
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req) as resp:
        print(f"Meta webhook submission status: {resp.status}")

if __name__ == "__main__":
    test_phone = "6265447844"
    print("--- 1. Deleting Airen Lead only ---")
    delete_airen_lead(test_phone)

    print("\n--- 2. Submitting fresh Meta Lead form ---")
    submit_fresh_meta_lead(test_phone, project_name="Akashneem Palms")
