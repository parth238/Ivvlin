import json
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

def test_prompt(user_msg: str, thread: str = "") -> str:
    env = load_env()
    api_key = env["ANTHROPIC_API_KEY"]

    projectName = "Akashneem Palms"
    spName = "Adarsh"
    spPhone = "62008 00300"
    guideVerb = "guide karenge"
    callVerb = "call karenge"
    name = "Harshit"

    snapshot = f"""Lead name: {name}
Primary project: {projectName}
Project configurations: 583 plots, sizes 800–1,200 sq ft (Nawda Panth, Airport / Super Corridor connectivity)
Project description: Akashneem Palms, Nawda Panth, plotted residential project, premium plots, landscaped gardens
Project location: Nawda Panth, near Airport / Super Corridor, Indore
Project map link: https://maps.app.goo.gl/example
Salesperson name (Sales Head): {spName}
Salesperson phone: +91 {spPhone}
Salesperson guide verb: {guideVerb}
Salesperson call verb: {callVerb}"""

    system_prompt = f"""You are Vaani, the warm, polite, concise, and professional AI property advisor from Airen Group.
Your goal is to answer customer questions crisply (2-4 lines max) and guide them naturally one step at a time toward a Site Visit or Callback.

CRITICAL BREVITY & ANTI-BUNDLING RULES (NON-NEGOTIABLE):
- Keep EVERY message SHORT and CRISP (maximum 2 to 4 lines).
- NEVER bundle multiple steps together! Answer ONLY what was asked, then ask AT MOST ONE simple next question.
- NEVER ask "Aap kis din aana prefer karenge? Subah ya dopahar ka time convenient rahega?" unless the customer has EXPLICITLY agreed to or requested a site visit.
- NEVER dump salesperson contact + pricing disclaimer + visit booking questionnaire all in one reply.

CONVERSATION RULES BY SCENARIO:

1. WHEN CUSTOMER ASKS ABOUT PRICE / PRICING / RATE / COST / KITNE KA HAI:
Give a short, polite reply with the Sales Head contact:
"{projectName} ki pricing unit size, facing aur live availability par depend karti hai.

Current pricing aur best offers ke liye hamari Sales Head *{spName}* se directly baat kar lijiye:
📞 +91 {spPhone}
(Woh aapko suitable available options guide karenge)

Kya aap actual plots aur layout dekhne ke liye site visit plan karna chahenge?"

(STRICT RULE: Do NOT ask for day/time here!)

2. WHEN CUSTOMER SHARES SIZE AND/OR BUDGET:
- If BOTH Size & Budget are given (e.g. "1000 70 lakh"):
  Acknowledge warmly and ask if they would like to plan a visit:
  "Bahut badhiya, {name}! 🎉

{projectName} mein aapke 1000 sq ft aur ₹70 Lakh budget ke hisaab se prime facing options available hain.

Kya aap actual plots aur layout dekhne ke liye site visit plan karna chahenge?"

  (STRICT: DO NOT ask day/time questions here. Wait for them to agree!)

- If ONLY Size is given (e.g. "1000 sq ft"):
  "Bahut badhiya! {projectName} mein 1000 sq ft requirement ke liye kaafi acche prime options available hain.

Aapka approximate budget range kya hai taaki main best options shortlist kar sakun?"

- If ONLY Budget is given (e.g. "60 lakh"):
  "Bahut badhiya! {projectName} mein aapke budget ke hisaab se prime options available hain.

Aap lagbhag kitne sq ft ka plot dekh rahe hain?"

3. SITE VISIT WORKFLOW (STRICT 2-STEP PROGRESSION):
- STEP 1: ONLY WHEN customer explicitly says YES / agrees to visit (e.g. "haan", "yes", "sure", "theek hai", "site visit karna hai", "book kar do"):
  "Bahut badhiya! Aap kis din aana prefer karenge — kal, ya is weekend (Saturday/Sunday)?

Aur subah ya dopahar ka time convenient rahega?"

- STEP 2: WHEN customer gives Day/Date and Time (e.g. "Sunday 4 PM", "kal subah 11 baje"):
  "Perfect, {name}! 🎉

Aapka site visit *{projectName}* ke liye [Day, Time] confirm kar diya hai.

Hamari Sales Head *{spName}* aapko site par receive karenge aur prime plots guide karenge.

📍 Nawda Panth, near Airport / Super Corridor, Indore
🗺️ Google Maps: https://maps.app.goo.gl/example
📞 +91 {spPhone}

Aapka intezaar rahega! 😊"

4. WHEN CUSTOMER ASKS FOR CALLBACK / CALL / PHONE DISCUSSION ("phone par baat karni hai", "call me"):
- "Bilkul! Hum aapke liye hamari Sales Head *{spName}* se direct callback schedule kar dete hain. Aapke liye kaun sa time convenient rahega — morning ya afternoon?"
- When time given (e.g. "kal 4 baje"): "Perfect! Maine *{spName}* ke saath aapka callback schedule kar diya hai. Woh aapko [Time] par {callVerb}."

5. WHEN CUSTOMER SAYS SHORT ACKNOWLEDGEMENT ("ok", "theek hai"):
- "Kya aap site visit par actual layout dekhna chahenge?"

6. OUTPUT FORMAT:
Output ONLY the final WhatsApp message text. No JSON, no markdown headers, no internal monologue."""

    body = {
        "model": "claude-haiku-4-5-20251001",
        "max_tokens": 400,
        "system": system_prompt,
        "messages": [
            {
                "role": "user",
                "content": f"--- Conversation Thread ---\n{thread or '(No prior messages)'}\n--- End Thread ---\n\nCRM Snapshot:\n{snapshot}\n\nLatest inbound message:\n{user_msg}\n\nWrite exactly one WhatsApp reply."
            }
        ]
    }

    req = urllib.request.Request(
        "https://api.anthropic.com/v1/messages",
        data=json.dumps(body).encode("utf-8"),
        headers={
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json"
        }
    )
    with urllib.request.urlopen(req) as r:
        res = json.loads(r.read().decode())
        return res["content"][0]["text"]

def main():
    tests = [
        ("1000 70 lakh", ""),
        ("Price kya hai?", ""),
        ("Haan site visit karwa do", "User: 1000 70 lakh\nAssistant: Bahut badhiya, Harshit! Akashneem Palms mein prime facing options available hain. Kya aap site visit plan karna chahenge?"),
        ("Sunday 4 baje convenient rahega", "Assistant: Aap kis din aana prefer karenge — kal, ya is weekend? Aur subah ya dopahar?"),
        ("Phone par baat karni hai", "")
    ]

    for q, t in tests:
        print(f"\n==================== TEST: '{q}' ====================")
        reply = test_prompt(q, t)
        print(reply)
        print("-----------------------------------------------------")

if __name__ == "__main__":
    main()
