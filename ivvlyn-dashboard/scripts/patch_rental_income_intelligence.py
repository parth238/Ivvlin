#!/usr/bin/env python3
"""Make rental-income targets distinct from purchase budgets in Vaani's live reply path."""

from __future__ import annotations

import json
import sys
from pathlib import Path

MARKER = "[ivvlyn] rental-income intelligence v1"


def node(workflow: dict, name: str) -> dict:
    for item in workflow.get("nodes", []):
        if item.get("name") == name:
            return item
    raise SystemExit(f"Missing node: {name}")


def patch(workflow: dict) -> dict:
    classifier = node(workflow, "Claude - Extract Signals")
    params = classifier.setdefault("parameters", {})
    fields = params.get("bodyParameters", {}).get("parameters", [])
    message = next((x for x in fields if x.get("name") == "messages"), None)
    if not message:
        raise SystemExit("Claude - Extract Signals messages parameter missing")
    value = str(message.get("value", ""))
    if MARKER not in value:
        value += (
            "\\n\\n" + MARKER + "\\n"
            "Rental-income targets are NEVER purchase budgets. If the lead says rental/rent/ROI/yield "
            "with a monthly amount (for example: '1 lakh monthly rental income'), set "
            "signals.investment_intent=true and signals.rental_income_target=true; set "
            "signals.budget_shared=false unless they separately state an acquisition budget. Put the "
            "monthly target in extracted_data.rental_income_target_text and leave budget_text empty. "
            "These are high-intent investment questions: should_notify_owner=true."
        )
        message["value"] = value

    parser = node(workflow, "Parse Signal Response")
    code = parser.setdefault("parameters", {}).get("jsCode", "")
    parser_marker = "// [ivvlyn] rental-income intelligence v1"
    if parser_marker not in code:
        needle = "let __signals = parsed.signals || {};"
        insert = '''let __signals = parsed.signals || {};
// [ivvlyn] rental-income intelligence v1
const __rentalText = String(__msgBody || '');
const __rentalIncomeTarget = /\\b(rental?|rent|rental\\s*income|rental\\s*yield|yield|roi)\\b/i.test(__rentalText) && (/\\b(monthly|per\\s*month|month|mahina|mahine)\\b/i.test(__rentalText) || (/\\brental\\s*income\\b/i.test(__rentalText) && /\\b\\d+(?:\\.\\d+)?\\s*(?:lakh|lac|lakhs|k)\\b/i.test(__rentalText)));
if (__rentalIncomeTarget) {
  __signals = { ...__signals, investment_intent: true, rental_income_target: true, budget_shared: false };
}
const __rentalTargetText = __rentalIncomeTarget
  ? (__rentalText.match(/(?:₹|rs\\.?|inr)?\\s*\\d+(?:\\.\\d+)?\\s*(?:lakh|lac|lakhs|k)?(?:\\s*(?:per\\s*month|monthly|month|mahina|mahine))?/i)?.[0] || __rentalText)
  : '';
'''
        if needle not in code:
            raise SystemExit("Parse Signal Response insertion point missing")
        code = code.replace(needle, insert, 1)
        code = code.replace(
            "let __shouldNotify = parsed.should_notify_owner || false;",
            "let __shouldNotify = parsed.should_notify_owner || false;\nif (__rentalIncomeTarget) __shouldNotify = true;",
            1,
        )
        code = code.replace(
            "extracted_budget: parsed.extracted_data?.budget_text || '',",
            "extracted_budget: __rentalIncomeTarget ? '' : (parsed.extracted_data?.budget_text || ''),\n    rental_income_target: parsed.extracted_data?.rental_income_target_text || __rentalTargetText,",
            1,
        )
        parser["parameters"]["jsCode"] = code

    rbse = node(workflow, "Rule-Based Scoring Engine")
    code = rbse.setdefault("parameters", {}).get("jsCode", "")
    if MARKER not in code:
        needle = "  let score = Number(lead.current_score || lead.score || 25);"
        insert = '''  // [ivvlyn] rental-income intelligence v1
  const __rentalIntentText = String(lead.message_body || lead.text || '');
  const __rentalIncomeTarget = signals.rental_income_target === true || (
    /\\b(rental?|rent|rental\\s*income|rental\\s*yield|yield|roi)\\b/i.test(__rentalIntentText) &&
    (/\\b(monthly|per\\s*month|month|mahina|mahine)\\b/i.test(__rentalIntentText) || (/\\brental\\s*income\\b/i.test(__rentalIntentText) && /\\b\\d+(?:\\.\\d+)?\\s*(?:lakh|lac|lakhs|k)\\b/i.test(__rentalIntentText)))
  );
  if (__rentalIncomeTarget) {
    signals.investment_intent = true;
    signals.rental_income_target = true;
    signals.budget_shared = false;
  }
  let score = Number(lead.current_score || lead.score || 25);'''
        if needle not in code:
            raise SystemExit("Rule-Based Scoring Engine insertion point missing")
        code = code.replace(needle, insert, 1)
        code = code.replace(
            "    if (signals.site_visit_requested) score += 35;",
            "    if (signals.site_visit_requested) score += 35;\n    if (signals.investment_intent) score += 12;\n    if (signals.rental_income_target) { score += 18; score = Math.max(score, 85); }",
            1,
        )
        code = code.replace(
            "const shouldNotify = signals.site_visit_requested || signals.callback_requested || signals.price_asked || signals.location_asked || signals.not_interested || blocked || score >= 70;",
            "const shouldNotify = signals.site_visit_requested || signals.callback_requested || signals.price_asked || signals.location_asked || signals.rental_income_target || signals.not_interested || blocked || score >= 70;",
            1,
        )
        code = code.replace(
            "  if (signals.budget_shared) parts.push('shared budget');",
            "  if (signals.rental_income_target) parts.push('shared rental-income target: ' + String(lead.rental_income_target || 'monthly rental target'));\n  else if (signals.budget_shared) parts.push('shared budget');",
            1,
        )
        rbse["parameters"]["jsCode"] = code

    reply_parser = node(workflow, "Parse Enhanced Reply")
    code = reply_parser.setdefault("parameters", {}).get("jsCode", "")
    if MARKER not in code:
        needle = '  const inbound = parseInboundDisplay(lead?.message_body || lead?.message || "");'
        replacement = needle + '''
  // [ivvlyn] rental-income intelligence v1
  // Each rental/ROI follow-up can add a meaningful constraint; never discard it as a duplicate.
  if (/\\b(rental?|rent|rental\\s*income|rental\\s*yield|yield|roi)\\b/i.test(inbound)) return false;'''
        if needle not in code:
            raise SystemExit("Parse Enhanced Reply duplicate-guard insertion point missing")
        # Replace only within the duplicate function (the first occurrence is in an unrelated helper).
        start = code.find("function shouldSuppressNearDuplicateInbound")
        segment = code[start:]
        if needle not in segment:
            raise SystemExit("Parse Enhanced Reply duplicate function missing")
        code = code[:start] + segment.replace(needle, replacement, 1)
    price_guard_marker = "// [ivvlyn] price-query duplicate reply v1"
    if price_guard_marker not in code:
        needle = "  const wantsPrice = wantsPricingInquiry(inbound);"
        replacement = needle + '''
  // [ivvlyn] price-query duplicate reply v1
  // A follow-up asking for a particular size/rate needs a human handoff, never silence.
  if (wantsPrice) return false;'''
        start = code.find("function shouldSuppressNearDuplicateInbound")
        segment = code[start:]
        if needle not in segment:
            raise SystemExit("Parse Enhanced Reply price duplicate insertion point missing")
        code = code[:start] + segment.replace(needle, replacement, 1)
    reply_marker = "// [ivvlyn] rental-income reply override v1"
    if reply_marker not in code:
        needle = "if (wantsBudgetFitReply(inboundEarly)) {"
        replacement = '''// [ivvlyn] rental-income reply override v1
if (/\\b(rental?|rent|rental\\s*income|rental\\s*yield|yield|roi)\\b/i.test(inboundEarly)) {
  const who = toDisplayName(lead?.name) || 'aap';
  const specialist = String(lead?.primary_salesperson_name || '').trim();
  const phone = formatSpPhone(lead?.primary_salesperson_phone || '');
  text = `${who}, aapka *one-lakh monthly rental income* target hai — purchase budget nahi.\\n\\n`
    + `Is target ke liye *Singapore One Street* ke showroom, shop aur office options pehle evaluate karna best rahega.\\n\\n`
    + `Exact purchase budget aur expected rent unit size, facing aur tenant demand par depend karte hain.`
    + (specialist && phone ? `\\n\\n*${specialist}* verified options share karengi.\\n📞 ${phone}` : '')
    + `\\n\\nAap showroom, shop ya office mein kya prefer karenge?`;
} else if (wantsBudgetFitReply(inboundEarly)) {'''
        if needle not in code:
            raise SystemExit("Parse Enhanced Reply budget-fit insertion point missing")
        code = code.replace(needle, replacement, 1)
    code = code.replace(
        "aapka target *₹1 lakh/month rental income* hai",
        "aapka *one-lakh monthly rental income* target hai",
    )
    reply_parser["parameters"]["jsCode"] = code

    return workflow


def slim(workflow: dict) -> dict:
    return {
        "name": workflow["name"],
        "nodes": workflow["nodes"],
        "connections": workflow.get("connections", {}),
        "staticData": workflow.get("staticData"),
        "settings": {"executionOrder": (workflow.get("settings") or {}).get("executionOrder", "v1")},
    }


if __name__ == "__main__":
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/wf-live.json")
    print(json.dumps(slim(patch(json.loads(source.read_text(encoding="utf-8"))))))
