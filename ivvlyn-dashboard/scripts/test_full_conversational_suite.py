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

def test_scenario(name: str, message: str):
    env = load_env()
    base = env["N8N_BASE_URL"].rstrip("/")
    key = env["N8N_API_KEY"]

    unique_mid = f"wamid_{uuid.uuid4().hex[:12]}"
    payload = {
        "from": "6265447844",
        "phone": "6265447844",
        "message": message,
        "message_body": message,
        "text": message,
        "whatsapp_message_id": unique_mid,
        "channel": "whatsapp"
    }

    url = f"{base}/webhook/reply-webhook-v2"
    req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"), headers={"Content-Type": "application/json"})
    urllib.request.urlopen(req)

    time.sleep(6)

    req2 = urllib.request.Request(f"{base}/api/v1/executions?workflowId=xe7QYDX1kCo32pxg&limit=3", headers={"X-N8N-API-KEY": key})
    with urllib.request.urlopen(req2) as r2:
        data = json.loads(r2.read()).get("data", [])
        for ex in data:
            eid = ex.get("id")
            req3 = urllib.request.Request(f"{base}/api/v1/executions/{eid}?includeData=true", headers={"X-N8N-API-KEY": key})
            with urllib.request.urlopen(req3) as r3:
                detail = json.loads(r3.read())
                run_data = detail.get("data", {}).get("resultData", {}).get("runData", {})
                if "Parse Enhanced Reply" in run_data:
                    out = run_data["Parse Enhanced Reply"][0]["data"]["main"][0][0]["json"]
                    reply_text = out.get("reply_text", "")
                    print(f"\n==================================================")
                    print(f"[{name}] Inbound: \"{message}\"")
                    print(f"Execution ID: {eid}")
                    print(f"Reply:")
                    print("--------------------------------------------------")
                    print(reply_text)
                    print(f"==================================================")
                    break

if __name__ == "__main__":
    test_scenario("Scenario 1: Budget & Size Given", "1500 sq ft dekh raha hoon 60 lakh budget hai")
    test_scenario("Scenario 2: User says OK", "ok")
    test_scenario("Scenario 3: User says Book Visit", "book visit")
    test_scenario("Scenario 4: User gives Day and Time", "Sunday subah 11 baje chalega")
