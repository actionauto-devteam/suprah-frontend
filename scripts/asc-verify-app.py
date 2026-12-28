#!/usr/bin/env python3
"""Verify App Store Connect credentials and the Suprah AI app record."""

from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
import urllib.request

try:
    import jwt
except ImportError:
    sys.stderr.write("PyJWT is required. Install with: pip3 install 'PyJWT[crypto]'\n")
    sys.exit(1)


def make_token(key_id: str, issuer_id: str, key_path: str) -> str:
    with open(key_path, encoding="utf-8") as handle:
        private_key = handle.read()
    now = int(time.time())
    return jwt.encode(
        {
            "iss": issuer_id,
            "iat": now,
            "exp": now + 15 * 60,
            "aud": "appstoreconnect-v1",
        },
        private_key,
        algorithm="ES256",
        headers={"kid": key_id, "typ": "JWT"},
    )


def asc_get(token: str, path: str) -> dict:
    request = urllib.request.Request(
        f"https://api.appstoreconnect.apple.com{path}",
        headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        body = error.read().decode("utf-8", errors="replace")
        raise SystemExit(f"App Store Connect API {path} failed: HTTP {error.code} {body}") from error


def main() -> None:
    key_id = os.environ["ASC_KEY_ID"]
    issuer_id = os.environ["ASC_ISSUER_ID"]
    key_path = os.environ["ASC_KEY_PATH"]
    app_id = os.environ.get("ASC_APP_ID", "6853339631")
    expected_bundle = os.environ.get("IOS_BUNDLE_ID", "com.suprahai.app")

    token = make_token(key_id, issuer_id, key_path)
    payload = asc_get(token, f"/v1/apps/{app_id}")
    data = payload.get("data") or {}
    attributes = data.get("attributes") or {}
    bundle_id = attributes.get("bundleId")
    name = attributes.get("name")
    sku = attributes.get("sku")

    print(f"App Store Connect app {app_id}: name={name!r} bundleId={bundle_id!r} sku={sku!r}")
    if data.get("id") != app_id:
        raise SystemExit(f"Expected app id {app_id}, got {data.get('id')!r}")
    if bundle_id != expected_bundle:
        raise SystemExit(
            f"App {app_id} bundle ID is {bundle_id!r}, expected {expected_bundle!r}"
        )
    print("App Store Connect credentials can read the Suprah AI app record.")

    bundle_payload = asc_get(
        token,
        f"/v1/bundleIds?filter[identifier]={expected_bundle}&fields[bundleIds]=identifier,seedId,name",
    )
    bundle_rows = bundle_payload.get("data") or []
    if not bundle_rows:
        raise SystemExit(f"No App Store Connect bundle ID found for {expected_bundle}")
    seed_id = ((bundle_rows[0].get("attributes") or {}).get("seedId") or "").strip()
    if len(seed_id) != 10:
        raise SystemExit(f"Bundle ID {expected_bundle} did not return a 10-character seedId/team ID")
    print(f"Derived Apple team ID from bundle seedId: {seed_id}")

    github_env = os.environ.get("GITHUB_ENV")
    if github_env:
        with open(github_env, "a", encoding="utf-8") as handle:
            handle.write(f"ASC_DERIVED_TEAM_ID={seed_id}\n")


if __name__ == "__main__":
    main()
