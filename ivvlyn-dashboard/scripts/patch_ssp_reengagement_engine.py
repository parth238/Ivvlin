#!/usr/bin/env python3
"""Patch SSP's hourly follow-up engine for reply-aware re-engagement."""
import json, os, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
env = {}
for line in (ROOT / '.env.local').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        k, v = line.split('=', 1); env[k.strip()] = v.strip().strip('"').strip("'")
base, key, wid = env['N8N_BASE_URL'].rstrip('/'), env['N8N_API_KEY'], env['N8N_WORKFLOW_ID']
url = f'{base}/api/v1/workflows/{wid}'
with urllib.request.urlopen(urllib.request.Request(url, headers={'X-N8N-API-KEY': key}), timeout=60) as r: wf = json.load(r)
nodes = {n['name']: n for n in wf['nodes']}
calc = nodes['Smart Action Calculator']['parameters']['jsCode']

# A reply pauses only until Vaani has answered it.  Thereafter, the next
# template becomes due after 48h of customer silence, retaining new_step.
old = "const hours=(now-lastContact)/3600000; let action='none'; let newStep=step; let hot=null;\n  if(!stop(row,lastContact) && step>=1 && step<=10) {"
new = """const customerAt=new Date(row.last_reply_at||row.last_customer_message_at||0);\n  const agentAt=new Date(row.last_agent_response_at||row.last_contact_at||0);\n  const waitingForVaani=customerAt.getTime()&&customerAt>agentAt;\n  const reengaging=customerAt.getTime()&&customerAt>lastContact&&agentAt>=customerAt;\n  const anchor=reengaging?agentAt:lastContact; const hours=(now-anchor)/3600000;\n  const baseStop=yes(row.follow_up_paused)||yes(row.cold_locked)||yes(row.dnd)||String(row.mode||'').toLowerCase()==='human'||/site_visit|callback|closed|lost/.test(String(row.stage||'').toLowerCase());\n  let action='none'; let newStep=step; let hot=null;\n  if(!baseStop && !waitingForVaani && (!reengaging||hours>=48) && step>=1 && step<=10) {"""
if old not in calc: raise SystemExit('calculator anchor not found')
calc = calc.replace(old, new).replace("hours>=HOT_DELAYS_HOURS[n-1]", "hours>=Math.max(HOT_DELAYS_HOURS[n-1],reengaging?48:0)")
calc = calc.replace("if(/miracle/.test(project)&&residential) return {prefix:'ssp_hot_miracle_residential_', image:'miracle_r', category:'residential', ext:'png'};", "if(/miracle/.test(project)&&residential) return {prefix:'ssp_hot_miracle_residential_', firstName:'ssp_hot_miracle_residential_1_9h', image:'miracle_r', category:'residential', ext:'png'};")
calc = calc.replace("if(/miracle/.test(project)) return {prefix:'ssp_hot_miracle_residential_', image:'miracle_r', alternatePrefix:'ssp_hot_miracle_commercial_', alternateImage:'miracle_', category:'mixed_unconfirmed', ext:'png'};", "if(/miracle/.test(project)) return {prefix:'ssp_hot_miracle_residential_', firstName:'ssp_hot_miracle_residential_1_9h', image:'miracle_r', category:'residential', ext:'png'};")
calc = calc.replace("hot={name:prefix+templateIndex,header:", "hot={name:(track.firstName&&templateIndex===1?track.firstName:prefix+templateIndex),header:")
nodes['Smart Action Calculator']['parameters']['jsCode'] = calc

# The re-engagement anchor must reflect Vaani's actual response.
u = nodes['Update Lead - Properties']['parameters']['jsonBody']
if 'last_agent_response_at' not in u:
    nodes['Update Lead - Properties']['parameters']['jsonBody'] = u.replace('"last_contact_at": $now.toISO(),', '"last_contact_at": $now.toISO(),\n  "last_agent_response_at": $now.toISO(),')

# Retain Interakt's ID in the message record, not merely in execution data.
log = nodes['Log Followup Message - Properties']['parameters']['jsonBody']
if 'provider_message_id' not in log:
    nodes['Log Followup Message - Properties']['parameters']['jsonBody'] = log.replace("direction: 'outbound',", "direction: 'outbound', provider_message_id: String(($('Send WhatsApp - Properties').item.json||{}).id||'').trim(),")

if '--check' in os.sys.argv:
    assert 'reengaging' in calc and 'waitingForVaani' in calc and 'residential_1_9h' in calc
    print('OK: reply-aware 48h re-engagement, one-track Miracle mapping, and provider logging patched')
    raise SystemExit(0)
payload={'name':wf['name'],'nodes':wf['nodes'],'connections':wf['connections'],'settings':{'executionOrder':(wf.get('settings') or {}).get('executionOrder','v1')}}
req=urllib.request.Request(url,data=json.dumps(payload).encode(),method='PUT',headers={'X-N8N-API-KEY':key,'Content-Type':'application/json'})
with urllib.request.urlopen(req,timeout=60) as r: print('Deployed', json.load(r).get('id',wid))
