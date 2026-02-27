# app/main.py
from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.logging import setup_logging, get_logger
from app.middlewares.request_context import RequestContextMiddleware
from app.services.reminder_scheduler import start_scheduler, shutdown_scheduler
from app.api.router import api_router
from app.db.session import engine
from app.db.base import Base

import app.models  # noqa: F401  (carga modelos)

setup_logging(getattr(settings, "LOG_LEVEL", "INFO"))
log = get_logger("app.main")

app = FastAPI(title="Cobranzas OTV API", version="1.0.0")

app.add_middleware(RequestContextMiddleware)

origins = [o.strip() for o in settings.CORS_ORIGINS.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

Base.metadata.create_all(bind=engine)

app.include_router(api_router, prefix="/api")


@app.get("/health", tags=["system"])
def health():
    return {"status": "ok"}

@app.on_event("startup")
def _startup():
    start_scheduler()

@app.on_event("shutdown")
def _shutdown():
    shutdown_scheduler()