"""Each test gets its own fresh SQLite database and TestClient: a module's rows are seeded once into a template, and
every test starts from a copy of it, so no test sees what another wrote (whatever order they run in).

A test module defines:
    def seed(session): ...         # required: add the rows it needs (models from `db`)
    def write_geo(geo_dir): ...    # optional: write parquet fixtures; GEO_DIR points there for the module
and uses the `client` fixture. Modules never see each other's rows, nor tests each other's writes.
"""
import os
import sys

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

API_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, API_DIR)

os.environ.setdefault("NIGHTLY", "off")  # no nightly thread in the tests (nightly.py)
import db  # noqa: E402
import geo  # noqa: E402
import paths  # noqa: E402
import settings  # noqa: E402
from main import app  # noqa: E402


# The settings the tests run with, as an installation that has saved its own: a main currency other than the bottles'
# (conversions), a local area, two storage groups, a Bordeaux Index location
TEST_SETTINGS = settings.Settings(
    currency="SGD",
    exchange_rates={"SGD": 1.0, "EUR": 1.49, "USD": 1.28, "GBP": 1.71, "AUD": 0.9},
    local_label="Local",
    non_local_keywords=["Paris", "Lyon", "Beaune", "Bonded"],
    bi_location="Bonded",
    storage_groups=[{"name": "Home", "prefix": "H", "capacity": 10}, {"name": "Wine bank", "prefix": "WB", "capacity": 12}],
    other_group="Offsite",
    map_default_region="Loire",
    map_default_basemap="plain",
    preferred_critic="Robert Parker",
)


def _forget_bi():
    from tasks import bordeaux_index
    bordeaux_index.forget_portfolio()  # a module's fake portfolio mustn't leak into the next


@pytest.fixture(scope="module")
def module_store(request, tmp_path_factory):
    """The module's rows seeded once into template.db, its geo folder written: (template path, its folder)"""
    tmp = tmp_path_factory.mktemp(request.module.__name__)
    engine = create_engine(f"sqlite:///{tmp / 'template.db'}")
    db.Base.metadata.create_all(engine)
    with sessionmaker(bind=engine)() as s:
        request.module.seed(s)
        s.commit()
        settings.save(s, TEST_SETTINGS)  # as an existing installation: its settings saved (a test can delete them)
    engine.dispose()

    geo_dir = tmp / "geo"
    geo_dir.mkdir()
    if hasattr(request.module, "write_geo"):
        request.module.write_geo(str(geo_dir))
    old_geo = geo.GEO_DIR, paths.CACHE_DIR, geo.SHAPES_DIR
    geo.GEO_DIR, paths.CACHE_DIR, geo.SHAPES_DIR = str(geo_dir), str(tmp / "geo_cache"), str(geo_dir / "shapes")
    yield tmp / "template.db", tmp
    geo.GEO_DIR, paths.CACHE_DIR, geo.SHAPES_DIR = old_geo
    geo.reset()


@pytest.fixture
def client(module_store, tmp_path):
    """A TestClient on a fresh copy of the module's seeded database"""
    import shutil
    import jobs
    template, _ = module_store
    shutil.copy(template, tmp_path / "test.db")
    engine = create_engine(f"sqlite:///{tmp_path / 'test.db'}", connect_args={"check_same_thread": False})
    db.sqlite_pragmas(engine)  # as the app's
    Session = sessionmaker(bind=engine)
    geo.reset()
    _forget_bi()

    def get_session():
        session = Session()
        try:
            yield session
        finally:
            session.close()

    settings.apply(TEST_SETTINGS)  # a test that edits settings must not leak into the next
    app.dependency_overrides[db.get_session] = get_session
    yield TestClient(app)
    jobs.settle(5)  # a job still running mustn't answer the next test with "busy"
    app.dependency_overrides.pop(db.get_session, None)
    settings.apply(TEST_SETTINGS)
    geo.reset()
    _forget_bi()
    engine.dispose()


@pytest.fixture
def fetch_price(client):
    """The market price button, confirmed: the preview, then a save of every price it proposed. The preview with
    this bottle's saved last_price and last_price_source (None when it found none)."""
    def run(bottle_id):
        r = client.post(f"/api/bottles/{bottle_id}/market-price").json()
        found = [{"bottle_id": p["bottle_id"], "price": p["new"], "source": p["source"]}
                 for p in r["prices"] if p["new"] is not None]
        if found:
            assert client.post(f"/api/bottles/{bottle_id}/market-price/save", json={"prices": found}).status_code == 200
        this = next(p for p in r["prices"] if p["this"])
        return {**r, "last_price": this["new"], "last_price_source": this["source"],
                "others_updated": sum(1 for p in r["prices"] if not p["this"] and p["new"] is not None)}
    return run


def wait_job(client, tries=300):
    """The maintenance job started last, once it has finished (6 s at most); fails the test when it hasn't"""
    import time
    for _ in range(tries):
        job = client.get("/api/maintenance/job").json()
        if job and job["status"] != "running":
            return job
        time.sleep(0.02)
    raise AssertionError("the job didn't finish")


def local_sources(geo_dir):
    """Puts an installation's own sources.local.json in geo_dir (tests/data/: a vineyard source with region files
    next to INAO's premiers crus, like Weinlagen-info's): the shipped shape_sources.json only has the premiers crus."""
    import shutil
    os.makedirs(geo_dir, exist_ok=True)
    shutil.copy(os.path.join(API_DIR, "tests", "data", "sources.local.json"), os.path.join(geo_dir, "sources.local.json"))


def write_shapes(out_dir, source, rows, kind="appellation"):
    """<out_dir>/<source>.parquet in the shape store's format (the map pack's, a store built on a PC): rows are
    (source_id, name, level, geometry WKB). The display outline is the shape, lightly simplified like the store's."""
    import json
    import pyarrow as pa
    import pyarrow.parquet as pq
    import shapely
    geoms = [shapely.from_wkb(r[3]) for r in rows]
    boxes = [g.bounds for g in geoms]
    shown = [shapely.to_wkb(shapely.simplify(g, ((b[2] - b[0]) ** 2 + (b[3] - b[1]) ** 2) ** 0.5 / 500)) for g, b in zip(geoms, boxes)]
    table = pa.table({
        "source": pa.array([source] * len(rows), pa.string()),
        "source_id": pa.array([r[0] for r in rows], pa.string()),
        "name": pa.array([r[1] for r in rows], pa.string()),
        "level": pa.array([r[2] for r in rows], pa.string()),
        "geometry": pa.array([r[3] for r in rows], pa.binary()),
        "display": pa.array(shown, pa.binary()),
        **{f"bbox_{k}": pa.array([b[i] for b in boxes], pa.float64()) for i, k in enumerate("wsen")},
    })
    meta = {"version": "1.0.0", "primary_column": "geometry", "columns": {
        "geometry": {"encoding": "WKB", "geometry_types": []}, "display": {"encoding": "WKB", "geometry_types": []}}}
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, f"{source}.parquet")
    pq.write_table(table.replace_schema_metadata({b"geo": json.dumps(meta).encode()}), path, row_group_size=64)
    return path


def write_store(geo_dir, source, shapes, kind="appellation"):
    """data/geo/shapes/<source>.parquet and its manifest entry: shapes is {source_id: geometry}."""
    write_shapes(os.path.join(geo_dir, "shapes"), source, [(sid, sid, None, g.wkb) for sid, g in shapes.items()], kind)
    path = os.path.join(geo_dir, "shapes", "manifest.json")
    import json
    manifest = json.load(open(path)) if os.path.exists(path) else {}
    manifest[source] = {"file": f"{source}.parquet", "rows": len(shapes)}
    with open(path, "w") as f:
        json.dump(manifest, f)


def rp_of(wine, field="score"):
    """Robert Parker's score (or "note", "url") on a wine page's JSON, from its scores list; None for none and for
    "-" (searched, none found)."""
    s = next((s for s in wine.get("scores", []) if s["critic"] == "Robert Parker"), None)
    value = s[field] if s else None
    return None if value in ("-", "") else value


def rp(score, note=None, url=None):
    """A wine's scores with Robert Parker's (a critic like any other in the app): Wine(..., scores=rp("95"))."""
    return [db.CriticScore(critic="Robert Parker", score=score, note=note, url=url)]
