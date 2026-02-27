# app/core/logging.py
from __future__ import annotations

import logging
import sys
import time
import uuid
from contextvars import ContextVar
from typing import Optional

# ====== request-id context ======
_request_id_ctx: ContextVar[str] = ContextVar("request_id", default="-")

def new_request_id() -> str:
    rid = uuid.uuid4().hex[:12]
    _request_id_ctx.set(rid)
    return rid

def set_request_id(rid: str) -> None:
    _request_id_ctx.set(rid)

def get_request_id() -> str:
    return _request_id_ctx.get()

class RequestIdFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = get_request_id()
        return True

class _ConsoleFormatter(logging.Formatter):
    # timestamps cortos + request_id
    def formatTime(self, record, datefmt=None):
        return time.strftime("%H:%M:%S")

def setup_logging(level: str = "INFO") -> None:
    lvl = getattr(logging, level.upper(), logging.INFO)

    root = logging.getLogger()
    root.setLevel(lvl)

    # limpia handlers (reload de uvicorn crea duplicados)
    for h in list(root.handlers):
        root.removeHandler(h)

    handler = logging.StreamHandler(sys.stdout)
    handler.setLevel(lvl)

    fmt = (
        "%(asctime)s | %(levelname)s | rid=%(request_id)s | "
        "%(name)s:%(lineno)d | %(message)s"
    )
    handler.setFormatter(_ConsoleFormatter(fmt))
    handler.addFilter(RequestIdFilter())

    root.addHandler(handler)

    # baja ruido de librerías si quieres
    logging.getLogger("uvicorn.access").setLevel(logging.INFO)
    logging.getLogger("sqlalchemy.engine").setLevel(logging.WARNING)

def get_logger(name: Optional[str] = None) -> logging.Logger:
    return logging.getLogger(name or "app")