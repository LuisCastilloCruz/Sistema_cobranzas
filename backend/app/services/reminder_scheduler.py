# backend/app/services/reminder_scheduler.py
import logging
import time
from datetime import datetime, timezone
from typing import Optional, Any, Dict, Tuple

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.events import (
    EVENT_SCHEDULER_STARTED,
    EVENT_SCHEDULER_SHUTDOWN,
    EVENT_JOB_ADDED,
    EVENT_JOB_REMOVED,
    EVENT_JOB_SUBMITTED,
    EVENT_JOB_EXECUTED,
    EVENT_JOB_ERROR,
    EVENT_JOB_MISSED,
    JobExecutionEvent,
    SchedulerEvent,
    JobEvent,
)

from app.db.session import SessionLocal
from app.services.reminder_engine import run_reminders_once, get_or_create_template

logger = logging.getLogger("reminder_scheduler")

_scheduler: Optional[BackgroundScheduler] = None

JOB_ID = "email_reminders"
TZ = "America/Lima"
MISFIRE_GRACE_SECONDS = 300


# -------------------------
# Public API
# -------------------------

def start_scheduler():
    """
    Inicia el scheduler si no está corriendo.
    Programación: diario a la hora configurada en EmailTemplate (sendHour/sendMinute).
    """
    global _scheduler

    if _scheduler and getattr(_scheduler, "running", False):
        logger.info("⏭️ Scheduler ya estaba corriendo | job_id=%s", JOB_ID)
        _log_scheduler_state(_scheduler)
        _log_jobs(_scheduler)
        return

    hour, minute = _load_send_time_from_db()

    logger.info(
        "🚀 Iniciando Reminder Scheduler | tz=%s daily_at=%02d:%02d misfire_grace=%ss",
        TZ, hour, minute, MISFIRE_GRACE_SECONDS
    )

    _scheduler = BackgroundScheduler(timezone=TZ)

    _scheduler.add_listener(_scheduler_listener, EVENT_SCHEDULER_STARTED | EVENT_SCHEDULER_SHUTDOWN)
    _scheduler.add_listener(
        _job_listener,
        EVENT_JOB_ADDED
        | EVENT_JOB_REMOVED
        | EVENT_JOB_SUBMITTED
        | EVENT_JOB_EXECUTED
        | EVENT_JOB_ERROR
        | EVENT_JOB_MISSED,
    )

    _scheduler.add_job(
        func=_job_wrapper,
        trigger=CronTrigger(hour=hour, minute=minute, timezone=TZ),
        id=JOB_ID,
        replace_existing=True,
        max_instances=1,
        coalesce=True,
        misfire_grace_time=MISFIRE_GRACE_SECONDS,
    )

    _scheduler.start()
    logger.info("✅ Reminder scheduler STARTED | job_id=%s", JOB_ID)
    _log_jobs(_scheduler)


def shutdown_scheduler():
    global _scheduler
    if not _scheduler:
        logger.info("⏭️ shutdown_scheduler(): no hay scheduler activo")
        return

    try:
        logger.info("🛑 Apagando scheduler | job_id=%s", JOB_ID)
        _log_scheduler_state(_scheduler)
        _scheduler.shutdown(wait=False)
        logger.info("✅ Scheduler apagado")
    except Exception:
        logger.exception("💥 Error apagando scheduler")
    finally:
        _scheduler = None


def reschedule_from_db():
    """
    🔥 Llamar cuando el usuario cambie la hora en UI.
    Relee EmailTemplate y actualiza el trigger del job.
    """
    global _scheduler
    if not _scheduler or not getattr(_scheduler, "running", False):
        logger.warning("⚠️ reschedule_from_db(): scheduler no está corriendo")
        return

    hour, minute = _load_send_time_from_db()

    try:
        _scheduler.reschedule_job(JOB_ID, trigger=CronTrigger(hour=hour, minute=minute, timezone=TZ))
        job = _scheduler.get_job(JOB_ID)
        logger.info(
            "🔁 Job RESCHEDULED | job_id=%s daily_at=%02d:%02d next_run=%s",
            JOB_ID, hour, minute, getattr(job, "next_run_time", None)
        )
    except Exception:
        logger.exception("💥 Error rescheduleando job")


def get_scheduler_info() -> Dict[str, Any]:
    """
    Info para frontend:
    - running
    - timezone
    - jobId
    - nextRun (ISO)
    - dailyAt (HH:MM)
    - sendHour/sendMinute (por si quieres mostrarlos)
    """
    global _scheduler

    hour, minute = _load_send_time_from_db()

    info: Dict[str, Any] = {
        "running": False,
        "timezone": TZ,
        "jobId": JOB_ID,
        "nextRun": None,
        "dailyAt": f"{hour:02d}:{minute:02d}",
        "sendHour": hour,
        "sendMinute": minute,
    }

    if not _scheduler:
        return info

    info["running"] = bool(getattr(_scheduler, "running", False))

    try:
        job = _scheduler.get_job(JOB_ID)
        if job and getattr(job, "next_run_time", None):
            nrt: datetime = job.next_run_time  # type: ignore
            info["nextRun"] = nrt.isoformat()
    except Exception:
        logger.exception("Error obteniendo scheduler info")

    return info


# -------------------------
# Job wrapper
# -------------------------

def _job_wrapper():
    run_id = _new_run_id()
    start = time.perf_counter()
    logger.info("▶️ reminders cycle START | run_id=%s", run_id)

    db = SessionLocal()
    try:
        stats = run_reminders_once(db)
        elapsed_ms = int((time.perf_counter() - start) * 1000)

        if logger.isEnabledFor(logging.DEBUG):
            logger.debug("📦 reminders stats | run_id=%s stats=%r", run_id, stats)

        logger.info("✅ reminders cycle OK | run_id=%s elapsed_ms=%s", run_id, elapsed_ms)
    except Exception:
        elapsed_ms = int((time.perf_counter() - start) * 1000)
        logger.exception("❌ reminders cycle FAILED | run_id=%s elapsed_ms=%s", run_id, elapsed_ms)
    finally:
        try:
            db.close()
        except Exception:
            logger.exception("⚠️ Error cerrando sesión DB | run_id=%s", run_id)
        logger.info("⏹️ reminders cycle END | run_id=%s", run_id)


# -------------------------
# Load send time from DB
# -------------------------

def _load_send_time_from_db() -> Tuple[int, int]:
    """
    Lee sendHour/sendMinute de EmailTemplate (userId=1).
    Fallback: 18:00
    """
    db = SessionLocal()
    try:
        tpl = get_or_create_template(db)
        h = int(getattr(tpl, "sendHour", 18) or 18)
        m = int(getattr(tpl, "sendMinute", 0) or 0)

        # clamp safety
        h = 18 if h < 0 or h > 23 else h
        m = 0 if m < 0 or m > 59 else m
        return h, m
    except Exception:
        logger.exception("💥 Error leyendo sendHour/sendMinute; usando 18:00")
        return 18, 0
    finally:
        db.close()


# -------------------------
# APScheduler logs
# -------------------------

def _scheduler_listener(event: SchedulerEvent):
    if event.code == EVENT_SCHEDULER_STARTED:
        logger.info("🧠 APScheduler event: STARTED")
    elif event.code == EVENT_SCHEDULER_SHUTDOWN:
        logger.info("🧠 APScheduler event: SHUTDOWN")
    else:
        logger.debug("🧠 APScheduler event: code=%s", event.code)


def _job_listener(event: JobEvent):
    if event.code == EVENT_JOB_ADDED:
        logger.info("➕ Job ADDED | job_id=%s", getattr(event, "job_id", "?"))
        return
    if event.code == EVENT_JOB_REMOVED:
        logger.info("➖ Job REMOVED | job_id=%s", getattr(event, "job_id", "?"))
        return
    if event.code == EVENT_JOB_SUBMITTED:
        logger.debug("📨 Job SUBMITTED | job_id=%s", getattr(event, "job_id", "?"))
        return
    if event.code == EVENT_JOB_MISSED:
        logger.warning("⏰ Job MISSED | job_id=%s", getattr(event, "job_id", "?"))
        return

    if event.code in (EVENT_JOB_EXECUTED, EVENT_JOB_ERROR):
        je: JobExecutionEvent = event  # type: ignore
        job_id = getattr(je, "job_id", "?")
        if event.code == EVENT_JOB_EXECUTED:
            logger.info("✅ Job EXECUTED | job_id=%s", job_id)
        else:
            logger.exception("💥 Job ERROR | job_id=%s", job_id)
        return

    logger.debug("🧩 Job event | code=%s job_id=%s", event.code, getattr(event, "job_id", "?"))


def _log_scheduler_state(s: BackgroundScheduler):
    try:
        logger.info(
            "ℹ️ Scheduler state | running=%s timezone=%s",
            getattr(s, "running", False),
            getattr(getattr(s, "timezone", None), "zone", None) or str(getattr(s, "timezone", "")),
        )
    except Exception:
        logger.debug("No pude loguear scheduler state", exc_info=True)


def _log_jobs(s: BackgroundScheduler):
    try:
        jobs = s.get_jobs()
        if not jobs:
            logger.warning("⚠️ No hay jobs registrados en scheduler")
            return
        for j in jobs:
            logger.info(
                "📌 Job registered | id=%s next_run=%s trigger=%s",
                j.id,
                getattr(j, "next_run_time", None),
                j.trigger
            )
    except Exception:
        logger.exception("💥 Error listando jobs del scheduler")


def _new_run_id() -> str:
    return datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")

def refresh_schedule():
    # compatibilidad con código viejo
    return reschedule_from_db()