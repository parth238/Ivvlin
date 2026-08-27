import json
import time
import urllib.request

api_key = "OEZSRndPYjliS1A2QmdXWWFlMUVtUEs3TGZtWEE1bjJLV1NzRFRKMWRvMDo="
url = "https://api.interakt.ai/v1/public/message/"

# 1. Send Intro 1 (YouTube Video)
p1 = {
    "countryCode": "+91",
    "phoneNumber": "6265447844",
    "type": "Template",
    "template": {
        "name": "airen_intro_1",
        "languageCode": "en",
        "bodyValues": ["https://youtu.be/0FMlC60emPA?si=CQWh-C5fNX3ni2Ib"]
    }
}

t_str = time.strftime("%H:%M:%S")
print(f"[{t_str}] 1. Sending airen_intro_1...")
req1 = urllib.request.Request(
    url,
    data=json.dumps(p1).encode("utf-8"),
    headers={"Authorization": f"Basic {api_key}", "Content-Type": "application/json"}
)
with urllib.request.urlopen(req1) as r1:
    res1 = json.loads(r1.read())
    print(f"[{time.strftime('%H:%M:%S')}] Intro 1 Queued -> ID: {res1.get('id')}")

# 2. Wait 8 seconds
print(f"[{time.strftime('%H:%M:%S')}] Waiting 8 seconds...")
time.sleep(8)

# 3. Send Intro 2 (Pitch + Sizes + Brochure)
p2 = {
    "countryCode": "+91",
    "phoneNumber": "6265447844",
    "type": "Template",
    "template": {
        "name": "airen_intro_2",
        "languageCode": "en",
        "bodyValues": [
            "Harshit",
            "Safal Garden City",
            "Safal Garden City, Hingoniya, Khatri Khedi, residential plots, landscaped gardens, clubhouse, temple, jogging track, open gym, kids play area, party lawns, tennis & pickleball courts, wide roads.",
            "1100 plots; sizes : 800-2000 sqft",
            "https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/brochures/Safal%20Garden%20City%20Brochure.pdf"
        ]
    }
}

print(f"[{time.strftime('%H:%M:%S')}] 2. Sending airen_intro_2...")
req2 = urllib.request.Request(
    url,
    data=json.dumps(p2).encode("utf-8"),
    headers={"Authorization": f"Basic {api_key}", "Content-Type": "application/json"}
)
with urllib.request.urlopen(req2) as r2:
    res2 = json.loads(r2.read())
    print(f"[{time.strftime('%H:%M:%S')}] Intro 2 Queued -> ID: {res2.get('id')}")
