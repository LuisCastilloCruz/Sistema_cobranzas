# backend/app/api/routes/reminders.py
from fastapi import APIRouter
from app.db.session import SessionLocal
from app.services.reminder_engine import run_reminders_once
from app.services.reminder_scheduler import get_scheduler_info
import logging, time

router = APIRouter(prefix="/reminders", tags=["reminders"])
logger = logging.getLogger("reminders_api")


@router.post("/run-once")
def run_once():
    db = SessionLocal()
    t0 = time.perf_counter()
    try:
        stats = run_reminders_once(db)
        ms = int((time.perf_counter() - t0) * 1000)
        logger.info("manual run_once OK | elapsed_ms=%s stats=%r", ms, stats)
        return {"ok": True, "elapsed_ms": ms, "stats": stats}
    except Exception:
        ms = int((time.perf_counter() - t0) * 1000)
        logger.exception("manual run_once FAILED | elapsed_ms=%s", ms)
        return {"ok": False, "elapsed_ms": ms}
    finally:
        db.close()


@router.get("/schedule")
def schedule_info():
    return get_scheduler_info()