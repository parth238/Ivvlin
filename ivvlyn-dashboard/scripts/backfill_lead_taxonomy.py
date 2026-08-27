#!/usr/bin/env python3
"""Canonicalize existing `leads.primary_source` and known project aliases."""
from __future__ import annotations
import argparse, concurrent.futures, json, os, re, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def env():
  for line in (ROOT / '.env.local').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
      k,v=line.split('=',1); os.environ.setdefault(k.strip(),v.strip().strip('"').strip("'"))

def source(v):
  s=re.sub(r'[ _-]+',' ',str(v or '').lower()).strip()
  if re.search(r'ctwa|click to whatsapp',s): return 'WhatsApp CTWA'
  if re.search(r'meta|facebook|instagram|lead form|leadgen',s): return 'Meta Lead Form'
  return 'WhatsApp'

def project(*values):
  s=' '.join(str(x or '') for x in values).lower()
  forms={'1690312332388156':'Singapore Miracle','1009602485346155':'Singapore One Street','1681127203135483':'The Grand Virasat','26991139973912878':'Riyasat Mahal','2444429542702159':'Maharaja','1621185668972803':'Oracle City','1545979390490154':'Brokers Form'}
  for key,label in forms.items():
    if key in s:return label
  for pat,label in [(r'broker','Brokers Form'),(r'riyasat','Riyasat Mahal'),(r'maharaja|king estate','Maharaja'),(r'oracle','Oracle City'),(r'luxuria|british grand','Luxuria'),(r'grand virasat|\bvirasat\b','The Grand Virasat'),(r'one street|onestreet','Singapore One Street'),(r'marina','Singapore Marina'),(r'miracle','Singapore Miracle')]:
    if re.search(pat,s):return label
  return ''

def main():
  env(); ap=argparse.ArgumentParser(); ap.add_argument('--execute',action='store_true'); args=ap.parse_args()
  base=os.environ['NEXT_PUBLIC_SUPABASE_URL'].rstrip('/')+'/rest/v1/leads'; key=os.environ['SUPABASE_SERVICE_ROLE_KEY']; headers={'apikey':key,'Authorization':'Bearer '+key,'Content-Type':'application/json'}
  changes=[]; offset=0
  while True:
    q=urllib.parse.urlencode({'select':'id,primary_source,primary_project_name,property_interest,message,sources','order':'created_at.desc','limit':'1000','offset':str(offset)})
    req=urllib.request.Request(base+'?'+q,headers=headers)
    with urllib.request.urlopen(req,timeout=45) as r: rows=json.loads(r.read())
    for row in rows:
      src=source(row.get('primary_source') or row.get('sources'))
      proj=project(row.get('primary_project_name'),row.get('property_interest'),row.get('message'))
      body={}
      if row.get('primary_source')!=src: body['primary_source']=src
      if proj and (row.get('primary_project_name')!=proj or row.get('property_interest')!=proj): body.update(primary_project_name=proj,property_interest=proj)
      if body: changes.append((row['id'],body))
    if len(rows)<1000: break
    offset+=1000
  print(json.dumps({'rows_to_normalize':len(changes),'mode':'execute' if args.execute else 'dry-run'}))
  if not args.execute:return
  def update(change):
    ident,body=change
    req=urllib.request.Request(base+'?id=eq.'+urllib.parse.quote(ident),data=json.dumps(body).encode(),method='PATCH',headers={**headers,'Prefer':'return=minimal'})
    with urllib.request.urlopen(req,timeout=30): pass
  with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
    list(pool.map(update, changes))
  print(json.dumps({'updated':len(changes)}))
if __name__=='__main__': main()
