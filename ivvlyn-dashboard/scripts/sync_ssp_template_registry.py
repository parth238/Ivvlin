#!/usr/bin/env python3
"""Synchronize every SSP template documented in the canonical template file.

This is a registry sync only: it never sends WhatsApp messages. Existing rows keep
their established purposes; missing names get a stable `template:<name>` purpose.
"""

from __future__ import annotations

import json
import os
import re
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOC = ROOT / "docs" / "whatsapp-templates-ssp-meta.md"
DEFAULT_CLIENT = "370d4053-be24-4368-8f8b-68d8d9da4b03"


def env() -> dict[str, str]:
    out = dict(os.environ)
    for line in (ROOT / ".env.local").read_text().splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            key, value = line.split("=", 1)
            out.setdefault(key.strip(), value.strip())
    return out


def request(method: str, url: str, key: str, body: object | None = None):
    req = urllib.request.Request(
        url,
        method=method,
        data=None if body is None else json.dumps(body).encode(),
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "Prefer": "return=representation,resolution=merge-duplicates",
        },
    )
    with urllib.request.urlopen(req, timeout=45) as response:
        raw = response.read().decode()
        return json.loads(raw) if raw else []


def main() -> int:
    values = env()
    base = values["NEXT_PUBLIC_SUPABASE_URL"].rstrip("/")
    key = values["SUPABASE_SERVICE_ROLE_KEY"]
    client_id = values.get("SSP_CLIENT_ID", DEFAULT_CLIENT)
    # Backticked canonical names only; this avoids prose examples and env keys.
    names = sorted(set(re.findall(r"`(_?ssp_[a-z0-9_]+)`", DOC.read_text())))
    url = base + "/rest/v1/client_message_templates"
    params = urllib.parse.urlencode({
        "client_id": f"eq.{client_id}",
        "select": "id,purpose,provider,template_name",
    })
    existing = request("GET", url + "?" + params, key)
    known_names = {str(row.get("template_name") or "") for row in existing}
    payload = [
        {
            "client_id": client_id,
            "purpose": "template:" + name,
            "provider": "interakt",
            "template_name": name,
            "language": "en",
            "is_active": True,
            "metadata": {"source": "whatsapp-templates-ssp-meta.md"},
        }
        for name in names
        if name not in known_names
    ]
    if payload:
        request("POST", url + "?on_conflict=client_id,purpose,provider", key, payload)
    print(f"documented={len(names)} existing={len(known_names)} added={len(payload)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
