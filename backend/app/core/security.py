#app/core/Security.py
import re
import unicodedata
from datetime import datetime, timedelta, timezone
from jose import jwt
from passlib.context import CryptContext
from app.core.config import settings

from typing import List, Dict, Optional

# pbkdf2_sha256 estable en Windows/Py3.13
pwd_context = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(password: str, hashed_password: str) -> bool:
    # Si hashed_password viniera vacío o raro, evitamos explotar
    if not hashed_password or not isinstance(hashed_password, str):
        return False
    return pwd_context.verify(password, hashed_password)


def create_access_token(sub: str, role: str) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_MINUTES)
    payload = {"sub": sub, "role": role, "exp": exp}
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALG)



LEGAL_SUFFIXES = [
    "SAC", "S.A.C", "S.A.", "SA", "EIRL", "E.I.R.L", "S.R.L", "SRL", "S.A.A", "SAA"
]

def _strip_accents(s: str) -> str:
    s = unicodedata.normalize("NFKD", s)
    return "".join(ch for ch in s if not unicodedata.combining(ch))

def normalize_company_name(s: Optional[str]) -> str:
    if not s:
        return ""
    s = _strip_accents(str(s)).upper().strip()
    s = re.sub(r"[^\w\s]", " ", s)       # quita signos
    s = re.sub(r"\s+", " ", s).strip()   # espacios dobles

    # quita sufijos comunes
    parts = [p for p in s.split(" ") if p]
    cleaned = []
    for p in parts:
        if p in LEGAL_SUFFIXES:
            continue
        cleaned.append(p)
    return " ".join(cleaned)

def split_emails(raw: Optional[str]) -> Dict:
    if not raw:
        return {"primary": None, "all": []}
    txt = str(raw).strip()
    if not txt:
        return {"primary": None, "all": []}

    # separa por coma o punto y coma
    items = re.split(r"[;,]\s*", txt)
    emails = []
    for it in items:
        e = it.strip().lower()
        if not e:
            continue
        emails.append(e)

    # unique
    uniq = []
    seen = set()
    for e in emails:
        if e not in seen:
            uniq.append(e)
            seen.add(e)

    return {"primary": uniq[0] if uniq else None, "all": uniq}

def clean_phone(raw: Optional[str]) -> Optional[str]:
    if raw is None:
        return None
    s = str(raw).strip()
    if not s or s == "0":
        return None
    s = re.sub(r"[^\d+]", "", s)  # deja dígitos y +
    return s or None