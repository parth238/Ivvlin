#!/usr/bin/env python3
"""
Upsert client_integrations.secrets/config from .env.local (or process env).

Does NOT change n8n behavior — only prepares Supabase for the credential layer.
Never prints secret values.

Usage:
  cd ivvlyn-dashboard
  python3 scripts/seed-client-integration-secrets.py

Optional:
  CLIENT_ID=<uuid>  — default SSP
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SSP_DEFAULT = "370d4053-be24-4368-8f8b-68d8d9da4b03"
AIREN_CLIENT_ID = "1fe4e5ee-beef-493c-8b2d-4e2b64561e47"


def load_env() -> dict[str, str]:
    env: dict[str, str] = dict(os.environ)
    path = ROOT / ".env.local"
    if path.exists():
        for line in path.read_text().splitlines():
            if not line.strip() or line.strip().startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            env.setdefault(k.strip(), v.strip())
    return env


def http_json(method: str, url: str, key: str, body: dict | None = None):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            raw = resp.read().decode()
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        print(f"HTTP {e.code} {url}: {e.read().decode()[:500]}", file=sys.stderr)
        raise


def patch_provider(
    base: str,
    key: str,
    client_id: str,
    provider: str,
    *,
    secrets: dict[str, str] | None = None,
    config: dict | None = None,
) -> None:
    rows = http_json(
        "GET",
        f"{base}/rest/v1/client_integrations?client_id=eq.{client_id}&provider=eq.{provider}&select=id,config,secrets",
        key,
    )
    if not rows:
        print(f"{provider}: MISSING ROW — run credential-layer migration first")
        return
    row = rows[0]
    new_secrets = dict(row.get("secrets") or {})
    new_config = dict(row.get("config") or {})
    if secrets:
        for k, v in secrets.items():
            if v:
                new_secrets[k] = v
    if config:
        for k, v in config.items():
            if v is not None and v != "":
                new_config[k] = v
    out = http_json(
        "PATCH",
        f"{base}/rest/v1/client_integrations?id=eq.{row['id']}",
        key,
        {"secrets": new_secrets, "config": new_config},
    )
    keys = sorted((out[0].get("secrets") or {}).keys()) if out else []
    print(f"{provider}: ok secret_keys={keys}")


def main() -> int:
    env = load_env()
    base = (env.get("NEXT_PUBLIC_SUPABASE_URL") or "").rstrip("/")
    key = env.get("SUPABASE_SERVICE_ROLE_KEY") or ""
    if not base or not key:
        print("Need NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY", file=sys.stderr)
        return 1

    client_id = (env.get("CLIENT_ID") or env.get("SSP_CLIENT_ID") or SSP_DEFAULT).strip()
    print(f"Seeding client_id={client_id}")

    patch_provider(
        base,
        key,
        client_id,
        "interakt",
        secrets={
            "interakt_api_key": env.get("INTERAKT_API_KEY", ""),
            "interakt_webhook_secret": env.get("INTERAKT_WEBHOOK_SECRET", ""),
        },
        config={
            "country_code": env.get("INTERAKT_COUNTRY_CODE", "+91"),
            "whatsapp_display_number": env.get("WHATSAPP_DISPLAY_NUMBER", ""),
            "messaging_provider": env.get("MESSAGING_PROVIDER", "interakt"),
            "template_lang": env.get("INTERAKT_TEMPLATE_LANG")
            or env.get("SSP_WA_TEMPLATE_LANG")
            or "en",
        },
    )

    patch_provider(
        base,
        key,
        client_id,
        "meta",
        secrets={
            "meta_page_access_token": env.get("META_PAGE_ACCESS_TOKEN")
            or env.get("META_ACCESS_TOKEN")
            or "",
            "meta_app_secret": env.get("META_APP_SECRET", ""),
        },
        config={
            "meta_app_id": env.get("META_APP_ID", ""),
            "meta_page_id": env.get("META_PAGE_ID", ""),
            "meta_graph_version": env.get("META_GRAPH_VERSION", "v21.0"),
        },
    )

    patch_provider(
        base,
        key,
        client_id,
        "zoho",
        secrets={
            "zoho_client_secret": env.get("ZOHO_CLIENT_SECRET", ""),
            "zoho_refresh_token": env.get("ZOHO_REFRESH_TOKEN", ""),
        },
        config={
            "zoho_client_id": env.get("ZOHO_CLIENT_ID", ""),
            "accounts_domain": env.get("ZOHO_ACCOUNTS_DOMAIN", "https://accounts.zoho.in"),
            "crm_api_domain": env.get("ZOHO_CRM_API_DOMAIN", "https://www.zohoapis.in"),
        },
    )

    # SellXpert rollout is Airen-only. Never create/patch SellXpert credentials
    # for SSP, whose production CRM remains Zoho.
    sellxpert_env_present = any(
        (env.get(k) or "").strip()
        for k in (
            "SELLXPERT_API_KEY",
            "SELLXPERT_BEARER_TOKEN",
            "SELLXPERT_WEBHOOK_SECRET",
            "SELLXPERT_API_BASE_URL",
            "SELLXPERT_CREATE_LEAD_PATH",
        )
    )
    if client_id != AIREN_CLIENT_ID:
        if sellxpert_env_present:
            print(
                "sellxpert: SKIPPED (Airen-only) — CLIENT_ID is not Airen; "
                "SSP stays on Zoho. Re-run with "
                f"CLIENT_ID={AIREN_CLIENT_ID} to seed SellXpert."
            )
    else:
        patch_provider(
            base,
            key,
            client_id,
            "sellxpert",
            secrets={
                "api_key": env.get("SELLXPERT_API_KEY", ""),
                "bearer_token": env.get("SELLXPERT_BEARER_TOKEN", ""),
                "webhook_secret": env.get("SELLXPERT_WEBHOOK_SECRET", ""),
            },
            config={
                "api_base_url": env.get("SELLXPERT_API_BASE_URL", ""),
                "auth_type": env.get("SELLXPERT_AUTH_TYPE", "bearer"),
                "api_key_header": env.get("SELLXPERT_API_KEY_HEADER", "X-API-Key"),
                "create_lead_method": env.get("SELLXPERT_CREATE_LEAD_METHOD", "POST"),
                "create_lead_path": env.get("SELLXPERT_CREATE_LEAD_PATH", ""),
                "create_response_id_path": env.get("SELLXPERT_CREATE_RESPONSE_ID_PATH", ""),
                "get_lead_path": env.get("SELLXPERT_GET_LEAD_PATH", ""),
                "list_updated_path": env.get("SELLXPERT_LIST_UPDATED_PATH", ""),
                "updated_since_param": env.get("SELLXPERT_UPDATED_SINCE_PARAM", "updated_since"),
                "external_id_field": env.get("SELLXPERT_EXTERNAL_ID_FIELD", "external_id"),
                "webhook_signature_header": env.get(
                    "SELLXPERT_WEBHOOK_SIGNATURE_HEADER", "X-SellXpert-Signature"
                ),
            },
        )
        # Never flip is_active here. Use scripts/activate-airen-sellxpert.mjs
        # after vendor paths + secrets are complete.

    manage = env.get("SSP_VAANI_MANAGE_ALL_INBOUND", "1") in ("1", "true", "True")
    patch_provider(
        base,
        key,
        client_id,
        "vaani",
        config={
            "manage_all_inbound": manage,
            "messaging_provider": env.get("MESSAGING_PROVIDER", "interakt"),
            "template_lang": env.get("INTERAKT_TEMPLATE_LANG")
            or env.get("SSP_WA_TEMPLATE_LANG")
            or "en",
            "country_code": env.get("INTERAKT_COUNTRY_CODE", "+91"),
        },
    )

    print("Done. Keep Docker/VPS env as SSP fallback until n8n is switched.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
