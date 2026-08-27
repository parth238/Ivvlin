#!/usr/bin/env python3
"""Enable professional Vaani onboarding for normal inbound WhatsApp messages."""

from __future__ import annotations

import json
import sys
import uuid
from copy import deepcopy
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]

ORGANIC_GATE = r'''// [ivvlyn] Vaani engagement gate: all normal WhatsApp inbound is eligible
const current = $input.first().json || {};
let normalized = {};
try { normalized = $('Normalize Lead Data').first().json || {}; } catch (e) {}

function isVaaniActiveProject(row) {
  const r = row || {};
  const text = [
    r.primary_project_name, r.property_interest, r.ad_project, r.project,
    r.project_name, r.project_slug, r.extra?.project_slug,
  ].map((v) => String(v || '').toLowerCase()).join(' ');
  const source = [r.primary_source, r.source, r.sources, r.message, r.message_body]
    .map((v) => String(v || '').toLowerCase()).join(' ');

  // A direct WhatsApp greeting has no campaign/project metadata yet.  It is an
  // intentional new inquiry, so allow Vaani to greet and qualify it using the
  // tenant's active inventory fetched earlier in this workflow.
  const isNormalWhatsappInbound = /(?:interakt|whatsapp)[_\s-]*inbound|organic[_\s-]*inbound/.test(source);
  if (isNormalWhatsappInbound) return true;

  const isZepto = /(^|\s)#zepto\b/.test(source);
  const isZeptoProject = /\bmiracle\b|\bnavlakha\b|\bone\s*street\b|\bonestreet\b|\blig\s*square\b|\bmarina\b|\bgrand\s+virasat\b|\bvirasat\b|\briyasat\b|\bmaharaja\b|\bking\s+estate\b|\bluxuria\b/.test(text);
  if (isZepto && isZeptoProject) return true;

  const isNormalSource = /ctwa|meta[ _-]*lead[ _-]*form/.test(source);
  const isNormalProject = /\bmiracle\b|\bnavlakha\b|\bone\s*street\b|\bonestreet\b|\blig\s*square\b/.test(text);
  return isNormalSource && isNormalProject;
}

const engagementAllowed = isVaaniActiveProject({ ...normalized, ...current });
return [{ json: {
  ...current,
  vaani_engagement_allowed: engagementAllowed,
  vaani_engagement_reason: engagementAllowed ? '' : 'project_not_vaani_active',
} }];'''


WELCOME_PROMPT = r'''={{ JSON.stringify((() => {
  const r = $('Fetch Client Config').first().json;
  const fc = Array.isArray(r) ? (r[0] || {}) : (r || {});
  const nd = $('Normalize Lead Data').item.json || {};
  const bm = $('Budget Matcher').first().json || {};
  const firstName = (raw) => {
    const n = String(raw || '').trim();
    if (!n || /^(test|whatsapp lead|unknown|user|lead|customer|demo)$/i.test(n)) return 'there';
    return n.split(/\s+/)[0] || 'there';
  };
  const who = firstName(nd.name);
  const message = String(nd.message || nd.message_text || 'property inquiry').trim();
  const organic = Boolean(bm.organic_greeting) && !nd.ctwa_matched && !bm.ctwa_matched;
  const projectName = String(bm.primary_project?.display_name || bm.primary_project_name || nd.primary_project_name || 'our project').trim();
  const brochure = String(bm.primary_brochure_url || '').trim();
  const organicPrompt = 'NEW ORGANIC WHATSAPP INQUIRY.\n'
    + 'Customer name: ' + who + '\nCustomer message: ' + message + '\n\n'
    + 'Respond with exactly this formatted WhatsApp greeting (replace ' + who + ' with customer name):\n\n'
    + 'Hi ' + who + '!\n\n'
    + '😊 Main Vaani hoon, Sarthak Singapore Group se — Indore ke sabse trusted developers, 25 saal ka experience aur 60+ successful projects.\n\n'
    + 'Hamare paas residential apartments, premium plots, aur commercial spaces hain.\n\n'
    + 'Aap kisme interested hain — Investment ya Residential? Aur aapka approximate budget kya hai?\n\n'
    + 'Return ONLY this message text, no extra lines.';
  const matchedPrompt = 'NEW LEAD. Customer: ' + who + '\nMessage: ' + message + '\nMatched project: ' + projectName + '\nBrochure: ' + (brochure || 'not available') + '\n\n'
    + 'Write one professional customer-visible WhatsApp response. Introduce Vaani from Sarthak Singapore Group, discuss only the matched project, use the brochure URL only if provided, and ask one qualifying question about budget and configuration. Use feminine Hindi and return only the message.';
  return {
    model: fc.claude_model || 'claude-haiku-4-5-20251001',
    max_tokens: 500,
    system: String(fc.system_prompt || ''),
    messages: [{ role: 'user', content: organic ? organicPrompt : matchedPrompt }],
  };
})()) }}'''

ORGANIC_INTRO_GUARD = r'''// [ivvlyn] Send only one greeting for a normal organic WhatsApp message.
let lead = {};
try { lead = $('Normalize Lead Data').first().json || {}; } catch (e) {}
const source = [lead.primary_source, lead.source, lead.sources]
  .map((v) => String(v || '').toLowerCase()).join(' ');
const isOrganicWhatsapp = /(?:interakt|whatsapp)[_\s-]*inbound|organic[_\s-]*inbound/.test(source);
return isOrganicWhatsapp ? [] : $input.all();'''

NORMALIZE_LEAD_LOOKUP = r'''// [ivvlyn] Database business key is ivvlin_lead_id; retain lead_id for legacy workflow nodes.
const raw = $input.first().json;
let row = null;
if (Array.isArray(raw)) {
  row = raw.length ? raw[0] : null;
} else if (raw && typeof raw === 'object' && (raw.ivvlin_lead_id || raw.lead_id)) {
  row = raw;
}
if (row) {
  row = { ...row, lead_id: String(row.lead_id || row.ivvlin_lead_id || '').trim() };
}
const hasLead = !!(row && row.lead_id);
return [{ json: { hasLead, leadRow: row } }];'''

BROCHURE_GATE_PREFIX = r'''// [ivvlyn] Organic WhatsApp greetings receive only the Vaani greeting.  A brochure
// is sent only after the customer asks for one or states a specific need.
const inboundSource = [lead.primary_source, lead.source, lead.sources]
  .map((v) => String(v || '').toLowerCase()).join(' ');
const isOrganicWhatsapp = /(?:interakt|whatsapp)[_\s-]*inbound|organic[_\s-]*inbound/.test(inboundSource);
'''

PREPARE_WA_REQUEST_ORGANIC = r'''function buildOrganicGreetingWelcome(lead) {
  const who = toDisplayFirstName(lead?.name) || 'there';
  return (
    'Hi ' + who + '!\n\n' +
    '😊 Main Vaani hoon, Sarthak Singapore Group se — Indore ke sabse trusted developers, 25 saal ka experience aur 60+ successful projects.\n\n' +
    'Hamare paas residential apartments, premium plots, aur commercial spaces hain.\n\n' +
    'Aap kisme interested hain — Investment ya Residential? Aur aapka approximate budget kya hai?'
  );
}'''


def node_by_name(workflow: dict[str, Any], name: str) -> dict[str, Any]:
    for node in workflow.get('nodes', []):
        if node.get('name') == name:
            return node
    raise ValueError(f'Missing workflow node: {name}')


def patch_workflow(workflow: dict[str, Any]) -> dict[str, Any]:
    patched = deepcopy(workflow)
    node_by_name(patched, 'Check New Lead Project Engagement')['parameters']['jsCode'] = ORGANIC_GATE
    node_by_name(patched, 'Claude API - Generate Message')['parameters']['jsonBody'] = WELCOME_PROMPT
    node_by_name(patched, 'Normalize Lead Lookup')['parameters']['jsCode'] = NORMALIZE_LEAD_LOOKUP
    lead_found = node_by_name(patched, 'Check Lead Found')
    lead_found['parameters']['conditions']['conditions'][0]['leftValue'] = (
        '={{ !!( $json.lead_id || $json.ivvlin_lead_id || '
        '(Array.isArray($json) && ($json[0]?.lead_id || $json[0]?.ivvlin_lead_id)) ) }}'
    )
    
    # 1. Update Parse Enhanced Reply with full parse-enhanced-reply-minimal.js
    minimal_path = ROOT / 'scripts' / 'parse-enhanced-reply-minimal.js'
    if minimal_path.is_file():
        enhanced = node_by_name(patched, 'Parse Enhanced Reply')
        enhanced['parameters']['jsCode'] = minimal_path.read_text(encoding='utf-8')

    # 2. Patch Vaani Engagement Router (do not default organic new leads to Miracle)
    router_node = node_by_name(patched, 'Vaani Engagement Router')
    router_code = router_node['parameters']['jsCode']
    old_router_proj = "(isZeptoCtwa ? 'Singapore Miracle' : 'Singapore Miracle')"
    new_router_proj = "(isZeptoCtwa ? 'Singapore Miracle' : '')"
    if old_router_proj in router_code:
        router_node['parameters']['jsCode'] = router_code.replace(old_router_proj, new_router_proj)

    # 3. Patch Budget Matcher
    budget_matcher = node_by_name(patched, 'Budget Matcher')
    budget_code = budget_matcher['parameters']['jsCode']
    budget_code = budget_code.replace(
        '(hi|hii|hey|hello|namaste|good\\s*(morning|afternoon|evening)|gm)',
        '(?:hi+|hey+|hello+|namaste|good\\s*(morning|afternoon|evening)|gm|hlo|hola)',
    ).replace(
        '(hi|hii|hey|hello|namaste|good\\\\s*(morning|afternoon|evening)|gm)',
        '(?:hi+|hey+|hello+|namaste|good\\\\s*(morning|afternoon|evening)|gm|hlo|hola)',
    )
    budget_matcher['parameters']['jsCode'] = budget_code

    # 4. Patch Prep New Lead Payload
    new_lead = node_by_name(patched, 'Prep New Lead Payload')
    new_lead_code = new_lead['parameters']['jsCode']
    old_project_line = "const project = routed.primary_project_name || routed.ad_project || ev.ad_project || 'Singapore Miracle';"
    new_project_lines = """const organicGreeting = !routed.ctwa_matched && (
  /^(?:hi+|hey+|hello+|namaste|good\\s*(morning|afternoon|evening)|gm|hlo|hola)(?:[!,.?\\s]+)?$/i.test(String(ev.text || '').trim()) ||
  routed.vaani_gate_reason === 'organic_inbound_lead'
);
// A greeting has no project preference. Do not silently attach the fallback
// project: Vaani must introduce the live inventory and let the customer choose.
const project = organicGreeting ? '' : (routed.primary_project_name || routed.ad_project || ev.ad_project || '');"""
    if old_project_line in new_lead_code:
        new_lead['parameters']['jsCode'] = new_lead_code.replace(old_project_line, new_project_lines)
    elif 'const organicGreeting =' in new_lead_code:
        pass
    else:
        raise ValueError('Could not locate new-lead project fallback to patch')

    # 5. Patch Prepare WA Request
    prep_wa = node_by_name(patched, 'Prepare WA Request')
    prep_wa_code = prep_wa['parameters']['jsCode']
    
    # Replace buildOrganicGreetingWelcome in Prepare WA Request
    if 'function buildOrganicGreetingWelcome' in prep_wa_code:
        start_idx = prep_wa_code.find('function buildOrganicGreetingWelcome')
        end_idx = prep_wa_code.find('function buildBrokerWelcomeMessage', start_idx)
        if start_idx != -1 and end_idx != -1:
            prep_wa_code = prep_wa_code[:start_idx] + PREPARE_WA_REQUEST_ORGANIC + '\n\n' + prep_wa_code[end_idx:]
    
    # Ensure isOrganicLead sets text = buildOrganicGreetingWelcome(lead) and bypasses claudeText overwrite
    old_text_select = "let text = buildWelcomeMessage(lead, bm);"
    new_text_select = """const isOrganicLead = bm.organic_greeting || (!lead.ctwa_matched && !bm.ctwa_matched && !isBrokerLead(lead, bm) && !lead.meta_leadgen_id && !lead.form_id && !bm.meta_form_id);
let text = isOrganicLead ? buildOrganicGreetingWelcome(lead) : buildWelcomeMessage(lead, bm);"""
    if old_text_select in prep_wa_code:
        prep_wa_code = prep_wa_code.replace(old_text_select, new_text_select)

    old_claude_check = "if (claudeText && claudeText.length >= 40) {"
    new_claude_check = "if (!isOrganicLead && claudeText && claudeText.length >= 40) {"
    if old_claude_check in prep_wa_code:
        prep_wa_code = prep_wa_code.replace(old_claude_check, new_claude_check)

    prep_wa['parameters']['jsCode'] = prep_wa_code

    # 6. Patch Brochure Gate
    brochure_gate = node_by_name(patched, 'Brochure Gate')
    brochure_code = brochure_gate['parameters']['jsCode']
    if 'isOrganicWhatsapp' not in brochure_code:
        brochure_gate['parameters']['jsCode'] = brochure_code.replace(
            "const stage = lead.stage || 'new';",
            "const stage = lead.stage || 'new';\n" + BROCHURE_GATE_PREFIX,
        ).replace(
            'const shouldSend = (sendPrimary || sendAlternate) && !alreadySent;',
            'const shouldSend = !isOrganicWhatsapp && (sendPrimary || sendAlternate) && !alreadySent;',
        )

    # 7. Intro video guard
    guard_name = 'Skip Intro Video for Organic WhatsApp'
    connections = patched.setdefault('connections', {})
    if not any(node.get('name') == guard_name for node in patched.get('nodes', [])):
        patched['nodes'].append({
            'id': str(uuid.uuid4()),
            'name': guard_name,
            'type': 'n8n-nodes-base.code',
            'typeVersion': 2,
            'position': [650, 1450],
            'parameters': {'mode': 'runOnceForAllItems', 'language': 'javaScript', 'jsCode': ORGANIC_INTRO_GUARD},
        })
        zepto = connections.get('Zepto CTWA First Touch?', {})
        for output in zepto.get('main', []):
            for edge in output:
                if edge.get('node') == 'Send Intro Video Link':
                    edge['node'] = guard_name
        connections[guard_name] = {'main': [[{'node': 'Send Intro Video Link', 'type': 'main', 'index': 0}]]}
    return patched


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit('usage: patch_enable_organic_vaani.py INPUT.json OUTPUT.json')
    source, output = map(Path, sys.argv[1:])
    output.write_text(json.dumps(patch_workflow(json.loads(source.read_text())), indent=2) + '\n')


if __name__ == '__main__':
    main()
