#!/usr/bin/env python3
"""Send property-interest alerts to the assigned project salesperson via Interakt."""
from __future__ import annotations

import json
import sys
from pathlib import Path

BODY = r'''={{ (() => {
  const lead = $('Rule-Based Scoring Engine').first().json || {};
  let to = String(lead.primary_salesperson_phone || lead.salesperson_phone || '').replace(/\D/g, '');
  if (to.length === 10 && /^[6-9]/.test(to)) to = '91' + to;
  if (!to) throw new Error('notify_missing_project_sales_phone');
  const clean = (v) => String(v == null ? '' : v).replace(/[\t\r\n]+/g, ' ').replace(/ {3,}/g, '  ').trim().slice(0, 1024);
  const displayPhone = (v) => {
    const digits = String(v || '').replace(/\D/g, '');
    return digits.length === 10 ? '+91' + digits : (digits ? '+' + digits : 'Not available');
  };
  const project = String(lead.primary_project_name || lead.property_interest || lead.project_name || 'Project').trim();
  const preference = String(lead.message_body || lead.message || lead.last_message || 'Property enquiry').trim();
  const score = String(lead.new_score || lead.score || '').trim();
  const bodyValues = [
    project,
    String(lead.name || 'Unknown'),
    displayPhone(lead.phone),
    String(lead.lead_id || lead.id || 'Not available'),
    'Property enquiry' + (score ? ' (score ' + score + ')' : ''),
    preference,
  ].map(clean);
  const templateName = String($env.SSP_WA_TPL_SALES_HANDOFF || 'ssp_sales_lead_handoff').trim();
  const languageCode = String($env.INTERAKT_TEMPLATE_LANG || $env.SSP_WA_TEMPLATE_LANG || 'en').trim();
  if (!templateName) throw new Error('wa_sales_handoff_template_missing');
  if (String($env.INTERAKT_API_KEY || '').trim()) {
    const local = to.startsWith('91') && to.length > 10 ? to.slice(2) : to;
    return { countryCode: '+91', phoneNumber: local, type: 'Template', template: { name: templateName, languageCode, bodyValues } };
  }
  return { messaging_product: 'whatsapp', to, type: 'template', template: { name: templateName, language: { code: languageCode }, components: [{ type: 'body', parameters: bodyValues.map((text) => ({ type: 'text', text })) }] } };
})() }}'''


def patch(workflow: dict) -> dict:
    notified = False
    for node in workflow.get('nodes', []):
        if node.get('name') == 'Notify Salesperson - Properties1':
            node.setdefault('parameters', {})['jsonBody'] = BODY
            notified = True
        if node.get('name') == 'Parse Enhanced Reply':
            code = node.setdefault('parameters', {}).get('jsCode', '')
            old = " || /call|number|phone|mam|priyanka/i.test(recent)"
            if old in code:
                node['parameters']['jsCode'] = code.replace(old, '', 1)
    if not notified:
        raise SystemExit('Notify Salesperson - Properties1 node not found')
    return workflow


def slim(workflow: dict) -> dict:
    return {'name': workflow['name'], 'nodes': workflow['nodes'], 'connections': workflow.get('connections', {}),
            'staticData': workflow.get('staticData'), 'settings': {'executionOrder': (workflow.get('settings') or {}).get('executionOrder', 'v1')}}


if __name__ == '__main__':
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('/tmp/vaani-live.json')
    print(json.dumps(slim(patch(json.loads(src.read_text(encoding='utf-8'))))))
