#backend/app/core/crypto_vault.py
import base64
import os
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from app.core.config import settings

def _key_bytes() -> bytes:
    key = base64.b64decode(settings.EMAIL_CRED_KEY_BASE64)
    if len(key) != 32:
        raise ValueError("EMAIL_CRED_KEY_BASE64 debe decodificar a 32 bytes")
    return key

def encrypt_secret(plain: str) -> dict:
    key = _key_bytes()
    aesgcm = AESGCM(key)
    nonce = os.urandom(12)  # recomendado para GCM
    ct = aesgcm.encrypt(nonce, plain.encode("utf-8"), None)
    # cryptography devuelve ciphertext+tag en ct (tag al final)
    return {
        "enc": base64.b64encode(ct).decode("utf-8"),
        "iv": base64.b64encode(nonce).decode("utf-8"),
        "tag": ""  # no lo necesitamos separado con AESGCM (lo dejo por compat)
    }

def decrypt_secret(enc_b64: str, iv_b64: str) -> str:
    if not enc_b64 or not iv_b64:
        return ""
    key = _key_bytes()
    aesgcm = AESGCM(key)
    nonce = base64.b64decode(iv_b64)
    ct = base64.b64decode(enc_b64)
    plain = aesgcm.decrypt(nonce, ct, None)
    return plain.decode("utf-8")