# backend/app/api/router.py
from fastapi import APIRouter

from app.api.routes.auth import router as auth_router
from app.api.routes.imports import router as imports_router
from app.api.routes.accounts_receivable import router as ar_router
from app.api.routes.clients import router as clients_router
from app.api.routes.exports import router as exports_router
from app.api.routes.email_settings import router as email_settings_router
from app.api.routes.email_templates import router as email_templates_router
from app.api.routes.reminders import router as reminders_router
from app.api.routes.vendedores import router as vendedores_router
from app.api.routes.dashboard import router as dashboard_router



api_router = APIRouter()

api_router.include_router(auth_router)
api_router.include_router(imports_router)
api_router.include_router(ar_router)
api_router.include_router(clients_router)
api_router.include_router(exports_router)
api_router.include_router(email_settings_router)
api_router.include_router(email_templates_router)
api_router.include_router(reminders_router)
api_router.include_router(vendedores_router)
api_router.include_router(dashboard_router)