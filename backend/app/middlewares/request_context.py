# app/middlewares/request_context.py
from __future__ import annotations

import time
import traceback
from typing import Callable

from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response
from starlette.types import ASGIApp

from app.core.logging import get_logger, new_request_id, set_request_id

log = get_logger("middleware.request_context")


class RequestContextMiddleware(BaseHTTPMiddleware):
    """
    - Genera/propaga x-request-id
    - Loggea inicio/fin + ms
    - Si revienta, imprime stacktrace completo
    """

    def __init__(self, app: ASGIApp):
        super().__init__(app)

    async def dispatch(self, request: Request, call_next: Callable):
        start = time.perf_counter()

        rid = request.headers.get("x-request-id") or new_request_id()
        set_request_id(rid)

        try:
            log.info(f"--> {request.method} {request.url.path} q={dict(request.query_params)}")
            response: Response = await call_next(request)

            ms = (time.perf_counter() - start) * 1000
            response.headers["x-request-id"] = rid
            log.info(f"<-- {request.method} {request.url.path} {response.status_code} {ms:.1f}ms")
            return response

        except Exception as e:
            ms = (time.perf_counter() - start) * 1000
            log.error(f"XX  {request.method} {request.url.path} 500 {ms:.1f}ms err={e}")
            log.error(traceback.format_exc())
            raise