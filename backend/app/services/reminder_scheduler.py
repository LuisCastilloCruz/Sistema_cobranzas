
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


# ---------------------------------------------------------
# PUBLIC API
# ---------------------------------------------------------

def start_scheduler():
    """
    Inicia el scheduler si no está corriendo.
    Programa 1 job diario con la hora/minuto guardados en email_templates.
    """
    global _scheduler

    logger.info("============================================================")
    logger.info("[scheduler.start] solicitado start_scheduler()")
    logger.info("============================================================")

    if _scheduler and getattr(_scheduler, "running", False):
        logger.info("[scheduler.start] ya estaba corriendo job_id=%s", JOB_ID)
        _log_scheduler_state(_scheduler)
        _log_jobs(_scheduler)
        return

    hour, minute = _load_send_time_from_db()

    logger.info(
        "[scheduler.start] creando scheduler tz=%s daily_at=%02d:%02d misfire_grace=%ss",
        TZ,
        hour,
        minute,
        MISFIRE_GRACE_SECONDS,
    )

    _scheduler = BackgroundScheduler(timezone=TZ)

    _scheduler.add_listener(
        _scheduler_listener,
        EVENT_SCHEDULER_STARTED | EVENT_SCHEDULER_SHUTDOWN,
    )
    _scheduler.add_listener(
        _job_listener,
        EVENT_JOB_ADDED
        | EVENT_JOB_REMOVED
        | EVENT_JOB_SUBMITTED
        | EVENT_JOB_EXECUTED
        | EVENT_JOB_ERROR
        | EVENT_JOB_MISSED,
    )

    trigger = CronTrigger(hour=hour, minute=minute, timezone=TZ)

    logger.info(
        "[scheduler.start] add_job id=%s trigger=%s",
        JOB_ID,
        trigger,
    )

    _scheduler.add_job(
        func=_job_wrapper,
        trigger=trigger,
        id=JOB_ID,
        replace_existing=True,
        max_instances=1,
        coalesce=True,
        misfire_grace_time=MISFIRE_GRACE_SECONDS,
    )

    _scheduler.start()

    logger.info("[scheduler.start] scheduler STARTED job_id=%s", JOB_ID)
    _log_scheduler_state(_scheduler)
    _log_jobs(_scheduler)
    logger.info("============================================================")


def shutdown_scheduler():
    global _scheduler

    logger.info("============================================================")
    logger.info("[scheduler.stop] solicitado shutdown_scheduler()")
    logger.info("============================================================")

    if not _scheduler:
        logger.info("[scheduler.stop] no hay scheduler activo")
        return

    try:
        logger.info("[scheduler.stop] apagando job_id=%s", JOB_ID)
        _log_scheduler_state(_scheduler)
        _scheduler.shutdown(wait=False)
        logger.info("[scheduler.stop] scheduler apagado correctamente")
    except Exception:
        logger.exception("[scheduler.stop] error apagando scheduler")
    finally:
        _scheduler = None
        logger.info("[scheduler.stop] _scheduler=None")


def reschedule_from_db():
    """
    Relee sendHour/sendMinute desde DB y reprograma el cron.
    Llamar luego de guardar plantilla.
    """
    global _scheduler

    logger.info("============================================================")
    logger.info("[scheduler.reschedule] solicitado reschedule_from_db()")
    logger.info("============================================================")

    if not _scheduler or not getattr(_scheduler, "running", False):
        logger.warning("[scheduler.reschedule] scheduler no está corriendo")
        return

    hour, minute = _load_send_time_from_db()

    try:
        old_job = _scheduler.get_job(JOB_ID)
        old_next = getattr(old_job, "next_run_time", None) if old_job else None

        logger.info(
            "[scheduler.reschedule] antes job_id=%s old_next_run=%s new_daily_at=%02d:%02d",
            JOB_ID,
            old_next,
            hour,
            minute,
        )

        _scheduler.reschedule_job(
            JOB_ID,
            trigger=CronTrigger(hour=hour, minute=minute, timezone=TZ),
        )

        job = _scheduler.get_job(JOB_ID)
        logger.info(
            "[scheduler.reschedule] OK job_id=%s daily_at=%02d:%02d next_run=%s trigger=%s",
            JOB_ID,
            hour,
            minute,
            getattr(job, "next_run_time", None),
            getattr(job, "trigger", None),
        )
    except Exception:
        logger.exception("[scheduler.reschedule] error rescheduleando job")


def get_scheduler_info() -> Dict[str, Any]:
    """
    Info para frontend.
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
        "intervalMinutes": 1,  # compat con tu frontend actual
    }

    if not _scheduler:
        logger.info("[scheduler.info] scheduler no inicializado => %s", info)
        return info

    info["running"] = bool(getattr(_scheduler, "running", False))

    try:
        job = _scheduler.get_job(JOB_ID)
        if job and getattr(job, "next_run_time", None):
            nrt: datetime = job.next_run_time  # type: ignore
            info["nextRun"] = nrt.isoformat()

        logger.info(
            "[scheduler.info] running=%s dailyAt=%s nextRun=%s",
            info["running"],
            info["dailyAt"],
            info["nextRun"],
        )
    except Exception:
        logger.exception("[scheduler.info] error obteniendo info")
    return info


def refresh_schedule():
    # compatibilidad con código viejo
    logger.info("[scheduler.refresh] refresh_schedule() => reschedule_from_db()")
    return reschedule_from_db()


# ---------------------------------------------------------
# JOB WRAPPER
# ---------------------------------------------------------

def _job_wrapper():
    run_id = _new_run_id()
    start = time.perf_counter()

    logger.info("############################################################")
    logger.info("[job.start] reminders cycle START run_id=%s", run_id)
    logger.info("############################################################")

    db = SessionLocal()

    try:
        logger.info("[job.db] sesión DB abierta run_id=%s", run_id)

        stats = run_reminders_once(db)

        elapsed_ms = int((time.perf_counter() - start) * 1000)

        logger.info(
            "[job.ok] run_id=%s checked=%s sent=%s skipped=%s errors=%s groups=%s elapsed_ms=%s",
            run_id,
            stats.get("checked", 0),
            stats.get("sent", 0),
            stats.get("skipped", 0),
            stats.get("errors", 0),
            stats.get("groups", 0),
            elapsed_ms,
        )

        if logger.isEnabledFor(logging.DEBUG):
            logger.debug("[job.stats] run_id=%s stats=%r", run_id, stats)

    except Exception:
        elapsed_ms = int((time.perf_counter() - start) * 1000)
        logger.exception("[job.fail] run_id=%s elapsed_ms=%s", run_id, elapsed_ms)
    finally:
        try:
            db.close()
            logger.info("[job.db] sesión DB cerrada run_id=%s", run_id)
        except Exception:
            logger.exception("[job.db] error cerrando sesión DB run_id=%s", run_id)

        logger.info("[job.end] reminders cycle END run_id=%s", run_id)
        logger.info("############################################################")


# ---------------------------------------------------------
# LOAD SEND TIME FROM DB
# ---------------------------------------------------------

def _load_send_time_from_db() -> Tuple[int, int]:
    """
    Lee sendHour/sendMinute de EmailTemplate (userId=1).
    Fallback: 18:00
    """
    db = SessionLocal()

    try:
        logger.info("[scheduler.db] leyendo sendHour/sendMinute desde email_templates userId=1")

        tpl = get_or_create_template(db)

        raw_h = getattr(tpl, "sendHour", 18)
        raw_m = getattr(tpl, "sendMinute", 0)

        h = int(raw_h or 18)
        m = int(raw_m or 0)

        # clamp safety
        h = 18 if h < 0 or h > 23 else h
        m = 0 if m < 0 or m > 59 else m

        logger.info(
            "[scheduler.db] template_id=%s raw_sendHour=%s raw_sendMinute=%s final=%02d:%02d",
            getattr(tpl, "id", None),
            raw_h,
            raw_m,
            h,
            m,
        )
        return h, m

    except Exception:
        logger.exception("[scheduler.db] error leyendo sendHour/sendMinute; usando fallback 18:00")
        return 18, 0
    finally:
        try:
            db.close()
            logger.info("[scheduler.db] sesión cerrada tras leer horario")
        except Exception:
            logger.exception("[scheduler.db] error cerrando sesión tras leer horario")


# ---------------------------------------------------------
# APSCHEDULER LISTENERS / LOGS
# ---------------------------------------------------------

def _scheduler_listener(event: SchedulerEvent):
    try:
        if event.code == EVENT_SCHEDULER_STARTED:
            logger.info("[apscheduler] event=STARTED")
        elif event.code == EVENT_SCHEDULER_SHUTDOWN:
            logger.info("[apscheduler] event=SHUTDOWN")
        else:
            logger.debug("[apscheduler] scheduler_event code=%s", event.code)
    except Exception:
        logger.exception("[apscheduler] error en scheduler_listener")


def _job_listener(event: JobEvent):
    try:
        if event.code == EVENT_JOB_ADDED:
            logger.info("[apscheduler] job_event=ADDED job_id=%s", getattr(event, "job_id", "?"))
            return

        if event.code == EVENT_JOB_REMOVED:
            logger.info("[apscheduler] job_event=REMOVED job_id=%s", getattr(event, "job_id", "?"))
            return

        if event.code == EVENT_JOB_SUBMITTED:
            logger.info("[apscheduler] job_event=SUBMITTED job_id=%s", getattr(event, "job_id", "?"))
            return

        if event.code == EVENT_JOB_MISSED:
            logger.warning("[apscheduler] job_event=MISSED job_id=%s", getattr(event, "job_id", "?"))
            return

        if event.code in (EVENT_JOB_EXECUTED, EVENT_JOB_ERROR):
            je: JobExecutionEvent = event  # type: ignore
            job_id = getattr(je, "job_id", "?")

            if event.code == EVENT_JOB_EXECUTED:
                logger.info("[apscheduler] job_event=EXECUTED job_id=%s", job_id)
            else:
                logger.exception("[apscheduler] job_event=ERROR job_id=%s", job_id)
            return

        logger.debug(
            "[apscheduler] job_event code=%s job_id=%s",
            event.code,
            getattr(event, "job_id", "?"),
        )

    except Exception:
        logger.exception("[apscheduler] error en job_listener")


def _log_scheduler_state(s: BackgroundScheduler):
    try:
        logger.info(
            "[scheduler.state] running=%s timezone=%s",
            getattr(s, "running", False),
            getattr(getattr(s, "timezone", None), "zone", None) or str(getattr(s, "timezone", "")),
        )
    except Exception:
        logger.exception("[scheduler.state] no pude loguear scheduler state")


def _log_jobs(s: BackgroundScheduler):
    try:
        jobs = s.get_jobs()
        if not jobs:
            logger.warning("[scheduler.jobs] no hay jobs registrados")
            return

        logger.info("[scheduler.jobs] total_jobs=%s", len(jobs))

        for j in jobs:
            logger.info(
                "[scheduler.jobs] id=%s next_run=%s trigger=%s pending=%s",
                j.id,
                getattr(j, "next_run_time", None),
                getattr(j, "trigger", None),
                getattr(j, "pending", None),
            )
    except Exception:
        logger.exception("[scheduler.jobs] error listando jobs del scheduler")


def _new_run_id() -> str:
    return datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")