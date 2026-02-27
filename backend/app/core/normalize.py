# app/core/normalize.py
from __future__ import annotations

import re
import unicodedata
from typing import Dict, Optional, List

LEGAL_SUFFIXES = [
    "SAC", "S.A.C", "S.A.", "SA", "EIRL", "E.I.R.L", "S.R.L", "SRL", "S.A.A", "SAA"
]

# Email regex (simple y práctico)
EMAIL_RE = re.compile(r"^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$", re.IGNORECASE)


def _strip_accents(s: str) -> str:
    s = unicodedata.normalize("NFKD", s)
    return "".join(ch for ch in s if not unicodedata.combining(ch))


def normalize_company_name(s: Optional[str]) -> str:
    """
    Normaliza razón social para búsquedas:
    - quita tildes
    - upper
    - quita signos
    - colapsa espacios
    - elimina sufijos legales comunes (SAC, SA, SRL, etc)
    """
    if not s:
        return ""
    s = _strip_accents(str(s)).upper().strip()
    s = re.sub(r"[^\w\s]", " ", s)       # quita signos -> espacio
    s = re.sub(r"\s+", " ", s).strip()   # espacios dobles

    parts = [p for p in s.split(" ") if p]
    cleaned: List[str] = []
    for p in parts:
        if p in LEGAL_SUFFIXES:
            continue
        cleaned.append(p)
    return " ".join(cleaned)


def _normalize_email_token(token: str) -> str:
    """
    Limpia cosas comunes:
    - lower
    - quita espacios
    - quita < > " '
    """
    e = (token or "").strip().lower()
    if not e:
        return ""
    # casos típicos: "<correo@dom.com>" o '"correo@dom.com"'
    e = e.strip("<>\"'")
    # elimina espacios internos: "a @b.com" => "a@b.com"
    e = re.sub(r"\s+", "", e)
    return e


def split_emails(raw: Optional[str]) -> Optional[Dict]:
    """
    Recibe email_raw (ej: "a@x.com, b@y.com; c@z.com")
    y devuelve:
      {"primary": "a@x.com", "all": ["a@x.com","b@y.com","c@z.com"]}
    Si no hay correos válidos -> None
    """
    if not raw:
        return None

    txt = str(raw).strip()
    if not txt:
        return None

    # separa por coma, punto y coma, saltos, tabs
    items = re.split(r"[,\n;\t]+", txt)

    all_emails: List[str] = []
    seen = set()

    for it in items:
        e = _normalize_email_token(it)
        if not e:
            continue
        if not EMAIL_RE.match(e):
            continue
        if e in seen:
            continue
        seen.add(e)
        all_emails.append(e)

    if not all_emails:
        return None

    return {"primary": all_emails[0], "all": all_emails}


def clean_phone(raw: Optional[str]) -> Optional[str]:
    """
    Limpia teléfono:
    - None/""/"0" => None
    - deja solo dígitos
    - permite '+' solo si está al inicio
    """
    if raw is None:
        return None

    s = str(raw).strip()
    if not s or s == "0":
        return None

    # conserva + si está al inicio, luego solo dígitos
    if s.startswith("+"):
        digits = re.sub(r"\D+", "", s[1:])
        return f"+{digits}" if digits else None

    digits = re.sub(r"\D+", "", s)
    return digits or None