"""Nightly: the Maintenance tasks ticked "Every night", run in turn at their time (nightly.py)."""
from datetime import datetime

import pytest

import jobs
import nightly
import paths
from db import Producer
from routers import maintenance


def seed(s):
    s.add(Producer(name="Clos Rougeard"))


@pytest.fixture(autouse=True)
def cache(tmp_path, monkeypatch):
    monkeypatch.setattr(paths, "CACHE_DIR", str(tmp_path))
    yield
    jobs.settle()


def test_due_once_in_its_window():
    at = datetime(2026, 12, 19, 3, 5)
    assert nightly.due(at, "03:00", None) == "2026-12-19"
    assert nightly.due(at, "03:00", "2026-12-19") is None  # done
    assert nightly.due(datetime(2026, 12, 19, 2, 59), "03:00", None) is None  # not yet
    assert nightly.due(datetime(2026, 12, 19, 12, 0), "03:00", None) is None  # an app started at noon: not caught up
    # a night at 23:30 still starts after midnight, as the previous day's
    assert nightly.due(datetime(2026, 12, 20, 0, 10), "23:30", None) == "2026-12-19"
    assert nightly.due(datetime(2026, 12, 20, 0, 10), "23:30", "2026-12-19") is None


def test_tick_tasks_and_time(client):
    m = client.get("/api/maintenance").json()
    flags = {t["id"]: t["nightly"] for t in m["tasks"]}
    assert flags["prices"] and flags["places"] and not flags["duplicates"]
    assert m["night"] == {"tasks": [], "time": "03:00", "last": None}

    r = client.put("/api/maintenance/nightly", json={"tasks": ["backup", "places"], "time": "4:30"})
    assert r.status_code == 200
    assert r.json()["tasks"] == ["places", "backup"]  # the page's order
    assert r.json()["time"] == "04:30"
    assert client.get("/api/settings").json()["nightly"] == ["places", "backup"]

    assert client.put("/api/maintenance/nightly", json={"tasks": ["duplicates"]}).status_code == 400
    assert client.put("/api/maintenance/nightly", json={"tasks": [], "time": "25:00"}).status_code == 422
    assert client.get("/api/maintenance").json()["night"]["time"] == "04:30"  # unchanged


def test_a_night_runs_each_task_in_turn(client, monkeypatch):
    ran = []

    def task(name, fail=False):
        def fn(session, job):
            ran.append((name, job.commit))
            if fail:
                raise RuntimeError("no network")
            return {"summary": f"{name} done"}
        return fn

    monkeypatch.setitem(maintenance.TASKS, "n1", {"group": "Backup", "title": "One", "fn": task("one"), "preview": True,
                                                   "writes": True, "nightly": True, "description": ""})
    monkeypatch.setitem(maintenance.TASKS, "n2", {"group": "Backup", "title": "Two", "fn": task("two", fail=True),
                                                   "preview": False, "writes": True, "nightly": True, "description": ""})
    monkeypatch.setitem(maintenance.TASKS, "n3", {"group": "Backup", "title": "Three", "fn": task("three"),
                                                   "preview": False, "writes": True, "nightly": True, "description": "",
                                                   "unavailable": lambda: "Needs a key"})
    from sqlalchemy.orm import sessionmaker
    night = nightly.run(["n1", "n2", "n3", "gone"], sessionmaker(), "2026-12-19", wait=0.01)
    assert ran == [("one", True), ("two", True)]  # runs, not previews; one failing doesn't stop the next
    assert [(r["task"], r["status"], r["summary"]) for r in night["results"]] == [
        ("n1", "done", "one done"), ("n2", "failed", "❌ RuntimeError: no network"), ("n3", "skipped", "Needs a key")]
    assert nightly.last()["date"] == "2026-12-19" and nightly.last()["finished"]
    assert client.get("/api/maintenance").json()["night"]["last"]["results"][0]["summary"] == "one done"
