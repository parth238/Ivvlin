#!/usr/bin/env python3
"""
Demo test: fetch SSP credentials from Supabase, ping Meta/Interakt,
and verify env fallback when Supabase secrets are empty.

Never prints secret values. Does not message real leads.

Usage:
  cd ivvlyn-dashboard && python3 scripts/test-client-integrations-demo.py
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SSP = "370d4053-be24-4368-8f8b-68d8d9da4b03"


def load_env() -> dict[str, str]:
    env = dict(os.environ)
    path = ROOT / ".env.local"
    if path.exists():
        for line in path.read_text().splitlines():
            if not line.strip() or line.strip().startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            env.setdefault(k.strip(), v.strip())
    return env


def rpc(base: str, key: str, name: str, args: dict):
    req = urllib.request.Request(
        f"{base}/rest/v1/rpc/{name}",
        data=json.dumps(args).encode(),
        method="POST",
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode())


def http_status(method: str, url: str, headers: dict | None = None, body: dict | None = None):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, resp.read()[:240].decode(errors="replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read()[:240].decode(errors="replace")


def get_cred(base: str, key: str, env: dict, provider: str, *, force_empty_supabase: bool = False):
    secrets: dict = {}
    config: dict = {}
    source = "env"

    if not force_empty_supabase:
        try:
            row = rpc(base, key, "get_client_integration", {"p_client_id": SSP, "p_provider": provider})
            if row:
                secrets = dict(row.get("secrets") or {})
                config = dict(row.get("config") or {})
                source = "supabase"
        except Exception as e:
            print(f"  supabase error ({provider}): {type(e).__name__}: {e}")

    if provider == "interakt" and not secrets.get("interakt_api_key"):
        secrets["interakt_api_key"] = env.get("INTERAKT_API_KEY", "")
        if secrets["interakt_api_key"]:
            source = "env_fallback" if source == "supabase" else "env"
    if provider == "meta" and not secrets.get("meta_page_access_token"):
        secrets["meta_page_access_token"] = env.get("META_PAGE_ACCESS_TOKEN") or env.get("META_ACCESS_TOKEN") or ""
        if secrets["meta_page_access_token"]:
            source = "env_fallback" if source == "supabase" else "env"
        if not config.get("meta_page_id"):
            config["meta_page_id"] = env.get("META_PAGE_ID", "")

    return {"secrets": secrets, "config": config, "source": source}


def main() -> int:
    env = load_env()
    base = (env.get("NEXT_PUBLIC_SUPABASE_URL") or "").rstrip("/")
    key = env.get("SUPABASE_SERVICE_ROLE_KEY") or ""
    if not base or not key:
        print("Need NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY", file=sys.stderr)
        return 1

    print("=== Supabase fetch ===")
    for prov in ("interakt", "meta", "zoho", "vaani"):
        c = get_cred(base, key, env, prov)
        print(f"  {prov}: source={c['source']} secret_keys={sorted(c['secrets'].keys())}")

    print("\n=== Meta Graph (prefer Supabase) ===")
    meta = get_cred(base, key, env, "meta")
    token = meta["secrets"].get("meta_page_access_token", "")
    page_id = meta["config"].get("meta_page_id") or "837177003061836"
    if not token:
        print("  FAIL: no token in Supabase or env")
    else:
        status, body = http_status(
            "GET",
            f"https://graph.facebook.com/v21.0/{page_id}?fields=id,name&access_token={token}",
        )
        ok = status == 200 and '"id"' in body
        print(f"  source={meta['source']} http={status} ok={ok}")
        if not ok:
            print(f"  body={body[:160]!r}")

    print("\n=== Interakt auth (prefer Supabase) ===")
    ik = get_cred(base, key, env, "interakt")
    api_key = ik["secrets"].get("interakt_api_key", "")
    if not api_key:
        print("  FAIL: no Interakt key")
    else:
        status, body = http_status(
            "POST",
            "https://api.interakt.ai/v1/public/message/",
            headers={"Authorization": "Basic " + api_key.strip(), "Content-Type": "application/json"},
            body={
                "countryCode": "+91",
                "phoneNumber": "0000000000",
                "type": "Text",
                "data": {"message": "ivvlyn-cred-demo"},
            },
        )
        print(f"  source={ik['source']} http={status} auth_accepted={status not in (401, 403)}")

    print("\n=== Env fallback (force empty Supabase) ===")
    fb = get_cred(base, key, env, "interakt", force_empty_supabase=True)
    print(f"  interakt source={fb['source']} has_key={bool(fb['secrets'].get('interakt_api_key'))}")
    meta_fb = get_cred(base, key, env, "meta", force_empty_supabase=True)
    print(f"  meta source={meta_fb['source']} has_token={bool(meta_fb['secrets'].get('meta_page_access_token'))}")

    print("\n=== Templates + routing ===")
    tpl = rpc(base, key, "get_client_message_template_map", {"p_client_id": SSP, "p_provider": "interakt"})
    print(f"  templates={len(tpl or {})}")
    print("  meta_page ->", rpc(base, key, "resolve_client_id_from_meta_page", {"p_page_id": "837177003061836"}))
    print("  wa ->", rpc(base, key, "resolve_client_id_from_wa_number", {"p_phone": "919644326000"}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
