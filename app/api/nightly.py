"""Nightly: the Maintenance tasks ticked "Every night" (settings.nightly), run one after the other at
settings.nightly_time, the server's local time (TZ, or /etc/localtime mounted into the container).

A daemon thread started with the app checks once a minute. A night runs once (its date is remembered in the cache
directory, with each task's outcome, shown on the Maintenance page), and only in the two hours after its time: an app
started at noon doesn't catch up on the night it missed. A job already running (one started from the page) is
waited for. Off with NIGHTLY=off (the tests).
"""
import json
import logging
import os
import threading
import time
from datetime import datetime, timedelta

import jobs
import paths

log = logging.getLogger(__name__)

WINDOW = timedelta(hours=2)  # how late a night still starts (the app restarted, the server woke up)
_started = False


def _path():
    return os.path.join(paths.CACHE_DIR, "nightly.json") if paths.CACHE_DIR else None


def last():
    """The last night: {"date", "started", "finished", "results": [{"task", "title", "status", "summary"}]}"""
    try:
        with open(_path(), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError, TypeError):
        return None


def _save(night):
    path = _path()
    if not path:
        return
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(night, f)
    except OSError as e:
        log.warning("Couldn't save the nightly run: %s", e)


def due(now, at, done):
    """The night to start now (its date), else None: past its time `at` ("HH:MM"), within WINDOW, not `done` already
    (the date of the last night run). A night at 23:30 still starts at 00:10, as the previous day's."""
    h, m = (int(x) for x in at.split(":"))
    for day in (now, now - timedelta(days=1)):
        start = day.replace(hour=h, minute=m, second=0, microsecond=0)
        if start <= now < start + WINDOW:
            return start.date().isoformat() if done != start.date().isoformat() else None
    return None


def run(task_ids, make_session, date=None, wait=1.0, patience=3600):
    """Each task, in turn, as a run (not a preview). Returns the night's record."""
    from routers.maintenance import TASKS
    night = {"date": date or datetime.now().date().isoformat(), "started": time.time(), "finished": None, "results": []}
    _save(night)  # the date first: a crash halfway doesn't run the night again
    for tid in task_ids:
        t = TASKS.get(tid)
        if t is None or not t.get("nightly"):
            continue  # a plug-in removed since it was ticked
        outcome = {"task": tid, "title": t["title"], "status": "skipped", "summary": None}
        reason = t["unavailable"]() if t.get("unavailable") else None
        if reason:
            outcome["summary"] = reason
        else:
            params = {"limit": t["limit"]} if t.get("limit") else {}
            job, waited = None, 0.0
            while job is None and waited <= patience:  # one started from the page: after it
                job = jobs.start(tid, t["title"], t["fn"], make_session, True, params)
                if job is None:
                    time.sleep(wait)
                    waited += wait
            if job is None:
                outcome["summary"] = "Another job kept running"
            else:
                job.thread.join()
                outcome["status"] = job.status
                outcome["summary"] = (job.result or {}).get("summary") or (job.lines[-1] if job.lines else None)
        log.info("Nightly %s: %s %s", tid, outcome["status"], outcome["summary"] or "")
        night["results"].append(outcome)
        _save(night)
    night["finished"] = time.time()
    _save(night)
    return night


def _loop():
    import db
    import settings
    while True:
        try:
            session = db.Session()
            try:
                s = settings.load(session)
            finally:
                session.close()
            done = (last() or {}).get("date")
            night = due(datetime.now(), s.nightly_time, done) if s.nightly else None
            if night:
                run(s.nightly, db.Session, night)
        except Exception:
            log.exception("Nightly run")
        time.sleep(60)


def start():
    global _started
    if _started or os.getenv("NIGHTLY", "").lower() == "off":
        return
    _started = True
    threading.Thread(target=_loop, name="nightly", daemon=True).start()
