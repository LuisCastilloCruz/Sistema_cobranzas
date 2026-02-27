from __future__ import annotations
from typing import List, Optional
import re

_EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def parse_email_list(raw: Optional[str]) -> List[str]:
    """
    Convierte "a@x.com, b@y.com; c@z.com" => ["a@x.com","b@y.com","c@z.com"]
    - Split por coma o punto y coma
    - Trim
    - Filtra vacíos
    - Filtra inválidos
    - Dedup (case-insensitive) manteniendo orden
    """
    if not raw:
        return []

    parts = re.split(r"[;,]", raw)
    out: List[str] = []
    seen = set()

    for p in parts:
        e = (p or "").strip()
        if not e:
            continue
        if not _EMAIL_RE.match(e):
            continue
        key = e.lower()
        if key in seen:
            continue
        seen.add(key)
        out.append(e)

    return out