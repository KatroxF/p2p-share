import base64
import hashlib
import hmac
import os
import time

STUN_URL = "stun:stun.l.google.com:19302"
CREDENTIAL_TTL = 3600  # seconds


def generate_turn_credentials(secret: str, ttl: int = CREDENTIAL_TTL) -> dict:
    
    expires_at = int(time.time()) + ttl
    username = f"{expires_at}:p2p"
    digest = hmac.new(secret.encode(), username.encode(), hashlib.sha1).digest()
    return {
        "username": username,
        "credential": base64.b64encode(digest).decode(),
    }


def get_ice_servers() -> list[dict]:
    servers = [{"urls": [STUN_URL]}]

    secret = os.getenv("TURN_SECRET")
    host = os.getenv("TURN_HOST")
    port = os.getenv("TURN_PORT", "3478")

    
    if not secret or not host:
        return servers

    creds = generate_turn_credentials(secret)
    servers.append({
        "urls": [f"turn:{host}:{port}", f"turn:{host}:{port}?transport=tcp"],
        "username": creds["username"],
        "credential": creds["credential"],
    })
    return servers