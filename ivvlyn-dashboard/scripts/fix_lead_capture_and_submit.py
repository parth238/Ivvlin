import json
import time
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

def fix_forward_meta_lead_capture_node():
    env = load_env()
    base = env["N8N_BASE_URL"].rstrip("/")
    key = env["N8N_API_KEY"]

    wid = "xe7QYDX1kCo32pxg"
    url = f"{base}/api/v1/workflows/{wid}"
    req = urllib.request.Request(url, headers={"X-N8N-API-KEY": key})
    with urllib.request.urlopen(req) as r:
        wf = json.loads(r.read())

    for n in wf.get("nodes", []):
        if n["name"] == "Forward Meta Lead Capture":
            n["parameters"]["url"] = "={{ String($env.N8N_WEBHOOK_BASE || $env.N8N_BASE_URL || 'https://n8n.ivvlin.com').replace(/\\/$/, '') + '/webhook/lead-capture-v2' }}"
            print("Fixed Forward Meta Lead Capture URL to /webhook/lead-capture-v2")

    payload = {
        "name": wf["name"],
        "nodes": wf["nodes"],
        "connections": wf["connections"],
        "staticData": wf.get("staticData"),
        "settings": {
            "executionOrder": (wf.get("settings") or {}).get("executionOrder", "v1")
        },
    }
    req2 = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"), headers={"X-N8N-API-KEY": key, "Content-Type": "application/json"}, method="PUT")
    with urllib.request.urlopen(req2) as r2:
        print("Updated workflow successfully.")

def submit_lead_capture_v2(phone: str, project_name: str = "Akashneem Palms"):
    env = load_env()
    base = env["N8N_BASE_URL"].rstrip("/")

    payload = {
        "name": "Harshit",
        "phone": f"+91{phone}",
        "email": "harshit@test.com",
        "source": "meta_lead_form",
        "project": project_name,
        "primary_project_name": project_name,
        "ad_project": project_name,
        "property_interest": project_name,
        "client_id": "1fe4e5ee-beef-493c-8b2d-4e2b64561e47"
    }

    url = f"{base}/webhook/lead-capture-v2"
    print(f"\nSubmitting to /webhook/lead-capture-v2 for '{project_name}' on +91{phone}...")
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req) as resp:
        print(f"Lead Capture webhook status: {resp.status}")

if __name__ == "__main__":
    test_phone = "6265447844"
    fix_forward_meta_lead_capture_node()
    submit_lead_capture_v2(test_phone, "Akashneem Palms")
