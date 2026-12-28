#!/usr/bin/env python3
"""Create or refresh App Store signing assets with an App Store Connect API key."""

from __future__ import annotations

import base64
import json
import os
import plistlib
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

try:
    import jwt
except ImportError:
    sys.stderr.write("PyJWT is required.\n")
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


def asc_request(token: str, method: str, path: str, body: dict | None = None) -> dict:
    data = None if body is None else json.dumps(body).encode("utf-8")
    request = urllib.request.Request(
        f"https://api.appstoreconnect.apple.com{path}",
        data=data,
        method=method,
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=90) as response:
            raw = response.read().decode("utf-8")
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as error:
        detail = error.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"{method} {path} failed: HTTP {error.code} {detail}") from error


def run(command: list[str]) -> None:
    subprocess.run(command, check=True)


def find_bundle(token: str, identifier: str) -> dict:
    payload = asc_request(
        token,
        "GET",
        f"/v1/bundleIds?filter[identifier]={identifier}&include=bundleIdCapabilities",
    )
    rows = payload.get("data") or []
    if not rows:
        raise SystemExit(f"No bundle ID registered for {identifier}")
    capabilities = [
        ((item.get("attributes") or {}).get("capabilityType") or item.get("id"))
        for item in payload.get("included") or []
        if item.get("type") == "bundleIdCapabilities"
    ]
    print(f"Bundle ID {identifier} capabilities: {capabilities or ['(none listed)']}")
    return rows[0]


def create_certificate(token: str, csr_pem: str) -> dict:
    last_error = None
    for certificate_type in ("DISTRIBUTION", "IOS_DISTRIBUTION"):
        try:
            payload = asc_request(
                token,
                "POST",
                "/v1/certificates",
                {
                    "data": {
                        "type": "certificates",
                        "attributes": {
                            "csrContent": csr_pem,
                            "certificateType": certificate_type,
                        },
                    }
                },
            )
            print(f"Created {certificate_type} certificate {payload['data']['id']}")
            return payload["data"]
        except RuntimeError as error:
            last_error = error
            print(f"Certificate type {certificate_type} was rejected: {error}")
    raise SystemExit(
        "Could not create an Apple Distribution certificate with this API key. "
        "App Manager keys often cannot create distribution certificates. "
        "Create an Admin App Store Connect API key, or upload a distribution .p12. "
        f"Last error: {last_error}"
    )


def ensure_profile(token: str, bundle: dict, certificate_id: str, profile_name: str) -> dict:
    bundle_id = bundle["id"]
    existing = asc_request(
        token,
        "GET",
        f"/v1/profiles?filter[name]={urllib.request.quote(profile_name)}&limit=20",
    )
    for row in existing.get("data") or []:
        attributes = row.get("attributes") or {}
        if attributes.get("profileState") == "ACTIVE":
            print(f"Reusing existing profile {attributes.get('name')} ({row['id']})")
            return row

    payload = asc_request(
        token,
        "POST",
        "/v1/profiles",
        {
            "data": {
                "type": "profiles",
                "attributes": {
                    "name": profile_name,
                    "profileType": "IOS_APP_STORE",
                },
                "relationships": {
                    "bundleId": {"data": {"type": "bundleIds", "id": bundle_id}},
                    "certificates": {
                        "data": [{"type": "certificates", "id": certificate_id}]
                    },
                },
            }
        },
    )
    print(f"Created App Store profile {payload['data']['id']}")
    return payload["data"]


def install_identity(work: Path, key_path: Path, cert_der: bytes, p12_password: str) -> str:
    cert_path = work / "distribution.cer"
    pem_path = work / "distribution.pem"
    p12_path = work / "distribution.p12"
    wwdr_path = work / "AppleWWDRCAG3.cer"
    keychain = work / "signing.keychain-db"
    keychain_password = "suprah-ci-signing"

    cert_path.write_bytes(cert_der)
    run(["openssl", "x509", "-inform", "DER", "-in", str(cert_path), "-out", str(pem_path)])
    run(
        [
            "openssl",
            "pkcs12",
            "-export",
            "-inkey",
            str(key_path),
            "-in",
            str(pem_path),
            "-out",
            str(p12_path),
            "-passout",
            f"pass:{p12_password}",
        ]
    )
    urllib.request.urlretrieve(
        "https://www.apple.com/certificateauthority/AppleWWDRCAG3.cer",
        wwdr_path,
    )

    if keychain.exists():
        run(["security", "delete-keychain", str(keychain)])
    run(["security", "create-keychain", "-p", keychain_password, str(keychain)])
    run(["security", "set-keychain-settings", "-lut", "21600", str(keychain)])
    run(["security", "unlock-keychain", "-p", keychain_password, str(keychain)])
    run(["security", "list-keychains", "-d", "user", "-s", str(keychain)])
    run(["security", "import", str(wwdr_path), "-k", str(keychain), "-T", "/usr/bin/codesign"])
    run(
        [
            "security",
            "import",
            str(p12_path),
            "-k",
            str(keychain),
            "-P",
            p12_password,
            "-T",
            "/usr/bin/codesign",
            "-T",
            "/usr/bin/security",
        ]
    )
    run(
        [
            "security",
            "set-key-partition-list",
            "-S",
            "apple-tool:,apple:,codesign:",
            "-s",
            "-k",
            keychain_password,
            str(keychain),
        ]
    )
    return str(keychain)


def install_profile(profile_content_b64: str) -> tuple[str, str]:
    raw = base64.b64decode(profile_content_b64)
    parsed = plistlib.loads(raw)
    uuid = parsed["UUID"]
    name = parsed["Name"]
    destinations = [
        Path.home() / "Library/MobileDevice/Provisioning Profiles",
        Path.home() / "Library/Developer/Xcode/UserData/Provisioning Profiles",
    ]
    for directory in destinations:
        directory.mkdir(parents=True, exist_ok=True)
        (directory / f"{uuid}.mobileprovision").write_bytes(raw)
    print(f"Installed provisioning profile {name} ({uuid})")
    return name, uuid


def main() -> None:
    token = make_token(
        os.environ["ASC_KEY_ID"],
        os.environ["ASC_ISSUER_ID"],
        os.environ["ASC_KEY_PATH"],
    )
    bundle_identifier = os.environ.get("IOS_BUNDLE_ID", "com.suprahai.app")
    team_id = os.environ["APPLE_TEAM_ID"]
    work = Path(os.environ.get("RUNNER_TEMP", "/tmp")) / "asc-signing"
    work.mkdir(parents=True, exist_ok=True)

    bundle = find_bundle(token, bundle_identifier)
    key_path = work / "distribution.key"
    csr_path = work / "distribution.csr"
    run(["openssl", "genrsa", "-out", str(key_path), "2048"])
    run(
        [
            "openssl",
            "req",
            "-new",
            "-key",
            str(key_path),
            "-out",
            str(csr_path),
            "-subj",
            f"/CN=Suprah AI Distribution/O=Suprah.ai LLC/C=US",
        ]
    )
    certificate = create_certificate(token, csr_path.read_text(encoding="utf-8"))
    cert_der = base64.b64decode(certificate["attributes"]["certificateContent"])
    profile_name = "Suprah AI App Store CI"
    profile = ensure_profile(token, bundle, certificate["id"], profile_name)
    profile_name, _uuid = install_profile(profile["attributes"]["profileContent"])
    keychain = install_identity(work, key_path, cert_der, "suprah-ci-p12")

    export_plist = Path(os.environ["RUNNER_TEMP"]) / "ExportOptions.plist"
    export_plist.write_bytes(
        plistlib.dumps(
            {
                "method": "app-store-connect",
                "destination": "export",
                "signingStyle": "manual",
                "teamID": team_id,
                "signingCertificate": "Apple Distribution",
                "provisioningProfiles": {bundle_identifier: profile_name},
                "uploadSymbols": True,
            }
        )
    )
    github_env = os.environ.get("GITHUB_ENV")
    if github_env:
        with open(github_env, "a", encoding="utf-8") as handle:
            handle.write(f"SIGNING_KEYCHAIN={keychain}\n")
            handle.write(f"EXPORT_PLIST={export_plist}\n")
            handle.write(f"IOS_PROFILE_NAME={profile_name}\n")
    print("Manual App Store signing assets are ready.")


if __name__ == "__main__":
    main()
